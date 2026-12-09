/* ==========================================================================
   We Are All Traders — Layer 1 workbench
   Presets, module docking, style, sandboxed indicators, AI patch round trip
   and the scene JSON. Every change — a button, a sentence, a pasted patch,
   an MCP call — is validated on a copy of the scene first and lands as one
   Undo entry. Nothing here calls a model or a server.
   ========================================================================== */
(function (global) {
  'use strict';
  const { el, fill, icons, clamp, clone } = global.WATDom;
  const L = global.WATLayout;

  const AI_PRESETS = {
    'classic-remaster': {
      theme: 'paper-classic',
      barStyle: 'ohlc',
      scale: 'log',
      style: { maShortWidth: 2.0, maLongWidth: 2.2 },
      ui: { callouts: 'full', fund: 'panel' },
      panels: { volumeRatio: 19, fundamentalsRatio: 12 },
      overlays: { maShort: true, maLong: true, rs: true, sp500: true, pivot: true, volMa: true, grid: true, motionAnnotations: true },
      annotationsAdd: [
        { id: 'ai-classic-1', type: 'zone', tier: 'author', startBar: 80, endBar: 122, peakBar: 118, priceTop: 74.1, priceBottom: 49.0, label: '1단계 · 오닐 베이스 수축', sub: '거래량 건조 · 10주선 수렴' },
        { id: 'ai-classic-2', type: 'callout', tier: 'author', startBar: 122, endBar: 152, peakBar: 124, barIndex: 124, price: 74.1, label: '2단계 · 피벗 돌파 타점', sub: '기관 거래량 유입 + RS 신고가' },
        { id: 'ai-classic-3', type: 'arrow', tier: 'author', startBar: 156, endBar: 185, peakBar: 172, barIndex: 172, price: 162.0, label: '3단계 · 실적 가속 추세', sub: '10주선 위 추세 유지 구간' }
      ]
    },
    'night-radar': {
      theme: 'pirate-night',
      barStyle: 'ohlc',
      scale: 'log',
      style: { maShortWidth: 2.0, maLongWidth: 1.8 },
      panels: { volumeRatio: 18 },
      overlays: { maShort: true, maLong: true, rs: true, sp500: true, pivot: true, volMa: true, grid: true, motionAnnotations: true },
      indicatorsAdd: [
        {
          id: 'ai-momentum-radar',
          name: '[AI] 돌파 모멘텀 레이더',
          author: 'AI Patch Preset',
          enabled: true,
          description: '단기 MA 상향 돌파 + 거래량 1.3x 이상 조건을 바이올렛 시그널로 표시',
          code: [
            'function compute({ bars, tf, helpers }) {',
            '  const p = tf === "weekly" ? 10 : 50;',
            '  const ma = helpers.sma(bars, p);',
            '  const vma = helpers.volSma(bars, tf === "weekly" ? 10 : 30);',
            '  const markers = [];',
            '  const highlights = [];',
            '  for (let i = p; i < bars.length; i++) {',
            '    const b = bars[i];',
            '    if (ma[i] && vma[i] && b.c > ma[i] * 1.03 && b.v > vma[i] * 1.3 && b.c > (b.o || b.c)) {',
            '      markers.push({ bar: i, price: b.h, shape: "diamond", color: "#C084FC", text: "RADAR" });',
            '      highlights.push({ startBar: i, endBar: Math.min(bars.length - 1, i + 1), color: "rgba(192, 132, 252, 0.14)" });',
            '    }',
            '  }',
            '  return { markers: markers.slice(-5), highlights: highlights.slice(-5) };',
            '}'
          ].join('\n')
        }
      ],
      annotationsAdd: [
        { id: 'ai-radar-zone', type: 'zone', tier: 'ai', startBar: 120, endBar: 152, peakBar: 130, priceTop: 102.0, priceBottom: 70.0, label: '돌파 모멘텀 가속 구간', sub: '거래량 급증 + 10주선 이격 확대' },
        { id: 'ai-radar-call', type: 'callout', tier: 'ai', startBar: 124, endBar: 160, peakBar: 128, barIndex: 128, price: 85.0, label: '기관 수급 집중 포착', sub: 'RS 신고가 돌파 · 손절선 10주선 기준' }
      ]
    }
  };

  function extractJson(rawText) {
    const trimmed = String(rawText || '').trim();
    const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const body = fence ? fence[1].trim() : trimmed;
    return JSON.parse(body);
  }

  const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  const isNum = (v, a, b) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b;
  const oneOf = (...list) => (v) => list.includes(v);
  const EDGES = ['left', 'right', 'top', 'bottom'];
  const RULES = {
    style: {
      plotBg: isHex, barUp: isHex, barDown: isHex, maShortColor: isHex, maLongColor: isHex, pivotColor: isHex, rsColor: isHex, sp500Color: isHex,
      maShortPeriod: (v) => Number.isInteger(v) && v >= 1 && v <= 400, maLongPeriod: (v) => Number.isInteger(v) && v >= 1 && v <= 400,
      maShortWidth: (v) => isNum(v, 0.5, 6), maLongWidth: (v) => isNum(v, 0.5, 6)
    },
    ui: {
      accent: isHex, font: oneOf('grotesk', 'mono', 'serif'), density: (v) => isNum(v, 0.8, 1.25), radius: (v) => isNum(v, 0, 10),
      grid: oneOf('off', 'dots', 'lines'), frame: oneOf('none', 'plate'), callouts: oneOf('off', 'quiet', 'full'),
      fund: oneOf('off', 'strip', 'panel'), watermark: (v) => typeof v === 'boolean', axisWidth: (v) => isNum(v, 48, 96)
    },
    card: { ratio: oneOf('9:16', '16:9', '1:1'), title: (v) => typeof v === 'string' && v.length <= 28, captions: (v) => typeof v === 'boolean' }
  };

  /* ---- Copy pre-validation: the live scene is never touched until every line passes ---- */
  function validatePatchOnCopy(patchInput) {
    const store = global.WATStore;
    let raw;
    raw = typeof patchInput === 'string' ? extractJson(patchInput) : patchInput;
    if (Array.isArray(raw)) raw = { ops: raw };
    if (!raw || typeof raw !== 'object') {
      return { ok: false, errors: ['패치는 객체({...}) 또는 ops 배열이어야 해요.'], diffLines: [], next: null };
    }

    const nextScene = clone(store.scene);
    const nextIndicators = clone(store.indicators);
    const cid = store.workspace.chartId;
    if (!nextScene.motionAnnotations[cid]) nextScene.motionAnnotations[cid] = clone(store.getMotionAnnotations(cid));
    const diffLines = [];
    const errors = [];
    let layer = null;

    const applyTheme = (name) => {
      store.paintTheme(nextScene, name);
      diffLines.push('✎ 테마 → ' + name);
    };
    const addIndicator = (ind, idx, author) => {
      if (!ind || !ind.name || !ind.code) { errors.push('지표에는 name 과 code 가 필요해요.'); return; }
      const id = String(ind.id || ('ai-ind-' + Date.now() + '-' + idx)).slice(0, 48);
      const item = {
        id, name: String(ind.name).slice(0, 60), author: String(ind.author || author).slice(0, 40),
        enabled: ind.enabled !== false, params: ind.params && typeof ind.params === 'object' ? ind.params : {},
        description: String(ind.description || 'AI Patch로 생성된 지표').slice(0, 160),
        code: String(ind.code).slice(0, 20000)
      };
      const ex = nextIndicators.items.findIndex((x) => x.id === id);
      if (ex >= 0) nextIndicators.items[ex] = item; else nextIndicators.items.push(item);
      diffLines.push('＋ 지표 추가: ' + item.name);
    };
    const group = (name, value) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) { errors.push(name + ' 는 객체여야 해요.'); return; }
      Object.keys(value).forEach((k) => {
        const rule = RULES[name][k];
        if (!rule) { errors.push('허용되지 않는 ' + name + ' 키: ' + k); return; }
        if (!rule(value[k])) { errors.push(name + '.' + k + ' 값이 범위를 벗어났어요 → ' + JSON.stringify(value[k]).slice(0, 40)); return; }
        nextScene[name][k] = value[k];
        diffLines.push('✎ ' + name + '.' + k + ' → ' + value[k]);
      });
    };

    function applyDecl(input) {
      let d = input;
      if (d.preset !== undefined) {
        if (!L.PRESETS[d.preset]) { errors.push('preset 은 zen | plate | terminal | studio 중 하나예요.'); return; }
        const base = L.presetPatch(d.preset);
        const rest = Object.assign({}, d);
        delete rest.preset;
        d = Object.assign({}, base, rest, {
          ui: Object.assign({}, base.ui, rest.ui || {}),
          panels: Object.assign({}, base.panels, rest.panels || {})
        });
        nextScene.preset = input.preset;
        diffLines.push('▚ 프리셋 → ' + L.PRESETS[input.preset].name);
        // A preset asks for a mode (dark or paper), not a brand: a dark preset keeps the X skin you are wearing.
        const want = store.THEMES[d.theme];
        const worn = store.THEMES[nextScene.theme];
        if (input.theme === undefined && want && worn && want.mode === worn.mode) d.theme = nextScene.theme;
      }
      if (d.theme !== undefined) {
        if (typeof d.theme !== 'string' || !Object.hasOwn(store.THEMES, d.theme)) errors.push('theme 은 ' + store.THEME_ORDER.join(' | ') + ' 중 하나예요.');
        else if (d.theme !== nextScene.theme || input.preset !== undefined) applyTheme(d.theme);
      }
      if (d.barStyle !== undefined) {
        if (!['ohlc', 'candle', 'hollow', 'line'].includes(d.barStyle)) errors.push('barStyle 은 ohlc | candle | hollow | line 이에요.');
        else { nextScene.barStyle = d.barStyle; diffLines.push('✎ 봉 스타일 → ' + d.barStyle); }
      }
      if (d.scale !== undefined) {
        if (d.scale !== 'log' && d.scale !== 'linear') errors.push('scale 은 log | linear 예요.');
        else { nextScene.scale = d.scale; diffLines.push('✎ 스케일 → ' + d.scale); }
      }
      if (d.style !== undefined) group('style', d.style);
      if (d.panels !== undefined) {
        const p = d.panels;
        if (!p || typeof p !== 'object') errors.push('panels 는 객체여야 해요.');
        else {
          const lim = { volumeRatio: [8, 34, '거래량 패널'], rsRatio: [0, 30, 'RS 패널'], fundamentalsRatio: [0, 28, '실적 패널'] };
          Object.keys(p).forEach((k) => {
            if (!lim[k]) { errors.push('허용되지 않는 panels 키: ' + k); return; }
            if (typeof p[k] !== 'number' || !Number.isFinite(p[k])) { errors.push('panels.' + k + ' 는 숫자여야 해요.'); return; }
            nextScene.panels[k] = clamp(p[k], lim[k][0], lim[k][1]);
            diffLines.push('✎ ' + lim[k][2] + ' → ' + nextScene.panels[k] + '%');
          });
        }
      }
      if (d.overlays !== undefined) {
        if (!d.overlays || typeof d.overlays !== 'object') errors.push('overlays 는 객체여야 해요.');
        else Object.keys(d.overlays).forEach((k) => {
          if (!Object.hasOwn(nextScene.overlays, k)) { errors.push('허용되지 않는 overlays 키: ' + k); return; }
          if (typeof d.overlays[k] !== 'boolean') { errors.push('overlays.' + k + ' 는 true/false 여야 해요.'); return; }
          nextScene.overlays[k] = d.overlays[k];
          diffLines.push('✎ 오버레이 ' + k + ' → ' + d.overlays[k]);
        });
      }
      if (d.ui !== undefined) {
        const uiIn = Object.assign({}, d.ui);
        if (uiIn && uiIn.layers !== undefined) {
          const ly = uiIn.layers;
          if (!ly || typeof ly !== 'object') errors.push('ui.layers 는 객체여야 해요.');
          else Object.keys(ly).forEach((k) => {
            if (!['author', 'user', 'ai'].includes(k) || typeof ly[k] !== 'boolean') { errors.push('ui.layers.' + k + ' 는 author | user | ai 의 true/false 예요.'); return; }
            nextScene.ui.layers[k] = ly[k];
            diffLines.push('✎ 레이어 ' + k + ' → ' + ly[k]);
          });
          delete uiIn.layers;
        }
        group('ui', uiIn);
      }
      if (d.card !== undefined) group('card', d.card);
      if (d.layout !== undefined) {
        try {
          nextScene.layout = L.normalize(d.layout);
          diffLines.push('▚ 레이아웃 → ' + L.list(nextScene.layout).join(' · '));
        } catch (err) { errors.push('layout: ' + err.message); }
      }
      if (d.modules !== undefined) {
        if (!d.modules || typeof d.modules !== 'object' || Array.isArray(d.modules)) errors.push('modules 는 { 모듈: "left|right|top|bottom" | false } 객체예요.');
        else Object.keys(d.modules).forEach((type) => {
          const v = d.modules[type];
          try {
            if (!L.MODULES[type] || type === 'chart') throw new Error('붙이거나 뗄 수 없는 모듈이에요 → ' + type);
            if (v === false) { nextScene.layout = L.undock(nextScene.layout, type); diffLines.push('− 모듈 떼기: ' + L.MODULES[type].ko); }
            else if (v === true || EDGES.includes(v)) {
              const edge = v === true ? L.MODULES[type].edges[0] : v;
              nextScene.layout = L.normalize(L.dock(nextScene.layout, type, edge));
              diffLines.push('＋ 모듈 도킹: ' + L.MODULES[type].ko + ' → ' + edge);
            } else throw new Error('modules.' + type + ' 값은 left | right | top | bottom | true | false 예요.');
          } catch (err) { errors.push(err.message); }
        });
      }
      if (d.layer !== undefined) {
        if (d.layer !== 0 && d.layer !== 1) errors.push('layer 는 0 또는 1 이에요.');
        else { layer = d.layer; diffLines.push('▚ 레이어 → ' + d.layer); }
      }
      if (d.indicatorsAdd !== undefined) {
        if (!Array.isArray(d.indicatorsAdd)) errors.push('indicatorsAdd 는 배열이에요.');
        else d.indicatorsAdd.slice(0, 20).forEach((ind, idx) => addIndicator(ind, idx, 'AI Mod'));
      }
      if (d.annotationsAdd !== undefined) {
        if (!Array.isArray(d.annotationsAdd)) errors.push('annotationsAdd 는 배열이에요.');
        else {
          const list = nextScene.motionAnnotations[cid];
          d.annotationsAdd.slice(0, 50).forEach((a, idx) => {
            if (!a || !a.label) { errors.push('주석에는 label 이 필요해요.'); return; }
            const id = String(a.id || ('ai-ann-' + Date.now() + '-' + idx)).slice(0, 48);
            const num = (v, fb) => (v != null && Number.isFinite(Number(v)) ? Number(v) : fb);
            const at = num(a.barIndex, num(a.peakBar, 55));
            const item = {
              id,
              type: ['callout', 'arrow', 'zone', 'trend', 'hline', 'caption'].includes(a.type) ? a.type : 'callout',
              tier: ['author', 'user', 'ai'].includes(a.tier) ? a.tier : 'ai',
              startBar: num(a.startBar, Math.max(0, at - 2)),
              endBar: num(a.endBar, at + 14),
              peakBar: num(a.peakBar, at),
              barIndex: at,
              price: num(a.price, null),
              priceTop: num(a.priceTop, null),
              priceBottom: num(a.priceBottom, null),
              label: String(a.label).slice(0, 50),
              sub: String(a.sub || '').slice(0, 80)
            };
            if (a._rawBar) { item._rawBar = true; item.tf = a.tf === 'daily' ? 'daily' : a.tf === 'weekly' ? 'weekly' : store.workspace.tf; }
            if (a.tailBar != null) { item.tailBar = num(a.tailBar, null); item.tailPrice = num(a.tailPrice, null); }
            const ex = list.findIndex((x) => x.id === id);
            if (ex >= 0) list[ex] = item; else list.push(item);
            diffLines.push('＋ 주석 [' + item.tier.toUpperCase() + ']: ' + item.label);
          });
        }
      }
    }

    if (Array.isArray(raw.ops)) {
      /* Format A: { format: "WAT_PATCH_V1", ops: [...] } — each op maps onto the declarative rules */
      if (raw.ops.length === 0) errors.push('ops 배열이 비어 있어요.');
      if (raw.ops.length > 50) errors.push('ops는 한 번에 최대 50개까지 허용돼요.');
      raw.ops.slice(0, 50).forEach((op, idx) => {
        if (!op || typeof op !== 'object' || typeof op.path !== 'string') { errors.push('ops[' + idx + ']: op/path 형식이 올바르지 않아요.'); return; }
        const seg = op.path.split('/').slice(1);
        const val = op.value;
        const before = errors.length;
        if (op.path === '/annotations/-' && op.op === 'add' && val && (val.text || val.label)) {
          const bars = store.getActiveBars();
          const bIdx = val.date ? Math.max(0, bars.findIndex((b) => b.date >= val.date)) : (val.barIndex != null ? Number(val.barIndex) : Math.max(0, bars.length - 5));
          applyDecl({ annotationsAdd: [Object.assign({}, val, {
            label: val.label || val.text, _rawBar: true, tf: store.workspace.tf, barIndex: bIdx, peakBar: bIdx,
            startBar: Math.max(0, bIdx - 2), endBar: Math.min(bars.length - 1, bIdx + 14)
          })] });
        } else if (op.path === '/indicators/-' && op.op === 'add') addIndicator(val, idx, 'AI Patch');
        else if (seg[0] === 'scene' && seg.length === 2 && ['theme', 'preset', 'barStyle', 'scale', 'layout', 'layer'].includes(seg[1])) applyDecl({ [seg[1]]: val });
        else if (seg[0] === 'scene' && seg[1] === 'colors' && seg.length === 3) {
          const keyMap = { background: 'plotBg', up: 'barUp', down: 'barDown', maShort: 'maShortColor', maLong: 'maLongColor', pivot: 'pivotColor' };
          if (!keyMap[seg[2]]) errors.push('ops[' + idx + ']: 모르는 색 이름 ' + seg[2]);
          else applyDecl({ style: { [keyMap[seg[2]]]: val } });
        } else if (seg[0] === 'scene' && seg[1] === 'layout' && seg[2] === 'volume') applyDecl({ panels: { volumeRatio: Number(val) } });
        else if (seg[0] === 'scene' && seg[1] === 'ui' && seg[2] === 'layers' && seg.length === 4) applyDecl({ ui: { layers: { [seg[3]]: val } } });
        else if (seg[0] === 'scene' && ['style', 'overlays', 'panels', 'ui', 'card', 'modules'].includes(seg[1]) && seg.length === 3) applyDecl({ [seg[1]]: { [seg[2]]: val } });
        else errors.push('ops[' + idx + ']: 허용되지 않는 경로(' + op.path.slice(0, 60) + ')입니다.');
        for (let i = before; i < errors.length; i++) if (!errors[i].startsWith('ops[')) errors[i] = 'ops[' + idx + ']: ' + errors[i];
      });
    } else {
      applyDecl(raw);
    }

    if (!errors.length && !diffLines.length) errors.push('적용할 수 있는 유효한 변경 항목이 없어요.');
    return {
      ok: errors.length === 0,
      errors,
      diffLines,
      layer,
      next: errors.length === 0 ? { scene: nextScene, indicators: nextIndicators } : null
    };
  }

  function buildPromptForAI(request) {
    const store = global.WATStore;
    const chart = store.getActiveChart();
    const bars = store.getActiveBars();
    const cut = store.cutoff();
    const scene = clone(store.scene);
    scene.motionAnnotations = { [chart.chartId]: store.getMotionAnnotations(chart.chartId) };
    return [
      '# We Are All Traders — scene patch request',
      '아래 scene 은 헤더 아래 화면 전체(레이아웃 · 모듈 · 차트 스타일 · 주석)를 선언한 문서입니다.',
      '요청을 반영하는 JSON 패치 객체 하나만 ```json 코드 블록으로 돌려주세요. 설명 문장은 필요 없습니다.',
      '',
      '## 요청',
      request ? String(request).slice(0, 600) : '<여기에 원하는 변화를 적으세요>',
      '',
      '## 차트',
      '- chart: ' + (store.isBlind() ? 'BLIND' : chart.chartId + ' (' + chart.title + ')'),
      '- timeframe: ' + store.workspace.tf + ' · 읽을 수 있는 봉 ' + (cut.idx + 1) + '개' + (cut.active ? ' (리플레이 커서까지)' : ''),
      '- 최근 5개 봉: ' + JSON.stringify(bars.slice(Math.max(0, cut.idx - 4), cut.idx + 1).map((b) => (store.isBlind() ? { o: b.o, h: b.h, l: b.l, c: b.c, v: b.v } : { date: b.date, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }))),
      '',
      '## 허용 어휘',
      '- preset: zen | plate | terminal | studio (화면 전체 변신)',
      '- theme: ' + store.THEME_ORDER.join(' | ') + ' (x-lights-out · x-dim 은 X 벤치마크 스킨) · barStyle: ohlc | candle | hollow | line · scale: log | linear',
      '- style: plotBg barUp barDown maShortColor maLongColor pivotColor rsColor sp500Color (#RRGGBB), maShortPeriod maLongPeriod (정수), maShortWidth maLongWidth (0.5–6)',
      '- panels: volumeRatio 8–34, rsRatio 0–30, fundamentalsRatio 0–28',
      '- overlays: maShort maLong rs sp500 pivot volMa grid motionAnnotations (true/false)',
      '- ui: accent(#RRGGBB) font(grotesk|mono|serif) density(0.8–1.25) radius(0–10) grid(off|dots|lines) frame(none|plate) callouts(off|quiet|full) fund(off|strip|panel) watermark axisWidth(48–96) layers{author,user,ai}',
      '- modules: { ' + Object.keys(L.MODULES).filter((m) => m !== 'chart').join(' | ') + ' : "left" | "right" | "top" | "bottom" | false }',
      '- layout: {id,type:"split",dir:"row"|"col",children[]} | {id,type:"module",module,size?,flex?} — chart 모듈은 정확히 하나',
      '- annotationsAdd: [{type:"callout"|"arrow"|"zone"|"hline", tier:"ai", barIndex, price, label, sub}]',
      '- indicatorsAdd: [{id,name,code}] — code 는 function compute({bars,tf,fundamentals,helpers}) { return {lines,bands,highlights,markers,badges}; }',
      '',
      '## 현재 scene.wat.json',
      '```json',
      JSON.stringify(scene, null, 2),
      '```',
      '',
      '## 예시',
      '{"preset":"terminal","modules":{"note":"right"},"ui":{"accent":"#2DD4BF"},"annotationsAdd":[{"type":"callout","tier":"ai","barIndex":61,"price":73.2,"label":"피벗 돌파","sub":"거래량 급증"}]}'
    ].join('\n');
  }

  /* ───────────── sentence → scene patch (local rules, no model call) ─────────────
     One parser feeds the bottom chat bar, the chat panel, the console module and
     the workbench. It returns a declarative patch (validated on a copy, one Undo),
     a list of actions, the kinds it touched (so the chat can offer matching inline
     controls) and a plain sentence for each thing it did. */
  const OFF = /(꺼|끄|숨[겨기]|없애|빼|지워|제거|닫|떼|off|hide|remove)/i;
  const STOP = /(정지|종료|끝내|그만|나가|stop|exit|quit)/i;
  const SAVE = /(저장|내려\s*받|다운|download|save|export|뽑아|뽑기|추출해|만들어)/i;
  const OPEN = /(열어|열기|연결|open|connect|보여)/i;
  const BIG = /(크게|키워|키우|넓게|늘려|늘리|높게|bigger|larger|taller)/i;
  const SMALL = /(작게|줄여|줄이|좁게|낮게|smaller|shorter)/i;
  const ACCENTS = [
    [/앰버|호박|amber|노랑|yellow/i, '#FFB224', '앰버'], [/버밀리온|주황|오렌지|orange|vermilion/i, '#FF5A1F', '버밀리온'],
    [/틸|청록|민트|teal/i, '#2DD4BF', '틸'], [/코발트|파랑|파란|blue|cobalt/i, '#6EA8FF', '코발트'],
    [/로즈|빨강|빨간|red|rose/i, '#F0503C', '레드'], [/보라|바이올렛|violet|purple/i, '#B892FF', '바이올렛'], [/본|아이보리|bone|ivory|흰/i, '#E9E4D8', '본']
  ];
  const MODULE_WORDS = [
    ['earnings', /실적\s*(표|테이블|모듈)|earnings/i], ['watch', /워치\s*리스트|관심\s*종목|watch/i], ['console', /콘솔|console|커맨드\s*창/i],
    ['pad', /매매\s*패드|주문\s*패드|가상\s*매매|trade\s*pad|\bpad\b/i], ['note', /해설|노트|\bnote\b/i], ['timeline', /타임라인|timeline/i],
    ['rail', /툴\s*바|도구|드로잉\s*툴|toolbar|\brail\b/i], ['status', /상태\s*바|status/i], ['card', /카드\s*(설정|모듈|패널)|추출\s*(모듈|패널)/i]
  ];
  const EDGE_WORDS = [[/왼쪽|좌측|left/i, 'left'], [/오른쪽|우측|right/i, 'right'], [/아래|하단|밑|bottom/i, 'bottom'], [/위쪽|위로|상단|top/i, 'top']];
  const TOGGLES = [
    ['overlays', 'maShort', /10\s*주선|ma\s*10\b|50\s*일선|ma\s*50\b|단기\s*이평/i, '단기 이평'],
    ['overlays', 'maLong', /40\s*주선|ma\s*40\b|200\s*일선|ma\s*200\b|장기\s*이평/i, '장기 이평'],
    ['overlays', 'sp500', /s&p|sp\s*500|지수|벤치마크|benchmark/i, 'S&P500'],
    ['overlays', 'rs', /\brs\b|상대\s*강도/i, 'RS'],
    ['overlays', 'pivot', /피벗\s*선/i, '피벗선'],
    ['ui', 'watermark', /워터마크|watermark/i, '워터마크'],
    ['layers', 'user', /내\s*드로잉|내\s*메모/i, '내 드로잉'],
    ['layers', 'ai', /\bai\b\s*(주석|레이어|오버레이)|ai\s*오버레이/i, 'AI 레이어']
  ];
  /* built-in script indicators the sentence parser can switch on and off */
  const IND_WORDS = [
    ['ma10-overheat', /과열|이격|overheat|overextended/i, '과열 구간'],
    ['vol-surge-pocket', /거래량\s*급증|포켓\s*피벗|급증\s*(시그널|표시|마커)|volume\s*surge|pocket\s*pivot/i, '거래량 급증 시그널'],
    ['eps-accel-badge', /eps\s*(가속|배지)|실적\s*가속/i, 'EPS 가속 배지']
  ];
  const EDGE_KO = { left: '왼쪽', right: '오른쪽', top: '위', bottom: '아래' };
  const BAR_KO = { ohlc: 'HLC 바', candle: '캔들', hollow: '중공 캔들', line: '라인' };
  const KIND_OF = {
    barStyle: 'bar', theme: 'theme', scale: 'scale', preset: 'preset',
    'style.barUp': 'bar', 'style.barDown': 'bar', 'style.maShortPeriod': 'ma', 'style.maLongPeriod': 'ma',
    'panels.volumeRatio': 'volume', 'panels.rsRatio': 'rs', 'panels.fundamentalsRatio': 'fund',
    'overlays.maShort': 'ma', 'overlays.maLong': 'ma', 'overlays.rs': 'rs', 'overlays.sp500': 'rs', 'overlays.volMa': 'volume',
    'ui.fund': 'fund', modules: 'module', card: 'export'
  };
  /* up-bar colours per skin: the X skins ship green and keep a monochrome "ink" alternative */
  const greenUp = (store, theme) => { const p = store.THEME_PALETTES[theme] || {}; return p.barInk ? p.barUp : theme === 'paper-classic' ? '#0E8A6B' : '#2FBF9B'; };
  const inkUp = (store, theme) => { const p = store.THEME_PALETTES[theme] || {}; return p.barInk || p.barUp; };
  /* 한국어 조사: 캔들로 · 라인으로 */
  const ro = (word) => {
    const code = String(word).charCodeAt(String(word).length - 1);
    if (code < 0xAC00 || code > 0xD7A3) return word + '(으)로';
    const jong = (code - 0xAC00) % 28;
    return word + (jong === 0 || jong === 8 ? '로' : '으로');
  };

  const ai = {
    log: [],
    examples: ['캔들로', '종이 도판', '거래량 크게', '과열 구간 표시', '이평선 20 50으로', '터미널로 바꾸고 SYN-002 일봉', '피벗 돌파 주석 달아줘', '쇼츠 카드', '젠으로 돌아가'],
    parse(text) {
      const store = global.WATStore;
      const sc = store.scene;
      const A = global.WATApp;
      const patch = {};
      const labels = [];
      const actions = [];
      const kinds = [];
      const says = [];
      const plain = [];
      const misses = [];
      const kind = (k) => { if (k && !kinds.includes(k)) kinds.push(k); };
      const put = (groupName, key, value, label, say) => {
        if (groupName) (patch[groupName] = patch[groupName] || {})[key] = value;
        else patch[key] = value;
        kind(KIND_OF[groupName ? groupName + '.' + key : key] || KIND_OF[groupName] || (groupName === 'ui' ? 'ui' : 'overlay'));
        if (label) labels.push(label);
        if (say) says.push(say);
        else if (label) plain.push(label);
      };
      const layerSet = (key, value, label) => {
        patch.ui = patch.ui || {};
        (patch.ui.layers = patch.ui.layers || {})[key] = value;
        kind('overlay');
        labels.push(label);
        plain.push(label);
      };
      const act = (k, label, run, say) => { kind(k); actions.push([label, run, say]); };
      const weekly = store.workspace.tf !== 'daily';
      const maName = (w) => (weekly ? w + '주선' : w * 5 + '일선');
      const clauses = String(text).replace(/(바꾸|하|켜|끄|키우|줄이|숨기|올리|붙이|넣|빼|열|닫|가)고\s/g, '$1고, ').split(/[,，、;\n]|그리고|\band\b/i).map((s) => s.trim()).filter(Boolean);
      for (const c of clauses) {
        const mark = labels.length + actions.length + kinds.length + says.length;
        const off = OFF.test(c);

        /* ── help ── */
        if (/^(\?|도움말?|help|명령\s*(목록|어)|뭐\s*할\s*수|사용법)/i.test(c)) {
          kind('help');
          says.push(global.WATI18n && !global.WATI18n.isKo()
            ? 'Type any command — local rules convert it to a validated scene patch in 0ms with 0 server calls. Try an example below.'
            : '문장으로 적으면 로컬 규칙이 scene 패치로 옮겨요. 모델도 서버도 부르지 않습니다. 아래 예시를 눌러 보세요.');
          continue;
        }

        /* ── whole-screen presets ── */
        const preset = /젠|\bzen\b|트레이딩\s*뷰|기본\s*화면/i.test(c) ? 'zen' : /오닐(?!\s*(색|바|잉크))|o'?neil|도판|plate|인쇄|에디토리얼|editorial/i.test(c) ? 'plate'
          : /터미널|terminal|멀티\s*패널|해적/i.test(c) ? 'terminal' : /스튜디오|studio|모션(?!\s*주석)|영상\s*(화면|모드|편집)/i.test(c) ? 'studio' : null;
        if (preset) put(null, 'preset', preset, L.PRESETS[preset].name, global.WATI18n && !global.WATI18n.isKo() ? ('Switched to ' + L.PRESETS[preset].name + '.') : ('화면을 ' + ro(L.PRESETS[preset].ko) + ' 변신시켰어요.'));
        else if (/초기화|리셋|reset|처음으로|기본값/i.test(c)) {
          if (/스타일|색|style/i.test(c)) act('reset', '스타일 초기화', () => store.resetStyle(), '도판 스타일을 기본값으로 되돌렸어요. 레이아웃과 주석은 그대로예요.');
          else { put(null, 'preset', 'zen', '젠으로 초기화', '화면을 기본 젠 차트로 초기화했어요.'); kind('reset'); }
        }

        /* ── dockable modules ── */
        let moduleHit = false;
        const edgeHit = EDGE_WORDS.find(([r]) => r.test(c));
        const docky = edgeHit || /붙여|붙이|도킹|dock/i.test(c);
        const words = MODULE_WORDS.concat(docky ? [['earnings', /실적\s*패널/i]] : []);
        for (const [type, re] of words) {
          if (!re.test(c) || (patch.modules && Object.hasOwn(patch.modules, type))) continue;
          moduleHit = true;
          const spec = L.MODULES[type];
          if (off) put('modules', type, false, spec.ko + ' 떼기', spec.ko + ' 모듈을 뗐어요.');
          else {
            const edge = (edgeHit || [null, spec.edges[0]])[1];
            put('modules', type, edge, spec.ko + ' → ' + EDGE_KO[edge], spec.ko + ' 모듈을 ' + EDGE_KO[edge] + '에 붙였어요.');
          }
        }
        if (/워크\s*벤치|레이어\s*1|layer\s*1|작업대|마개조\s*(모드|열)/i.test(c)) { act('layer', off ? '레이어 0' : '레이어 1', () => A.setLayer(off ? 0 : 1), off ? '워크벤치를 닫았어요.' : 'Layer 1 워크벤치를 열었어요. 모듈 조립과 세부 스타일은 거기에 있어요.'); moduleHit = true; }
        else if (/레이어\s*0|layer\s*0/i.test(c)) act('layer', '레이어 0', () => A.setLayer(0), '워크벤치를 닫았어요.');

        /* ── theme · type · density ── */
        const en = global.WATI18n && !global.WATI18n.isKo();
        const xSkin = /(?:\bx|엑스|트위터|twitter)\s*[-·]?\s*(?:딤|dim)|^\s*(?:딤|dim)(?:\s*(?:모드|테마|스킨|mode|theme|skin))?\s*(?:으로|로)?\s*$|(?:딤|\bdim)\s*(?:모드|테마|스킨|mode|theme|skin)|미드나잇\s*네이비|midnight\s*navy/i.test(c) ? 'x-dim'
          : /(?:\bx|엑스)\s*[-·]?\s*(?:스킨|테마|블랙|다크|모드|skin|theme|black|dark|mode)|^\s*(?:x|엑스)\s*(?:으로|로)?\s*$|트위터|twitter|lights?\s*-?\s*out|라이츠\s*아웃|oled\s*(?:블랙|black)/i.test(c) ? 'x-lights-out' : null;
        if (xSkin && !preset) {
          const name = store.themeLabel(xSkin);
          put(null, 'theme', xSkin, (en ? 'Skin · ' : '스킨 · ') + name, xSkin === 'x-dim'
            ? (en ? 'Switched to the X Dim skin — midnight navy with X blue.' : 'X 딤 스킨으로 바꿨어요. 미드나잇 네이비 바탕에 X 블루예요.')
            : (en ? 'Switched to the X Black (Lights Out) skin — pure OLED black with X blue.' : 'X 블랙(Lights Out) 스킨으로 바꿨어요. 순수 OLED 블랙 바탕에 X 블루예요.'));
        } else if (/다크|잉크\s*(모드|테마|스킨|블랙)|야간|dark|\bink\b/i.test(c) && !preset) put(null, 'theme', 'pirate-night', '잉크 모드', '테마를 잉크 블랙(다크)으로 바꿨어요.');
        else if (/(^|[^이])라이트|종이|paper|\blight\b/i.test(c) && !preset) put(null, 'theme', 'paper-classic', '종이 모드', '테마를 오닐 종이(라이트)로 바꿨어요.');
        if (/모노|mono|고정\s*폭/i.test(c)) put('ui', 'font', 'mono', '모노 서체');
        else if (/세리프|serif|명조/i.test(c) && !/산세리프|sans/i.test(c)) put('ui', 'font', 'serif', '세리프 서체');
        else if (/그로테스크|grotesk|산세리프|고딕|sans/i.test(c)) put('ui', 'font', 'grotesk', '그로테스크 서체');
        if (/촘촘|빽빽|compact|밀도\s*높/i.test(c)) put('ui', 'density', 0.88, '촘촘하게');
        else if (/넉넉|여유|comfortable|밀도\s*낮/i.test(c)) put('ui', 'density', 1.12, '넉넉하게');
        if (/둥글|round/i.test(c)) put('ui', 'radius', 8, '둥근 모서리');
        else if (/각지|직각|sharp|brutal/i.test(c)) put('ui', 'radius', 0, '직각 모서리');
        if (/색\s*(전환|반전|뒤집|스왑)|상승.{0,6}하락.{0,4}색|swap\s*colou?rs/i.test(c)) {
          put('style', 'barUp', sc.style.barDown, '상승 · 하락 색 전환', '상승 봉과 하락 봉의 색을 서로 바꿨어요.');
          put('style', 'barDown', sc.style.barUp);
        } else if (/초록|green|tv\s*색|트레이딩뷰\s*색/i.test(c)) { put('style', 'barUp', greenUp(store, sc.theme), '초록 · 빨강 봉'); }
        else if (/오닐\s*색|잉크\s*색|흑백/i.test(c)) put('style', 'barUp', inkUp(store, sc.theme), '오닐 잉크 봉');
        if (/액센트|포인트|강조\s*색|accent/i.test(c)) {
          const hex = c.match(/#[0-9a-f]{6}\b/i);
          const named = ACCENTS.find(([re]) => re.test(c));
          if (hex) put('ui', 'accent', hex[0].toUpperCase(), '액센트 ' + hex[0].toUpperCase());
          else if (named) put('ui', 'accent', named[1], '액센트 ' + named[2]);
        }

        /* ── bar style · scale ── */
        const bar = /중공|할로우|hollow|속\s*빈|빈\s*캔들/i.test(c) ? 'hollow' : /캔들|candle|봉\s*차트/i.test(c) ? 'candle'
          : /\bhlc\b|\bohlc\b|바\s*(차트|스타일)|^바(\s*로)?$|막대|오닐\s*바/i.test(c) ? 'ohlc'
          : /(^|[^임])라인\s*(차트|으로|로)|^라인$|line\s*chart|^line$|선\s*차트|종가\s*선/i.test(c) ? 'line' : null;
        if (bar) put(null, 'barStyle', bar, BAR_KO[bar], global.WATI18n && !global.WATI18n.isKo() ? ('Switched bar style to ' + bar + '.') : ('봉 스타일을 ' + ro(BAR_KO[bar]) + ' 바꿨어요.'));
        if (/로그|\blog\b/i.test(c)) put(null, 'scale', 'log', '로그 스케일', '가격축을 로그 스케일로 바꿨어요. 같은 % 움직임이 같은 높이로 보여요.');
        else if (/선형|linear|리니어/i.test(c)) put(null, 'scale', 'linear', '선형 스케일', '가격축을 선형 스케일로 바꿨어요.');

        /* ── timeframe · chart ── */
        if (/일봉|daily/i.test(c)) act('tf', '일봉', () => A.setTimeframe('daily'), '일봉으로 바꿨어요.');
        else if (/주봉|weekly/i.test(c)) act('tf', '주봉', () => A.setTimeframe('weekly'), '주봉으로 바꿨어요.');
        const sym = c.match(/syn-?\s*00([1-9])/i);
        if (sym && store.chartsById['SYN-00' + sym[1]]) { kind('chart'); actions.unshift(['SYN-00' + sym[1], () => A.selectChart('SYN-00' + sym[1]), 'SYN-00' + sym[1] + ' 차트를 열었어요.']); }
        else if (/(다음|이전|앞|prev|next)\s*(차트|종목|사례|chart)/i.test(c)) {
          const back = /이전|앞|prev/i.test(c);
          act('chart', back ? '이전 차트' : '다음 차트', () => {
            const list = store.charts;
            const at = Math.max(0, list.findIndex((x) => x.chartId === store.workspace.chartId));
            const next = list[(at + (back ? list.length - 1 : 1)) % list.length];
            A.selectChart(next.chartId);
            return next;
          }, (next) => (store.isBlind() ? '차트를 넘겼어요.' : '“' + next.title + '” 차트를 열었어요. (' + store.charts.length + '개 중)'));
        }
        if (/9\s*:\s*16|세로\s*(카드|영상|프레임)/.test(c)) put('card', 'ratio', '9:16', '9:16', '카드 비율을 9:16(쇼츠)으로 맞췄어요.');
        else if (/16\s*:\s*9|가로\s*(카드|영상|프레임)/.test(c)) put('card', 'ratio', '16:9', '16:9', '카드 비율을 16:9로 맞췄어요.');
        else if (/1\s*:\s*1|정사각/.test(c)) put('card', 'ratio', '1:1', '1:1', '카드 비율을 1:1로 맞췄어요.');

        /* ── a note pinned on the chart: "피벗 돌파 주석 달아줘" ── */
        const noteAdd = c.match(/^(.*?)\s*(?:이?라고\s*)?(?:주석|메모|콜아웃|라벨)\s*(?:을|를|좀|하나)?\s*(?:달아|달기|추가|넣어|붙여|적어|써\s*줘|남겨)/)
          || c.match(/^(?:add\s+)?(?:annotation|annotate|callout)\s*:?\s*(.+)$/i);
        if (noteAdd && !moduleHit) {
          const quoted = c.match(/["“'‘]([^"”'’]{1,50})["”'’]/);
          const label = (quoted ? quoted[1] : noteAdd[1].replace(/\s*(에|에다|위치에|자리에)$/, '')).trim().slice(0, 50) || '메모';
          const bars = store.getActiveBars();
          const cut = store.cutoff();
          const story = cut.active ? {} : store.getStory(store.getActiveChart(), store.workspace.tf);
          let at = cut.idx;
          let price = bars[at] ? bars[at].h : null;
          let where = cut.active ? '리플레이 커서 봉' : '마지막 봉';
          if (story.pivot && /피벗|pivot|돌파|breakout/i.test(label)) { at = story.pivot.i; price = story.pivot.price; where = '피벗 돌파 봉(' + story.pivot.date + ')'; }
          else if (story.peak && /고점|peak|신고가|클라이맥스|천장/i.test(label)) { at = story.peak.i; price = story.peak.price; where = '고점 봉(' + story.peak.date + ')'; }
          else if (story.base && /저점|바닥|베이스|base|\blow\b/i.test(label)) { at = story.base.lowI; price = story.base.low; where = '베이스 저점 봉'; }
          (patch.annotationsAdd = patch.annotationsAdd || []).push({
            id: 'me-' + Date.now().toString(36) + '-' + patch.annotationsAdd.length, type: 'callout', tier: 'user', label, sub: '',
            _rawBar: true, tf: store.workspace.tf, barIndex: at, peakBar: at, startBar: Math.max(0, at - 2), endBar: Math.min(bars.length - 1, at + 14), price
          });
          if (sc.ui.layers.user === false) layerSet('user', true, '내 드로잉 켜기');
          if (sc.overlays.motionAnnotations === false) put('overlays', 'motionAnnotations', true);
          kind('annotate');
          labels.push('주석 · ' + label);
          says.push('“' + label + '” 주석을 ' + where + '에 달았어요. 끌어서 옮길 수 있어요.');
        }

        /* ── moving averages by number: "이평선 20 50으로", "20일선", "40주선 꺼" ── */
        let maHit = false;
        const maLines = [];
        c.replace(/(\d{1,3})\s*(일|주)\s*(?:이동\s*평균\s*)?선/g, (m, n, u) => { maLines.push(Math.max(1, Math.round(u === '일' ? +n / 5 : +n))); return m; });
        if (!maLines.length && /이평|이동\s*평균|평균선|\bs?ma\b/i.test(c) && !/거래량/.test(c)) {
          (c.match(/\d{1,3}/g) || []).map(Number).filter((n) => n >= 2 && n <= 400).slice(0, 2).forEach((n) => maLines.push(Math.max(1, Math.round(weekly ? n : n / 5))));
        }
        if (maLines.length) {
          maHit = true;
          maLines.sort((a, b) => a - b);
          const slots = maLines.length > 1 ? [['Short', maLines[0]], ['Long', maLines[maLines.length - 1]]]
            : [[/장기|long/i.test(c) || (!/단기|short/i.test(c) && maLines[0] >= 25) ? 'Long' : 'Short', maLines[0]]];
          slots.forEach(([slot, w]) => {
            const ko = slot === 'Short' ? '단기' : '장기';
            if (off) put('overlays', 'ma' + slot, false, ko + ' 이평 끄기', ko + ' 이동평균선을 껐어요.');
            else {
              put('style', 'ma' + slot + 'Period', clamp(w, 1, 400), ko + ' ' + maName(w));
              put('overlays', 'ma' + slot, true);
            }
          });
          if (!off) says.push('이동평균을 ' + slots.map(([slot, w]) => (slot === 'Short' ? '단기 ' : '장기 ') + maName(w)).join(' · ') + '으로 맞췄어요. 기간은 주봉 기준으로 저장되고 일봉에서는 ×5로 보여요.');
        }

        /* ── built-in script indicators: 과열 구간 · 거래량 급증 · EPS 가속 ── */
        let indHit = false;
        for (const [id, re, name] of IND_WORDS) {
          if (!re.test(c)) continue;
          indHit = true;
          const item = store.indicators.items.find((x) => x.id === id) || store.createDefaultIndicatorsDoc().items.find((x) => x.id === id);
          if (!item) continue;
          (patch.indicatorsAdd = patch.indicatorsAdd || []).push(Object.assign({}, item, { enabled: !off }));
          kind('ind');
          labels.push(name + (off ? ' 끄기' : ' 켜기'));
          says.push(off ? name + ' 표시를 껐어요.' : id === 'ma10-overheat' ? '단기 이평에서 +15% 넘게 벌어진 과열 구간을 차트에 칠했어요.'
            : id === 'vol-surge-pocket' ? '평균의 1.45배 넘게 터진 양봉에 거래량 급증 마커를 찍었어요.' : 'EPS 성장률이 가속한 분기에 배지를 달았어요.');
        }

        /* ── chart panels and overlays ── */
        if (!moduleHit && !noteAdd) {
          const pct = c.match(/(\d{1,2})\s*%/);
          const resize = (key, cur, name, lo, hi) => {
            const v = pct ? +pct[1] : BIG.test(c) ? cur + 8 : SMALL.test(c) ? cur - 6 : null;
            if (v == null) return false;
            const to = clamp(Math.round(v), lo, hi);
            put('panels', key, to, name + ' ' + to + '%', name + ' 패널을 ' + to + '%로 ' + (to > cur ? '키웠어요.' : to < cur ? '줄였어요.' : '맞췄어요. 이미 ' + (to >= hi ? '가장 큰' : '가장 작은') + ' 크기예요.'));
            return true;
          };
          if (indHit) { /* the indicator rule already answered this clause */ }
          else if (/거래량\s*(평균|ma)/i.test(c)) put('overlays', 'volMa', !off, '거래량 평균' + (off ? ' 끄기' : ' 켜기'));
          else if (/거래량|volume|\bvol\b/i.test(c)) {
            if (!resize('volumeRatio', sc.panels.volumeRatio, '거래량', 8, 34) && off) {
              put('panels', 'volumeRatio', 8, '거래량 최소', '거래량 패널을 가장 낮은 8%로 줄였어요. 거래량은 이 도판의 근거라서 완전히 숨기지는 않아요.');
            }
          }
          if (/\brs\b|상대\s*강도/i.test(c) && (pct || BIG.test(c) || SMALL.test(c))) { put('overlays', 'rs', true); resize('rsRatio', sc.panels.rsRatio == null ? 12 : sc.panels.rsRatio, 'RS', 4, 30); }
          else for (const [g, key, re, name] of TOGGLES) {
            if (!re.test(c) || (maHit && (key === 'maShort' || key === 'maLong'))) continue;
            if (g === 'layers') layerSet(key, !off, name + (off ? ' 끄기' : ' 켜기'));
            else put(g, key, !off, name + (off ? ' 끄기' : ' 켜기'), key === 'rs' ? (off ? 'RS 선과 RS 패널을 숨겼어요.' : 'RS(상대강도) 패널을 켰어요.') : null);
            if (key === 'rs' && !off && sc.panels.rsRatio === 0) put('panels', 'rsRatio', 12);
          }
          if (!indHit && /실적|\beps\b|매출|분기/i.test(c)) {
            const mode = off ? 'off' : /띠|스트립|strip|한\s*줄|얇게/i.test(c) ? 'strip' : /강조|크게|자세히|패널|panel/i.test(c) ? 'panel' : 'strip';
            const funds = store.getActiveChart().fundamentals;
            put('ui', 'fund', mode, off ? '실적 끄기' : mode === 'panel' ? '실적 패널' : '실적 띠',
              (off ? '분기 실적을 숨겼어요.' : mode === 'panel' ? '분기 실적을 패널로 크게 펼쳤어요.' : '분기 실적을 차트 아래 한 줄 띠로 붙였어요.')
              + (!off && !(funds && funds.length) ? ' 다만 이 차트에는 분기 실적 데이터가 없어서 보이지 않아요.' : ''));
            if (mode === 'panel' && sc.panels.fundamentalsRatio === 0) put('panels', 'fundamentalsRatio', 11);
          }
          if (/격자|그리드|grid/i.test(c)) {
            put('overlays', 'grid', !off);
            put('ui', 'grid', off ? 'off' : /점|dot/i.test(c) ? 'dots' : 'lines', off ? '격자 끄기' : '격자');
          }
          if (/주석|콜아웃|callout/i.test(c)) put('ui', 'callouts', off ? 'off' : /조용|작게|quiet/i.test(c) ? 'quiet' : 'full', off ? '주석 끄기' : '저자 콜아웃');
          if (/축/.test(c) && (BIG.test(c) || SMALL.test(c))) put('ui', 'axisWidth', clamp((sc.ui.axisWidth || 64) + (BIG.test(c) ? 12 : -12), 48, 96), '가격축 폭');
        }

        /* ── modes: blind · replay ── */
        if (/블라인드|blind/i.test(c)) {
          if (off || STOP.test(c)) act('blind', '블라인드 종료', () => global.WATReplay.endBlind60(false), '블라인드 세션을 끝냈어요.');
          else act('blind', '60초 블라인드', () => global.WATReplay.startBlind60(false), '종목과 날짜를 가렸어요. 60초 안에 진입 · 관망 · 손절 중 하나를 봉인해 보세요.');
        } else if (/리플레이|replay|미래\s*가려|복기/i.test(c)) {
          const stop = off || STOP.test(c);
          if (/일시\s*정지|멈춰|멈추|pause/i.test(c)) act('replay', '재생 멈춤', () => global.WATReplay.stopPlay(), '재생을 멈췄어요.');
          else {
            act('replay', stop ? '리플레이 끄기' : '리플레이', () => global.WATReplay.toggleReplay(!stop),
              stop ? '리플레이를 끝내고 전체 차트를 다시 펼쳤어요.' : '미래 봉을 가렸어요. → 키나 아래 버튼으로 한 봉씩 열어 보세요.');
            if (!stop && /재생|자동|play/i.test(c)) act('replay', '재생', () => global.WATReplay.startPlay());
          }
        } else if (/(다음|이전)\s*봉|한\s*봉/i.test(c)) {
          const back = /이전|뒤로/i.test(c);
          act('replay', back ? '이전 봉' : '다음 봉', () => { if (!store.workspace.replayActive) global.WATReplay.toggleReplay(true); else global.WATReplay.stepBar(back ? -1 : 1); }, back ? '한 봉 뒤로 갔어요.' : '한 봉 열었어요.');
        }

        /* ── export · storage · agents: buttons first, files only when asked to save ── */
        if (!moduleHit && /png|카드|쇼츠|shorts|릴스|reels|썸네일|스크린샷|캡처/i.test(c) && !(patch.card && !SAVE.test(c))) {
          const ratio = /9\s*:\s*16|쇼츠|shorts|릴스|reels|세로/i.test(c) ? '9:16' : /1\s*:\s*1|정사각/.test(c) ? '1:1' : /16\s*:\s*9|가로/.test(c) ? '16:9' : null;
          if (SAVE.test(c)) {
            const r = ratio || sc.card.ratio;
            act('export', 'PNG ' + r, () => { global.WATExporter.exportPng(r, sc.card.title).catch((e) => A.toast('PNG 추출 실패: ' + e.message)); }, r + ' PNG 카드를 이 브라우저에서 바로 저장했어요.');
          } else {
            kind('export');
            says.push((ratio === '9:16' ? '쇼츠용 9:16 카드' : '공유 카드') + '는 서버 없이 이 브라우저가 바로 그려요. 아래에서 고르면 즉시 내려받습니다.');
          }
        }
        if (!preset && /영상|동영상|webm|비디오|video|녹화/i.test(c)) {
          kind('export');
          says.push('리플레이 영상은 이 브라우저의 MediaRecorder가 WebM으로 녹화해요. 아래 버튼을 누르면 8초 분량을 바로 저장합니다.');
        }
        if (/백업|backup/i.test(c)) {
          kind('store');
          says.push('백업은 SHA-256 무결성 값이 든 .wat.json 한 장이에요. 값이 맞지 않는 파일은 복원하지 않습니다.');
        }
        if (/드라이브|\bdrive\b|동기화|\bsync\b/i.test(c)) {
          if (OPEN.test(c)) act('store', '내 Drive 열기', () => document.getElementById('btnDriveOpen').click(), '저장소 창을 열었어요. 연결을 누르기 전에는 외부 요청이 0건이에요.');
          else { kind('store'); says.push('기록은 당신의 Drive에만 평문 JSON으로 둬요. 연결을 누르기 전에는 외부 요청이 0건입니다.'); }
        }
        if (/\bmcp\b|에이전트\s*(연결|페어링)/i.test(c)) {
          if (OPEN.test(c)) act('store', 'MCP 연결 창', () => A.openDialog('mcpDialog'), 'MCP 페어링 창을 열었어요. 터미널에 찍힌 포트와 1회 코드를 넣으세요.');
          else { kind('store'); says.push('wat-mcp는 내 컴퓨터의 127.0.0.1에서만 열려요. 포트와 1회 코드로 이 탭과 페어링합니다.'); }
        }
        if (/팩\s*(불러|열|추가|가져)|차트\s*팩|\.wat-pack|csv\s*(추가|불러|올려|업로드)|차트\s*(추가|올려|업로드)/i.test(c)) {
          act('store', '차트 불러오기', () => A.openUpload(), 'CSV · JSON · 프라이빗 차트 팩(.wat-pack.json)을 고르는 창을 열었어요. 파일은 이 브라우저 밖으로 나가지 않아요.');
        }

        /* ── undo · redo ── */
        if (/되돌려|되돌리|undo|방금\s*거\s*취소|취소해|원래대로/i.test(c)) act('undo', '되돌리기', () => A.undo(), (label) => (label ? '방금 변경을 되돌렸어요 · ' + label : '되돌릴 변경이 없어요.'));
        else if (/다시\s*(실행|적용)|redo/i.test(c)) act('undo', '다시 실행', () => A.redo(), (label) => (label ? '다시 적용했어요 · ' + label : '다시 적용할 변경이 없어요.'));

        if (labels.length + actions.length + kinds.length + says.length === mark) misses.push(c);
      }
      if (plain.length) says.push(plain.slice(0, 4).join(', ') + (plain.length > 4 ? ' 외 ' + (plain.length - 4) + '건' : '') + ' 적용했어요.');
      return {
        patch, actions, kinds, says, misses, count: Object.keys(patch).length,
        label: labels.slice(0, 3).join(' · ') + (labels.length > 3 ? ' 외 ' + (labels.length - 3) : '')
      };
    },
    run(text, source) {
      let out;
      let entry;
      try {
        out = ai.parse(text);
      } catch (e) {
        out = { patch: {}, actions: [], kinds: [], says: [], misses: [], count: 0, error: e.message };
      }
      if (!out.count && !out.actions.length && !out.kinds.length) {
        entry = { text, ok: false, unparsed: !out.error, message: out.error || '이 문장은 아직 패치로 옮기지 못했어요. 로컬 규칙이라 어휘가 좁습니다. 대화 패널의 AI 프롬프트 복사로 원하는 모델에게 맡겨 보세요.' };
      } else {
        try {
          const says = out.says.slice();
          if (out.count) Customizer.applyValidatedPatch(out.patch, '문장 · ' + (out.label || text).slice(0, 40));
          out.actions.forEach(([, run, say]) => {
            const result = run();
            const line = typeof say === 'function' ? say(result) : say;
            if (line) says.push(line);
          });
          entry = {
            text, ok: true, patch: out.count ? out.patch : null, kinds: out.kinds, says, misses: out.misses, changed: Boolean(out.count),
            label: [out.label].concat(out.actions.map((a) => a[0])).filter(Boolean).join(' · ') || (says[0] || text).slice(0, 60)
          };
        } catch (e) {
          entry = { text, ok: false, message: e.message };
        }
      }
      entry.source = source || 'bar';
      ai.log.push(entry);
      if (ai.log.length > 60) ai.log.shift();
      global.WATLayout.update('ai-log');
      /* the chat panel answers in a bubble when it is showing; otherwise a toast does */
      const shown = global.WATChat ? global.WATChat.onEntry(entry) : false;
      if (source !== 'console' && !shown) {
        if (entry.ok) global.WATApp.toast('✓ ' + entry.label, out.count ? { action: '되돌리기 ⌘Z', run: () => global.WATApp.undo() } : null);
        else global.WATApp.toast(entry.message, { ms: 6000, action: '대화 열기', run: () => global.WATChat && global.WATChat.open(true) });
      }
      Customizer.render('ai-log');
      return entry;
    }
  };

  /* ───────────── small control builders ───────────── */
  const store = () => global.WATStore;
  const commit = (label, mutate, reason) => {
    const s = store();
    s.pushUndo(label);
    mutate(s.scene, s);
    s.applyThemeDom();
    s.emit(reason || 'style');
  };
  const seg = (cur, opts, label, on) => el('div.seg', { role: 'group', 'aria-label': label }, opts.map(([v, t, cls]) =>
    el('button' + (cls ? '.' + cls : ''), { type: 'button', 'aria-pressed': String(cur === v), onclick: () => on(v, t) }, t)));
  const chip = (on, label, toggle) => el('button.chip', { type: 'button', 'aria-pressed': String(Boolean(on)), onclick: toggle }, label);
  const slider = (label, min, max, step, value, show, set) => {
    let started = false;
    const out = el('output', { text: show(value) });
    const input = el('input', { type: 'range', min, max, step, 'aria-label': label });
    input.value = value;
    input.addEventListener('input', () => {
      const s = store();
      if (!started) { s.pushUndo(label); started = true; }
      set(s.scene, +input.value);
      out.textContent = show(+input.value);
      s.applyThemeDom();
      s.emit('style-live');
    });
    input.addEventListener('change', () => {
      started = false;
      store().emit('style');
    });
    return el('label.sld', el('span', label), input, out);
  };
  const field = (label, ...kids) => el('div.fld', el('span', label), kids);
  const group = (title, hint, ...kids) => el('section.grp', el('h3', title, hint ? el('i', hint) : null), kids);
  const color = (label, key) => {
    const s = store();
    const value = (s.scene.style[key] || '#000000').toUpperCase();
    const hex = el('code', value);
    const chipEl = el('span.color-chip');
    chipEl.style.background = value;
    let started = false;
    const input = el('input', { type: 'color', 'aria-label': label });
    input.value = value;
    input.addEventListener('input', () => {
      if (!started) { s.pushUndo('색 · ' + label); started = true; }
      s.scene.style[key] = input.value.toUpperCase();
      hex.textContent = input.value.toUpperCase();
      chipEl.style.background = input.value;
      s.applyThemeDom();
      s.emit('style-live');
    });
    input.addEventListener('change', () => { started = false; s.emit('style'); });
    return el('label.color-item', el('span', label), el('span.color-well', chipEl, hex, input));
  };

  const thumbs = {
    zen: '<rect x="1" y="1" width="5" height="29"/><rect x="6" y="1" width="49" height="29"/><polyline points="10,24 18,21 24,23 31,15 38,17 45,8 51,10"/><rect x="1" y="30" width="54" height="5"/>',
    plate: '<rect x="3" y="3" width="36" height="27"/><rect x="5" y="5" width="32" height="23"/><polyline points="8,23 14,21 19,22 24,15 29,16 34,9"/><path d="M43 6h10M43 10h10M43 14h7M43 20h10M43 24h8"/><rect x="1" y="32" width="54" height="3"/>',
    terminal: '<rect x="1" y="1" width="4" height="29"/><rect x="5" y="1" width="10" height="29"/><rect x="15" y="1" width="28" height="18"/><rect x="15" y="19" width="14" height="11"/><rect x="29" y="19" width="14" height="11"/><rect x="43" y="1" width="12" height="29"/><polyline points="18,15 23,13 27,14 32,8 36,9 40,4"/><rect x="1" y="30" width="54" height="5"/>',
    studio: '<rect x="1" y="1" width="4" height="22"/><rect x="5" y="1" width="34" height="22"/><rect x="43" y="2" width="9" height="16"/><polyline points="8,18 14,16 19,17 24,10 29,11 35,5"/><path d="M3 26h20M26 26h12M8 29h16M30 29h20M3 32h9M15 32h22"/><rect x="1" y="23" width="54" height="12"/>'
  };
  function presetStrip() {
    const cur = store().scene.preset;
    return el('div.presets', Object.keys(L.PRESETS).map((id) => {
      const p = L.PRESETS[id];
      return el('button.preset', { type: 'button', 'aria-pressed': String(cur === id), title: p.note, data: { preset: id }, onclick: () => Customizer.applyPreset(id) },
        el('span.preset-top', el('span.preset-thumb', { html: '<svg viewBox="0 0 56 36" fill="none" stroke="currentColor" stroke-width="1" aria-hidden="true">' + thumbs[id] + '</svg>' }), el('kbd', p.key)),
        el('span.preset-txt', el('b', p.name), el('i', p.ko)));
    }));
  }

  /* ───────────── tabs ───────────── */
  const tabs = {
    assemble() {
      const s = store();
      const sc = s.scene;
      const rows = Object.keys(L.MODULES).filter((t) => t !== 'chart').map((type) => {
        const spec = L.MODULES[type];
        const on = L.has(sc.layout, type);
        const dock = (edge) => L.commit(spec.ko + ' 붙이기', L.dock(sc.layout, type, edge));
        return el('div.mrow', {
          draggable: 'true', data: { on: String(on), module: type },
          ondragstart: (e) => { e.dataTransfer.setData('text/plain', type); e.dataTransfer.effectAllowed = 'move'; L.dockDrag.begin(type); },
          ondragend: () => L.dockDrag.end()
        },
          el('span.mrow-grip', { html: icons.grip, 'aria-hidden': 'true' }),
          el('span.mrow-name', el('b', spec.ko), el('i', spec.en)),
          el('span.mrow-edges', spec.edges.map((edge) => el('button', { type: 'button', title: EDGE_KO[edge] + '에 붙이기', 'aria-label': spec.ko + ' ' + EDGE_KO[edge] + '에 붙이기', onclick: () => dock(edge) }, el('i.edge-' + edge)))),
          el('button.switch', {
            type: 'button', role: 'switch', 'aria-checked': String(on), 'aria-label': spec.ko + ' 켜기/끄기',
            onclick: () => (on ? L.commit(spec.ko + ' 떼기', L.undock(sc.layout, type)) : dock(spec.edges[0]))
          }));
      });
      const ov = (key, label) => chip(sc.overlays[key], label, () => commit(label + (sc.overlays[key] ? ' 끄기' : ' 켜기'), (x) => { x.overlays[key] = !x.overlays[key]; }, 'overlays'));
      const layer = (key, label) => chip(sc.ui.layers[key] !== false, label, () => commit(label + ' 레이어', (x) => { x.ui.layers[key] = x.ui.layers[key] === false; }, 'layers'));
      return [
        group('모듈', '끌어서 화면 가장자리에 놓거나, 방향을 누르세요', el('div.mrows', rows)),
        group('차트 패널', null,
          slider('거래량 높이', 8, 34, 1, sc.panels.volumeRatio, (v) => v + '%', (x, v) => { x.panels.volumeRatio = v; }),
          slider('RS 높이', 0, 30, 1, sc.panels.rsRatio == null ? 12 : sc.panels.rsRatio, (v) => (v ? v + '%' : '끔'), (x, v) => { x.panels.rsRatio = v; }),
          slider('실적 패널', 0, 28, 1, sc.panels.fundamentalsRatio == null ? 11 : sc.panels.fundamentalsRatio, (v) => (v ? v + '%' : '끔'), (x, v) => { x.panels.fundamentalsRatio = v; }),
          slider('가격축 폭', 48, 96, 2, sc.ui.axisWidth || 64, (v) => v + 'px', (x, v) => { x.ui.axisWidth = v; }),
          field('분기 실적', seg(sc.ui.fund, [['off', '끔'], ['strip', '띠'], ['panel', '패널']], '분기 실적', (v, t) => commit('분기 실적 · ' + t, (x) => { x.ui.fund = v; }))),
          field('저자 주석', seg(sc.ui.callouts, [['off', '끔'], ['quiet', '조용히'], ['full', '콜아웃']], '저자 주석', (v, t) => commit('저자 주석 · ' + t, (x) => { x.ui.callouts = v; })))),
        group('지표 · 레이어', null,
          el('div.chips', ov('maShort', '단기 이평'), ov('maLong', '장기 이평'), ov('sp500', 'S&P500'), ov('rs', 'RS'), ov('volMa', '거래량 평균'), ov('pivot', '피벗선'),
            ov('motionAnnotations', '모션 주석'),
            chip(sc.ui.watermark, '워터마크', () => commit('워터마크', (x) => { x.ui.watermark = !x.ui.watermark; })),
            layer('author', '저자'), layer('user', '내 드로잉'), layer('ai', '[AI]'))),
        group('워크벤치', null, field('위치', seg(global.WATApp.ui.side, [['left', '왼쪽'], ['right', '오른쪽']], '워크벤치 위치', (v) => global.WATApp.setBenchSide(v))))
      ];
    },
    style() {
      const s = store();
      const sc = s.scene;
      const pal = s.THEME_PALETTES[sc.theme];
      const tv = greenUp(s, sc.theme);
      const ko = !global.WATI18n || global.WATI18n.isKo();
      const skinShort = { 'pirate-night': ko ? '잉크' : 'Ink', 'x-lights-out': ko ? 'X 블랙' : 'X Black', 'x-dim': ko ? 'X 딤' : 'X Dim', 'paper-classic': ko ? '종이' : 'Paper' };
      const skinSeg = seg(sc.theme, s.THEME_ORDER.map((id) => [id, skinShort[id]]), ko ? '스킨' : 'Skin', (v) => global.WATApp.setSkin(v));
      skinSeg.classList.add('skin-seg');
      Array.from(skinSeg.children).forEach((b, i) => { b.title = s.themeLabel(s.THEME_ORDER[i]); b.dataset.skin = s.THEME_ORDER[i]; });
      return [
        group('바탕', null,
          field(ko ? '스킨' : 'Skin', skinSeg),
          field('액센트', el('div.swatches',
            ACCENTS.map(([, hex, name]) => {
              const b = el('button', { type: 'button', title: name, 'aria-label': '액센트 ' + name, 'aria-pressed': String((sc.ui.accent || '').toUpperCase() === hex), onclick: () => commit('액센트 ' + name, (x) => { x.ui.accent = hex; }) });
              b.style.background = hex;
              return b;
            }),
            el('label.swatch-pick', { title: '직접 고르기' }, el('input', { type: 'color', value: sc.ui.accent, 'aria-label': '액센트 색 직접 고르기', onchange: (e) => commit('액센트 ' + e.target.value.toUpperCase(), (x) => { x.ui.accent = e.target.value.toUpperCase(); }) }), '#')))),
        group('타이포', null,
          field('서체', seg(sc.ui.font, [['grotesk', 'Grotesk', 'f-grotesk'], ['mono', 'Mono', 'f-mono'], ['serif', 'Serif', 'f-serif']], '서체', (v, t) => commit('서체 · ' + t, (x) => { x.ui.font = v; }))),
          slider('밀도', 0.8, 1.25, 0.01, sc.ui.density || 1, (v) => (v < 0.93 ? '촘촘 ' : v > 1.07 ? '넉넉 ' : '기본 ') + Math.round(v * 100), (x, v) => { x.ui.density = v; }),
          slider('모서리', 0, 10, 1, sc.ui.radius || 0, (v) => v + 'px', (x, v) => { x.ui.radius = v; })),
        group('봉', null,
          field('스타일', seg(sc.barStyle, [['ohlc', 'HLC'], ['candle', '캔들'], ['hollow', '할로우'], ['line', '라인']], '봉 스타일', (v, t) => commit('봉 · ' + t, (x) => { x.barStyle = v; }))),
          field('색', seg((sc.style.barUp || '').toUpperCase() === tv ? 'tv' : 'ink', [['ink', '오닐 잉크'], ['tv', '초록 · 빨강']], '봉 색', (v) => commit('봉 색', (x) => { x.style.barUp = v === 'tv' ? tv : inkUp(s, sc.theme); x.style.barDown = pal.barDown; }))),
          field('스케일', seg(sc.scale, [['log', '로그'], ['linear', '선형']], '스케일', (v, t) => commit('스케일 · ' + t, (x) => { x.scale = v; }, 'scale'))),
          field('격자', seg(sc.overlays.grid ? sc.ui.grid : 'off', [['off', '없음'], ['dots', '점'], ['lines', '선']], '격자', (v, t) => commit('격자 · ' + t, (x) => { x.overlays.grid = v !== 'off'; if (v !== 'off') x.ui.grid = v; })))),
        group('색상', '차트와 범례가 함께 바뀝니다',
          el('div.color-grid', color('차트 배경', 'plotBg'), color('상승 봉', 'barUp'), color('하락 봉', 'barDown'), color('단기 이평', 'maShortColor'),
            color('장기 이평', 'maLongColor'), color('피벗 · 저자', 'pivotColor'), color('RS 선', 'rsColor'), color('S&P500', 'sp500Color'))),
        group('이동평균', '주봉 기준 · 일봉은 ×5',
          slider('단기 기간', 5, 60, 1, sc.style.maShortPeriod, (v) => String(v), (x, v) => { x.style.maShortPeriod = v; }),
          slider('단기 굵기', 0.8, 4, 0.05, sc.style.maShortWidth, (v) => Number(v).toFixed(2) + 'px', (x, v) => { x.style.maShortWidth = v; }),
          slider('장기 기간', 20, 200, 5, sc.style.maLongPeriod, (v) => String(v), (x, v) => { x.style.maLongPeriod = v; }),
          slider('장기 굵기', 0.8, 4, 0.05, sc.style.maLongWidth, (v) => Number(v).toFixed(2) + 'px', (x, v) => { x.style.maLongWidth = v; })),
        el('button.btn.wide', { type: 'button', id: 'btnResetStyle', onclick: () => { s.resetStyle(); global.WATApp.toast('도판 스타일을 기본값으로 되돌렸어요.', { action: '되돌리기', run: () => global.WATApp.undo() }); } }, '스타일 기본값으로'),
        el('p.fine', '색을 바꿔도 상승·하락은 형태로도 구분됩니다. HLC는 종가 틱, 캔들은 몸통, 체결은 ▲▼.')
      ];
    },
    indicators() {
      const s = store();
      const draft = Customizer.indDraft;
      const status = el('div.verdict', { id: 'indRunStatus', data: { state: draft.state || '' }, text: draft.status || '격리 프레임의 Worker에서 실행 · 1,500ms를 넘기면 강제 종료' });
      const name = el('input', { type: 'text', id: 'indEditName', maxlength: '60', placeholder: '지표 이름', 'aria-label': '지표 이름', value: draft.name });
      const code = el('textarea.code', { id: 'indEditCode', rows: '9', spellcheck: 'false', 'aria-label': '지표 코드', placeholder: '// function compute({ bars, tf, fundamentals, helpers }) { return { lines, bands, highlights, markers, badges }; }' });
      code.value = draft.code;
      name.addEventListener('input', () => { draft.name = name.value; });
      code.addEventListener('input', () => { draft.code = code.value; });
      const setStatus = (text, state) => { draft.status = text; draft.state = state || ''; status.textContent = text; status.dataset.state = state || ''; };
      const run = async () => {
        const title = name.value.trim() || '커스텀 지표';
        const src = code.value.trim();
        if (!src) return;
        setStatus('격리 프레임에서 검증 중…');
        try {
          const id = draft.id || ('custom-' + Date.now());
          const item = { id, name: title.slice(0, 60), author: 'User', enabled: true, params: {}, description: '사용자 커스텀 지표', code: src };
          await global.WATSandbox.executeOne(item, s.getActiveBars(), s.workspace.tf, s.getActiveChart().fundamentals);
          s.pushUndo('지표 저장');
          const ex = s.indicators.items.findIndex((x) => x.id === id);
          if (ex >= 0) s.indicators.items[ex] = item; else s.indicators.items.push(item);
          draft.id = id;
          draft.status = '✓ 샌드박스 검증을 통과해 차트에 반영했어요.';
          draft.state = 'ok';
          s.emit('indicators');
          await global.WATSandbox.recomputeAll();
        } catch (err) {
          setStatus('오류 · ' + err.message, 'bad');
        }
      };
      const cards = s.indicators.items.map((ind) => el('div.script', { data: { on: String(Boolean(ind.enabled)), id: ind.id } },
        el('header', el('b', { text: ind.name }),
          el('button.link', { type: 'button', onclick: () => { Customizer.indDraft = { id: ind.id, name: ind.name, code: ind.code, status: '', state: '' }; Customizer.render('indicator-edit', true); } }, '편집'),
          el('button.link', { type: 'button', onclick: () => { s.pushUndo('지표 삭제'); s.indicators.items = s.indicators.items.filter((x) => x.id !== ind.id); s.emit('indicators'); global.WATSandbox.recomputeAll(); } }, '삭제'),
          el('button.switch', { type: 'button', role: 'switch', 'aria-checked': String(Boolean(ind.enabled)), 'aria-label': ind.name + ' 켜기/끄기', onclick: () => { s.pushUndo(ind.name + (ind.enabled ? ' 끄기' : ' 켜기')); ind.enabled = !ind.enabled; s.emit('indicators'); global.WATSandbox.recomputeAll(); } })),
        el('p.script-meta', { text: (ind.author ? ind.author + ' · ' : '') + (ind.description || '') })));
      const catalog = global.WATSandbox.COMMUNITY_CATALOG.map((item) => {
        const installed = s.indicators.items.some((x) => x.id === item.id);
        return el('div.script', { data: { on: 'false', catalog: item.id } },
          el('header', el('b', { text: item.name }),
            el('button.btn', { type: 'button', disabled: installed ? '' : null, onclick: async () => {
              s.pushUndo('커뮤니티 지표 설치');
              s.indicators.items.push(Object.assign({ enabled: true, params: {} }, item));
              s.emit('indicators');
              await global.WATSandbox.recomputeAll();
              global.WATApp.toast('커뮤니티 지표 "' + item.name + '"을(를) 설치했어요.');
            } }, installed ? '설치됨 ✓' : '＋ 설치')),
          el('p.script-meta', { text: item.author + ' · ' + item.description }));
      });
      const importInput = el('input', { type: 'file', id: 'fileImportIndPack', accept: '.json,.wat-ind.json', hidden: '' });
      importInput.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const added = global.WATSandbox.importPackText(await file.text());
          await global.WATSandbox.recomputeAll();
          global.WATApp.toast('지표 ' + added + '개를 설치했어요.');
        } catch (err) { global.WATApp.toast('가져오기 실패: ' + err.message); }
        e.target.value = '';
      });
      return [
        group('활성 스크립트 지표', '격리 실행 · eval 권한 없음', cards.length ? cards : el('p.fine', '설치된 지표가 없어요.'),
          el('div.btn-row',
            el('button.btn', { type: 'button', id: 'btnExportIndPack', onclick: () => {
              global.WATModules.files.download('my-indicators.wat-ind.json', JSON.stringify({ format: 'wat-indicator-pack', schemaVersion: 1, exportedAt: new Date().toISOString(), items: s.indicators.items }, null, 2), 'application/json');
              global.WATApp.toast('.wat-ind.json 지표 팩을 내보냈어요.');
            } }, '.wat-ind.json 내보내기'),
            el('label.btn', '가져오기', importInput))),
        group('코드 편집기', draft.id ? '편집 중 · ' + draft.id : '새 지표',
          name, code,
          el('div.btn-row',
            el('button.btn.solid', { type: 'button', id: 'btnRunIndicatorCode', onclick: run }, '▶ 실행 · 저장'),
            el('button.btn', { type: 'button', id: 'btnNewIndicator', onclick: () => { Customizer.indDraft = newDraft(); Customizer.render('indicator-edit', true); } }, '새 지표')),
          status),
        group('커뮤니티 지표 카탈로그', '1클릭 설치', catalog),
        el('p.fine', '지표 코드는 출처가 다른 격리 프레임 안의 Worker에서만 계산됩니다. 네트워크와 저장소에 닿지 못하고, 무한 루프는 1.5초에 끊깁니다.')
      ];
    },
    ai() {
      const s = store();
      const input = el('input.ai-input', { type: 'text', spellcheck: 'false', autocomplete: 'off', placeholder: '무엇을 마개조할까요?  예: 터미널로 바꾸고 거래량 크게', 'aria-label': '마개조 명령' });
      const patch = el('textarea.code', { id: 'aiPatchInput', rows: '6', spellcheck: 'false', placeholder: '{"preset":"terminal","ui":{"accent":"#2DD4BF"}}  또는  {"format":"WAT_PATCH_V1","ops":[…]}', 'aria-label': '패치 붙여넣기' });
      patch.value = Customizer.patchDraft;
      const verdict = el('div.verdict', { id: 'aiPatchStatus' }, '모델의 답을 그대로 붙여도 돼요. ```json 블록만 골라 읽습니다.');
      const diff = el('ul.diff', { id: 'aiDiffPreview' });
      const check = () => {
        Customizer.patchDraft = patch.value;
        if (!patch.value.trim()) { verdict.textContent = '모델의 답을 그대로 붙여도 돼요. ```json 블록만 골라 읽습니다.'; verdict.dataset.state = ''; fill(diff); applyBtn.disabled = true; return null; }
        try {
          const res = validatePatchOnCopy(patch.value);
          Customizer.lastValidated = res;
          if (!res.ok) {
            verdict.textContent = '검증 실패 · 원본은 그대로예요 (' + res.errors.length + '건)';
            verdict.dataset.state = 'bad';
            fill(diff, res.errors.slice(0, 8).map((e) => el('li.bad', { text: e })));
            applyBtn.disabled = true;
            return res;
          }
          verdict.textContent = '✓ 사본 검증 통과 · 변경 ' + res.diffLines.length + '건 · 적용하면 Undo 한 번으로 돌아옵니다';
          verdict.dataset.state = 'ok';
          fill(diff, res.diffLines.slice(0, 14).map((l) => el('li', { text: l })));
          applyBtn.disabled = false;
          return res;
        } catch (err) {
          verdict.textContent = 'JSON으로 읽지 못했어요 → ' + err.message;
          verdict.dataset.state = 'bad';
          fill(diff);
          applyBtn.disabled = true;
          return null;
        }
      };
      const applyBtn = el('button.btn.solid', { type: 'button', id: 'btnApplyAiPatch', disabled: '', onclick: () => {
        const res = check();
        if (!res || !res.ok) return;
        try {
          const lines = Customizer.applyValidatedPatch(patch.value, 'AI Patch 적용');
          Customizer.patchDraft = '';
          global.WATApp.toast('✓ 패치 ' + lines.length + '건을 원자적으로 적용했어요.', { action: '되돌리기 ⌘Z', run: () => global.WATApp.undo() });
        } catch (err) { verdict.textContent = '적용 실패 · ' + err.message; verdict.dataset.state = 'bad'; }
      } }, '원자적 적용');
      patch.addEventListener('input', check);
      const hist = s.undoStack.slice(-7).reverse();
      const out = [
        group('문장으로 고치기', '로컬 규칙 · 모델 호출 0',
          el('form.ai-form', { onsubmit: (e) => { e.preventDefault(); const v = input.value.trim(); if (v) ai.run(v, 'bench'); } }, el('span.prompt', 'wat>'), input, el('button.btn.solid', { type: 'submit' }, '적용')),
          el('div.chips.ex', ai.examples.map((t) => el('button.chip.ex', { type: 'button', onclick: () => ai.run(t, 'bench') }, t)))),
        group('원클릭 AI 마개조 데모', '미리 써 둔 패치 · 지표 + [AI] 주석',
          el('div.chips',
            el('button.chip.ex', { type: 'button', id: 'btnAiPreset1', onclick: () => Customizer.applyAiPreset('classic-remaster') }, '오닐 클래식 도판 리마스터'),
            el('button.chip.ex', { type: 'button', id: 'btnAiPreset2', onclick: () => Customizer.applyAiPreset('night-radar') }, '야간 돌파 레이더 [AI]'))),
        group('진짜 모델에게 맡기기', '붙여넣기로 오가는 왕복 · 또는 헤더의 MCP',
          el('ol.steps',
            el('li', el('button.btn', { type: 'button', id: 'btnCopyAiPrompt', onclick: () => global.WATApp.copy(buildPromptForAI(), 'scene 과 허용 어휘를 복사했어요. 어느 AI에나 붙여 넣으세요.') }, el('span.ico', { html: icons.copy }), 'Copy for AI'),
              el('span', 'scene.wat.json + 허용 어휘 + 요청 자리. 리플레이 중에는 커서 봉까지만 담습니다.')),
            el('li', el('span', '모델이 돌려준 패치를 여기에 붙입니다. 차트는 문장을 믿지 않고 검증된 패치만 믿어요.'), patch, verdict, diff,
              el('div.btn-row', applyBtn,
                el('button.btn', { type: 'button', id: 'btnFillSamplePatch', onclick: () => {
                  patch.value = JSON.stringify({ format: 'WAT_PATCH_V1', ops: [
                    { op: 'replace', path: '/scene/preset', value: 'terminal' },
                    { op: 'replace', path: '/scene/style/maShortWidth', value: 2.4 },
                    { op: 'add', path: '/annotations/-', value: { type: 'callout', tier: 'ai', barIndex: 124, price: 78.2, label: 'AI 피벗 돌파 감지', sub: '거래량 급증 + 10주선 지지' } }
                  ] }, null, 2);
                  check();
                } }, '예시 채우기'))))),
        group('변경 기록', 'rev ' + s.stateRevision,
          hist.length
            ? el('ol.hist', hist.map((h, i) => el('li', el('span.src', String(s.undoStack.length - i)), el('b', { text: h.label }), el('i', ''), i === 0 ? el('button', { type: 'button', id: 'btnAiUndo', onclick: () => global.WATApp.undo() }, '되돌리기') : null)))
            : el('p.fine', '아직 고친 것이 없어요. 무엇을 바꾸든 여기에 한 줄씩 남고, ⌘Z로 한 걸음씩 돌아갑니다.'))
      ];
      if (patch.value.trim()) check();
      return out;
    },
    json() {
      const s = store();
      const text = JSON.stringify(s.scene, null, 2);
      const tint = text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/("(?:[^"\\]|\\.)*")(\s*:)?|\b(true|false|null)\b|(-?\d+\.?\d*)/g, (m, str, colon, kw, num) =>
          (str ? (colon ? '<span class="j-k">' + str + '</span>' + colon : '<span class="j-s">' + str + '</span>') : kw ? '<span class="j-b">' + kw + '</span>' : '<span class="j-n">' + num + '</span>'));
      const pre = el('pre.json', { html: tint, tabindex: '0', 'aria-label': 'scene.wat.json 내용' });
      const ta = el('textarea.code.json-edit', { spellcheck: 'false', hidden: '', 'aria-label': 'scene.wat.json 편집' });
      const verdict = el('div.verdict', { hidden: '' });
      const edit = el('button.btn', { type: 'button', onclick: () => {
        if (ta.hidden) {
          ta.value = text;
          ta.hidden = false; pre.hidden = true; verdict.hidden = false;
          verdict.textContent = '고친 뒤 다시 누르면 scene 전체를 바꿉니다. 한 번에 되돌릴 수 있어요.';
          edit.textContent = 'scene 에 적용';
          return;
        }
        try {
          s.setScene(JSON.parse(ta.value), 'scene.wat.json 직접 편집');
          global.WATSandbox.recomputeAll();
          global.WATApp.toast('✓ scene.wat.json 을 적용했어요.', { action: '되돌리기 ⌘Z', run: () => global.WATApp.undo() });
        } catch (e) { verdict.textContent = e.message; verdict.dataset.state = 'bad'; }
      } }, '직접 편집');
      return [
        el('div.json-bar', el('b', 'scene.wat.json'), el('i', (new Blob([text]).size / 1024).toFixed(1) + ' KB · 평문'),
          el('button.btn', { type: 'button', onclick: () => global.WATApp.copy(text, 'scene.wat.json 을 복사했어요.') }, '복사'),
          el('button.btn', { type: 'button', onclick: () => global.WATModules.files.download('scene.wat.json', text + '\n', 'application/json') }, '내려받기'), edit),
        verdict, pre, ta,
        el('p.fine', '헤더 아래 화면 전부가 이 문서입니다. 손으로 고쳐도, AI가 고쳐도, 버튼이 고쳐도 같은 문서가 바뀌고, 내 Drive의 WeAreAllTraders/ 폴더에 그대로 저장됩니다.')
      ];
    }
  };
  const TAB_NAMES = [['assemble', 'Assemble', '조립'], ['style', 'Style', '스타일'], ['indicators', 'Indicators', '지표'], ['ai', 'AI', 'AI'], ['json', 'JSON', 'JSON']];
  const LIVE = new Set(['style-live', 'replay-tick', 'replay-step', 'replay-scrub', 'replay-seek', 'speed', 'pad', 'trade']);

  function newDraft() {
    return {
      id: null, name: '내 커스텀 지표', status: '', state: '',
      code: ['function compute({ bars, helpers }) {', '  const ema12 = helpers.ema(bars, 12);', '  return {', '    lines: [{ name: "EMA12", values: ema12, color: "#6D28D9", width: 1.5, dash: [4, 3] }]', '  };', '}'].join('\n')
    };
  }

  const Customizer = {
    ai,
    AI_PRESETS,
    ui: { seg, chip, slider, commit, field },
    indDraft: newDraft(),
    patchDraft: '',
    lastValidated: null,
    el: null,
    _parts: null,

    init() {},

    build() {
      if (this.el) return this.el;
      const body = el('div.bench-body', { role: 'tabpanel' });
      const presets = el('div.bench-presets');
      const nav = el('nav.bench-tabs', { role: 'tablist', 'aria-label': '워크벤치' });
      const rev = el('i');
      const undo = el('button.icon-btn', { type: 'button', id: 'btnUndo', title: '되돌리기 ⌘Z', 'aria-label': '되돌리기', html: icons.undo, onclick: () => global.WATApp.undo() });
      const redo = el('button.icon-btn', { type: 'button', id: 'btnRedo', title: '다시 실행 ⇧⌘Z', 'aria-label': '다시 실행', html: icons.redo, onclick: () => global.WATApp.redo() });
      this.el = el('aside.bench', { id: 'bench', 'aria-label': 'Workbench' },
        el('header.bench-h',
          el('div.bench-title', el('b', 'WORKBENCH'), el('span', 'Edit everything below the header')),
          el('div.bench-file', el('span.file', 'WeAreAllTraders/', el('b', 'scene.wat.json')), rev, undo, redo)),
        el('div.bench-sec', el('h3', 'Presets', el('i', '1–4')), presets),
        nav, body,
        el('footer.bench-f', el('span', 'Every edit is one validated patch · ⌘Z Undo.'), el('button.link', { type: 'button', onclick: () => Customizer.applyPreset('zen') }, 'Reset to Zen')));
      this._parts = { body, presets, nav, rev, undo, redo };
      return this.el;
    },

    render(reason, force) {
      if (!this.el || !this._parts) return;
      const s = store();
      const { body, presets, nav, rev, undo, redo } = this._parts;
      rev.textContent = 'rev ' + s.stateRevision;
      undo.disabled = s.undoStack.length === 0;
      redo.disabled = s.redoStack.length === 0;
      if (!global.WATApp.ui.bench && global.WATApp.ui.layer !== 1) return;
      if (!force && LIVE.has(reason)) return;
      const active = document.activeElement;
      const typing = active && body.contains(active) && (active.tagName === 'TEXTAREA' || (active.tagName === 'INPUT' && ['text', 'range', 'color'].includes(active.type)));
      fill(presets, presetStrip());
      const tab = tabs[global.WATApp.ui.tab] ? global.WATApp.ui.tab : 'assemble';
      const isKo = global.WATI18n && global.WATI18n.isKo();
      fill(nav, TAB_NAMES.map(([id, en, ko]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === id), data: { tab: id }, onclick: () => global.WATApp.setTab(id) }, isKo ? ko : en)));
      if (typing && !force && body.dataset.tab === tab) return;
      const keep = body.scrollTop;
      const same = body.dataset.tab === tab;
      body.dataset.tab = tab;
      fill(body, ...tabs[tab]().flat().filter(Boolean));
      body.scrollTop = same ? keep : 0;
    },

    syncAll(reason) { this.render(reason); },

    toggleDrawer(forceOpen) {
      global.WATApp.setLayer(forceOpen != null ? (forceOpen ? 1 : 0) : (global.WATApp.ui.layer ? 0 : 1));
    },

    applyValidatedPatch(patchInput, label) {
      const res = validatePatchOnCopy(patchInput);
      if (!res.ok) throw new Error(res.errors.join('; '));
      const s = store();
      s.pushUndo(label || 'AI Patch 적용');
      s.scene = res.next.scene;
      s.indicators = res.next.indicators;
      s.applyThemeDom();
      s.emit('ai-patch');
      if (res.layer != null && global.WATApp) global.WATApp.setLayer(res.layer);
      if (global.WATSandbox) global.WATSandbox.recomputeAll();
      return res.diffLines;
    },

    /* four whole-layout transformations */
    applyPreset(name) {
      if (AI_PRESETS[name]) return this.applyAiPreset(name);
      const p = L.PRESETS[name];
      if (!p) return null;
      const run = () => this.applyValidatedPatch({ preset: name }, '프리셋 · ' + p.name);
      const reduced = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let lines = null;
      if (document.startViewTransition && !reduced && !document.hidden) {
        const vt = document.startViewTransition(() => { lines = run(); });
        [vt.ready, vt.finished, vt.updateCallbackDone].forEach((pr) => pr && pr.catch(() => {}));
      } else lines = run();
      return lines;
    },

    applyAiPreset(key) {
      const preset = AI_PRESETS[key];
      if (!preset) return null;
      const lines = this.applyValidatedPatch(preset, 'AI 프리셋 · ' + key);
      global.WATApp.toast('AI 프리셋을 적용했어요 (' + lines.length + '건).', { action: '되돌리기 ⌘Z', run: () => global.WATApp.undo() });
      return lines;
    },

    /* ⌘K command bar */
    openCmdk() {
      if (document.getElementById('cmdk')) return;
      const s = store();
      const input = el('input', { type: 'text', spellcheck: 'false', autocomplete: 'off', placeholder: '무엇을 마개조할까요?', 'aria-label': '마개조 명령' });
      const preview = el('div.cmdk-preview');
      const list = el('div.cmdk-list', { role: 'listbox' });
      const close = () => { back.remove(); document.removeEventListener('keydown', onKey, true); };
      const A = global.WATApp;
      const png = (ratio) => () => global.WATExporter.exportPng(ratio, s.scene.card.title).then((name) => A.toast('PNG 카드를 저장했어요: ' + name)).catch((e) => A.toast('PNG 추출 실패: ' + e.message));
      const items = [
        ...Object.keys(L.PRESETS).map((id) => ({ t: L.PRESETS[id].name, d: L.PRESETS[id].ko, k: L.PRESETS[id].key, tag: '변신', run: () => Customizer.applyPreset(id) })),
        ...s.THEME_ORDER.map((id) => ({ t: s.THEMES[id].ko + ' · ' + s.THEMES[id].en, d: id, tag: global.WATI18n && !global.WATI18n.isKo() ? 'Skin' : '스킨', run: () => A.setSkin(id) })),
        ...ai.examples.slice(1, 6).map((t) => ({ t, d: '문장 → scene 패치', tag: '문장', run: () => ai.run(t, 'cmdk') })),
        { t: 'Copy for AI', d: 'scene 과 허용 어휘를 클립보드로', tag: 'AI', run: () => A.copy(buildPromptForAI(), 'scene 과 허용 어휘를 복사했어요. 어느 AI에나 붙여 넣으세요.') },
        { t: '로컬 MCP 연결', d: 'wat-mcp 포트 · 1회 코드', tag: 'AI', run: () => A.openDialog('mcpDialog') },
        { t: '내 Drive 열기', d: 'WeAreAllTraders/ 3파일 · 로컬 폴더 · 백업', tag: '저장', run: () => document.getElementById('btnDriveOpen').click() },
        { t: '내 CSV / JSON / 차트 팩 불러오기', d: '이 브라우저(와 내 Drive)에만 저장', tag: '데이터', run: () => A.openUpload() },
        { t: '대화 패널 열기', d: '말로 고치고 말풍선 버튼으로 다듬기', tag: '대화', run: () => global.WATChat && global.WATChat.open(true, true) },
        { t: '현재 차트 CSV 내려받기', d: '공개 데이터 그대로', tag: '데이터', run: () => A.downloadCsv() },
        { t: '현재 차트 JSON 내려받기', d: '리플레이 중에는 커서 봉까지', tag: '데이터', run: () => A.downloadJson() },
        { t: '오늘의 블라인드 60초', d: '종목 · 날짜를 가리고 판단 봉인', tag: '연습', run: () => global.WATReplay.startBlind60(false) },
        { t: '60초 둘러보기', d: 'AI 마개조 → 모션 리플레이 → 원복', tag: '연습', run: () => global.WATReplay.startTour() },
        { t: 'PNG 카드 저장 · 16:9', d: '1920×1080', tag: '추출', run: png('16:9') },
        { t: 'PNG 카드 저장 · 9:16', d: '1080×1920', tag: '추출', run: png('9:16') },
        { t: 'PNG 카드 저장 · 1:1', d: '1200×1200', tag: '추출', run: png('1:1') },
        { t: '투명 운영 장부', d: '$0 · 로그인 0 · 추적 0', tag: '장부', run: () => A.openDialog('ledgerDialog') },
        { t: '되돌리기', d: '마지막 변경 하나', k: '⌘Z', tag: 'scene', run: () => A.undo() },
        { t: '스타일 기본값으로', d: '레이아웃과 주석은 그대로', tag: 'scene', run: () => s.resetStyle() }
      ];
      let sel = -1;
      let shown = items;
      const paint = () => {
        const q = input.value.trim().toLowerCase();
        shown = q ? items.filter((it) => (it.t + it.d + it.tag).toLowerCase().includes(q)) : items;
        fill(list, shown.map((it, i) => el('button.cmdk-item', { type: 'button', role: 'option', 'aria-selected': String(i === sel), onclick: () => { close(); it.run(); } },
          el('i', it.tag), el('b', { text: it.t }), el('span', { text: it.d }), it.k ? el('kbd', it.k) : null)));
        if (!q) { preview.textContent = '문장으로 적으면 로컬 규칙이 scene 패치로 옮깁니다. 모델을 부르지 않아요.'; preview.dataset.state = ''; return; }
        try {
          const out = ai.parse(input.value);
          if (out.count || out.actions.length) {
            preview.textContent = '↵  ' + [out.label].concat(out.actions.map((a) => a[0])).filter(Boolean).join(' · ') + (out.count ? '   —   ' + JSON.stringify(out.patch).slice(0, 90) : '');
            preview.dataset.state = 'ok';
          } else {
            preview.textContent = '아직 패치로 옮기지 못한 문장이에요. 아래에서 고르거나 Copy for AI로 모델에게 맡겨 보세요.';
            preview.dataset.state = 'bad';
          }
        } catch (e) { preview.textContent = e.message; preview.dataset.state = 'bad'; }
      };
      const onKey = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = clamp(sel + (e.key === 'ArrowDown' ? 1 : -1), -1, shown.length - 1); paint(); }
        else if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          const v = input.value.trim();
          if (sel >= 0 && shown[sel]) { close(); shown[sel].run(); }
          else if (v) { close(); ai.run(v, 'cmdk'); }
        }
      };
      input.addEventListener('input', () => { sel = -1; paint(); });
      const back = el('div.cmdk-back', { id: 'cmdk', onpointerdown: (e) => e.target === back && close() },
        el('div.cmdk', { role: 'dialog', 'aria-modal': 'true', 'aria-label': '마개조 커맨드 바' },
          el('div.cmdk-in', el('kbd', '⌘K'), input, el('span', '↵ 적용 · esc')), preview, list));
      document.addEventListener('keydown', onKey, true);
      document.body.append(back);
      paint();
      input.focus();
    },

    escapeHtml(str) {
      return String(str || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
  };

  Customizer.validatePatchOnCopy = validatePatchOnCopy;
  Customizer.buildPromptForAI = buildPromptForAI;
  global.WATCustomizer = Customizer;
})(window);
