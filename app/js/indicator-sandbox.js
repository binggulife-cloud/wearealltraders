/* ==========================================================================
   We Are All Traders — Sandboxed JS Indicator Engine
   Web Worker isolation with 1,500ms infinite-loop termination + safe recreate
   + opaque iframe isolation on HTTPS and file:// + .wat-ind.json IO
   ========================================================================== */
(function (global) {
  'use strict';

  const TIMEOUT_MS = 1500;

  const COMMUNITY_CATALOG = [
    {
      id: 'comm-rs-newhigh',
      name: 'RS 신고가 선행 감지기',
      author: 'pirate-quant',
      description: '가격이 전고점을 돌파하기 전 RS 라인이 먼저 20봉 신고가를 찍는 선행 강도 시그널을 표시합니다.',
      code: [
        'function compute({ bars }) {',
        '  const markers = [];',
        '  const win = 20;',
        '  for (let i = win; i < bars.length; i++) {',
        '    let maxRs = -Infinity, maxC = -Infinity;',
        '    for (let j = i - win; j < i; j++) {',
        '      if (bars[j].rs > maxRs) maxRs = bars[j].rs;',
        '      if (bars[j].c > maxC) maxC = bars[j].c;',
        '    }',
        '    if (bars[i].rs > maxRs && bars[i].c <= maxC * 1.01) {',
        '      markers.push({ bar: i, price: bars[i].h, shape: "diamond", color: "#1D4ED8", text: "RS 선행" });',
        '    }',
        '  }',
        '  return { markers: markers.slice(-6) };',
        '}'
      ].join('\n')
    },
    {
      id: 'comm-vcp-band',
      name: 'VCP 변동성 수축 밴드',
      author: 'minervini-fan',
      description: '최근 10봉 고가/저가 채널과 변동성 축소 구간을 반투명 밴드로 시각화합니다.',
      code: [
        'function compute({ bars }) {',
        '  const upper = new Array(bars.length).fill(null);',
        '  const lower = new Array(bars.length).fill(null);',
        '  const highlights = [];',
        '  for (let i = 9; i < bars.length; i++) {',
        '    let hi = -Infinity, lo = Infinity;',
        '    for (let j = i - 9; j <= i; j++) {',
        '      if (bars[j].h > hi) hi = bars[j].h;',
        '      if (bars[j].l < lo) lo = bars[j].l;',
        '    }',
        '    upper[i] = hi; lower[i] = lo;',
        '    if ((hi - lo) / hi < 0.085) {',
        '      highlights.push({ startBar: i, endBar: i, color: "rgba(16, 108, 93, 0.14)" });',
        '    }',
        '  }',
        '  return { bands: [{ upper, lower, color: "rgba(29, 78, 216, 0.08)" }], highlights };',
        '}'
      ].join('\n')
    },
    {
      id: 'comm-ema21-guide',
      name: '21일/주 EMA 추세 가이드',
      author: 'swing-deck',
      description: '단기 추세 추종용 21 EMA 점선 라인을 차트에 추가합니다.',
      code: [
        'function compute({ bars, helpers }) {',
        '  const ema21 = helpers.ema(bars, 21);',
        '  return {',
        '    lines: [{ name: "EMA 21", values: ema21, color: "#0D7A5F", width: 1.4, dash: [5, 3] }]',
        '  };',
        '}'
      ].join('\n')
    }
  ];

  const HELPERS_SOURCE = `
    const helpers = {
      sma(bars, period) {
        const out = new Array(bars.length).fill(null);
        const p = Math.max(1, Math.round(period));
        let sum = 0;
        for (let i = 0; i < bars.length; i++) {
          sum += bars[i].c;
          if (i >= p) sum -= bars[i - p].c;
          if (i >= p - 1) out[i] = sum / p;
        }
        return out;
      },
      ema(bars, period) {
        const out = new Array(bars.length).fill(null);
        const p = Math.max(1, Math.round(period));
        const k = 2 / (p + 1);
        let prev = null;
        for (let i = 0; i < bars.length; i++) {
          if (prev === null) prev = bars[i].c;
          else prev = bars[i].c * k + prev * (1 - k);
          if (i >= p - 1) out[i] = prev;
        }
        return out;
      },
      volSma(bars, period) {
        const out = new Array(bars.length).fill(null);
        const p = Math.max(1, Math.round(period));
        let sum = 0;
        for (let i = 0; i < bars.length; i++) {
          sum += (bars[i].v || 0);
          if (i >= p) sum -= (bars[i - p].v || 0);
          if (i >= p - 1) out[i] = sum / p;
        }
        return out;
      }
    };
  `;

  function buildRunnerSnippet(code) {
    const trimmed = String(code || '').trim();
    // Support both `function compute(ctx){...}` and arrow/function expression `(ctx, params) => ...`
    if (/^\s*(?:\(|[a-zA-Z_$][\w$]*\s*=>|function\s*\()/.test(trimmed)) {
      return `const __fn = (${trimmed}); return __fn(ctx, ctx.params || {});`;
    }
    return `${trimmed}\nif (typeof compute !== "function") throw new Error("compute(ctx) 함수 또는 함수 표현식이 필요합니다."); return compute(ctx, ctx.params || {});`;
  }

  function runInWorker(code, payload) {
    const program = `function (payload) {
      ${HELPERS_SOURCE}
      const ctx = {
        ...payload,
        maShort: helpers.sma(payload.bars, payload.tf === 'weekly' ? 10 : 50),
        maLong: helpers.sma(payload.bars, payload.tf === 'weekly' ? 40 : 200),
        sp500: payload.bars.map(b => b.benchmark ?? null),
        rs: payload.bars.map(b => b.rs ?? null),
        helpers
      };
      ${buildRunnerSnippet(code)}
    }`;

    return new Promise((resolve, reject) => {
      const frame = document.createElement('iframe');
      frame.hidden = true;
      frame.setAttribute('sandbox', 'allow-scripts');
      if (location.protocol === 'file:') {
        // Only the app-owned bootstrap goes into srcdoc. Indicator code travels over the port.
        frame.srcdoc = '<!doctype html><head></head><script>' +
          global.WATModules.indicatorFrameSource + '</script>';
      } else {
        frame.src = '../indicator-frame.html';
      }

      const channel = new MessageChannel();
      let timer;
      const cleanup = () => {
        clearTimeout(timer);
        global.removeEventListener('message', onReady);
        channel.port1.close();
        frame.remove();
      };
      const onReady = event => {
        if (event.source !== frame.contentWindow || event.data?.type !== 'wat-indicator-ready') return;
        global.removeEventListener('message', onReady);
        frame.contentWindow.postMessage(
          { type: 'wat-indicator', code: program, input: payload },
          '*',
          [channel.port2]
        );
      };
      channel.port1.onmessage = ({ data }) => {
        cleanup();
        if (data.error) {
          reject(new Error(data.error));
          return;
        }
        try {
          resolve(JSON.parse(data.result) || {});
        } catch (error) {
          reject(error);
        }
      };
      global.addEventListener('message', onReady);
      timer = setTimeout(() => {
        cleanup();
        reject(new Error('지표 실행 프레임이 응답하지 않아요.'));
      }, TIMEOUT_MS + 1500);
      document.body.append(frame);
    });
  }

  const Sandbox = {
    TIMEOUT_MS,
    COMMUNITY_CATALOG,

    async executeOne(ind, bars, tf, fundamentals) {
      const payload = {
        bars: bars.slice(-2000),
        tf,
        fundamentals: fundamentals || [],
        params: ind.params || {}
      };
      return runInWorker(ind.code, payload);
    },

    async recomputeAll() {
      const store = global.WATStore;
      const chart = store.getActiveChart();
      const bars = store.getActiveBars();
      const tf = store.workspace.tf;
      const fundamentals = (chart && chart.fundamentals) || [];
      const enabled = (store.indicators.items || []).filter(i => i.enabled);

      const results = [];
      const errors = [];
      for (const ind of enabled) {
        try {
          const res = await this.executeOne(ind, bars, tf, fundamentals);
          results.push({
            id: ind.id,
            name: ind.name,
            lines: Array.isArray(res.lines) ? res.lines : [],
            bands: Array.isArray(res.bands) ? res.bands : [],
            highlights: Array.isArray(res.highlights) ? res.highlights : [],
            markers: Array.isArray(res.markers) ? res.markers : [],
            badges: Array.isArray(res.badges) ? res.badges : []
          });
        } catch (err) {
          errors.push({ id: ind.id, name: ind.name, message: err.message });
        }
      }

      if (global.WATChart) {
        global.WATChart.indicatorResults = results;
        global.WATChart.requestDraw();
      }
      return { results, errors };
    },

    exportPackBlob() {
      const pack = {
        format: 'wat-indicator-pack',
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        items: global.WATStore.indicators.items
      };
      return new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
    },

    importPackText(jsonText) {
      const parsed = JSON.parse(jsonText);
      const list = Array.isArray(parsed.items) ? parsed.items : (Array.isArray(parsed) ? parsed : null);
      if (!list || !list.length) {
        throw new Error('유효한 .wat-ind.json 지표 팩이 아니에요.');
      }
      const store = global.WATStore;
      store.pushUndo('커뮤니티 지표 팩 가져오기');
      let added = 0;
      list.forEach(item => {
        if (!item || !item.name || !item.code) return;
        const id = item.id || ('pack-' + Date.now() + '-' + added);
        const existingIdx = store.indicators.items.findIndex(x => x.id === id);
        const normalized = {
          id,
          name: String(item.name).slice(0, 60),
          author: String(item.author || 'Community Pack').slice(0, 40),
          enabled: item.enabled !== false,
          params: item.params && typeof item.params === 'object' ? item.params : {},
          description: String(item.description || '').slice(0, 160),
          code: String(item.code)
        };
        if (existingIdx >= 0) store.indicators.items[existingIdx] = normalized;
        else store.indicators.items.push(normalized);
        added += 1;
      });
      store.emit('indicators');
      return added;
    }
  };

  global.WATSandbox = Sandbox;
})(window);
