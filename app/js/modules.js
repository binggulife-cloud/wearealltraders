/* ==========================================================================
   We Are All Traders — Dockable modules (everything under the header)
   Each module is { el, update(reason, node), destroy? } and owns no layout:
   the scene tree places it. Modules read the same store as the chart and
   respect the replay cut-off and blind mode: nothing after the cursor bar,
   no case identity while a blind session is running.
   ========================================================================== */
(function (global) {
  'use strict';
  const { el, fill, icons, clamp } = global.WATDom;
  const store = () => global.WATStore;
  const chartFmt = () => global.WATChart.fmt;
  const app = () => global.WATApp;
  const t = (en, ko) => (global.WATI18n ? global.WATI18n.t(en, ko) : en);
  const LIVE = new Set(['replay-tick', 'replay-step', 'replay-scrub', 'replay-seek', 'speed', 'style-live']);
  const panels = {};

  /* ───────────── chart (static DOM, moved by the layout tree) ───────────── */
  panels.chart = () => {
    const root = document.getElementById('modChart');
    const head = document.getElementById('plateHead');
    const foot = document.getElementById('plateFoot');
    let key = '';
    const update = () => {
      const s = store();
      const sc = s.scene;
      const ws = s.workspace;
      const ch = s.getActiveChart();
      const bars = s.getActiveBars();
      const frame = sc.ui && sc.ui.frame === 'plate' ? 'plate' : 'none';
      root.dataset.frame = frame;
      const cut = s.cutoff();
      const blind = s.isBlind();
      const k = [frame, ch.chartId, ws.tf, sc.scale, blind, cut.active ? cut.idx : -1, bars.length].join('|');
      if (k === key) return;
      key = k;
      if (frame !== 'plate') { fill(head); fill(foot); return; }
      const f = chartFmt();
      const st = s.getStory(ch, ws.tf);
      const weekly = ws.tf !== 'daily';
      const no = ch.sourceId === 'local' ? 'LOCAL' : String(ch.chartId).replace(/\D/g, '');
      const seen = (date) => !cut.active || (date && date <= cut.date);
      const stat = (name, value) => el('div.plate-stat', el('span', { text: name }), el('b', { text: value }));
      const stats = st.pivot && !blind ? el('div.plate-stats',
        stat('베이스', seen(st.pivot.knownAt) ? st.base.weeks + '주 · ' + f.pct(st.base.depth, 1) : '—'),
        stat('피벗', seen(st.pivot.knownAt) ? f.price(st.pivot.price) : '—'),
        stat('돌파 거래량', seen(st.pivot.knownAt) ? '평균의 ' + st.pivot.volRatio.toFixed(1) + '배' : '—'),
        stat('피벗 대비 고점', cut.active ? '리플레이 중' : f.pct(st.peak.gain, 0))) : null;
      fill(head,
        el('div.plate-title',
          el('div.plate-kicker', 'PLATE ' + (blind ? '???' : no) + '  ·  ' + (weekly ? 'WEEKLY' : 'DAILY') + '  ·  ' + (sc.scale === 'linear' ? 'LINEAR' : 'LOG SCALE')),
          el('h1', el('span', { text: blind ? '블라인드 도판' : ch.title }), blind ? null : el('i', { text: ch.titleEn || '' })),
          el('div.plate-deck', {
            text: blind ? '종목과 날짜를 가렸어요. 가격과 거래량의 구조만 읽어 보세요.'
              : (ch.sourceId === 'local'
                ? '내 브라우저에만 있는 차트. ' + bars.length + (weekly ? '주' : '일') + '.'
                : ch.chartId + ' — 수학 곡선과 시드 난수로 만든 합성 사례. ' + bars[0].date.slice(0, 4) + '–' + bars[cut.idx].date.slice(0, 4) + ', ' + bars.length + (weekly ? '주' : '일') + '.')
          })),
        stats);
      fill(foot,
        el('span', { text: blind ? 'wearealltraders.org/historicalcharts' : 'wearealltraders.org/historicalcharts · ' + (ch.sourceId === 'local' ? 'local chart' : ch.chartId) + ' · ' + (weekly ? 'weekly' : 'daily') }),
        el('span', { text: ch.sourceId === 'local' ? '내 브라우저의 차트 · 교육용, 투자 권유 아님' : 'release ' + (ch.releaseId || 'synthetic-v1') + ' · CC0-1.0 · 합성 데이터 · 교육용, 투자 권유 아님' }));
    };
    return { el: root, update, keep: true };
  };

  /* ───────────── drawing tool rail ───────────── */
  const TOOLS = [
    ['cursor', 'Cursor', 'Esc'], ['trend', 'Trendline', 'T'], ['callout', 'Callout', 'C'], ['arrow', 'Arrow', 'A'],
    ['zone', 'Box Zone', 'Z'], ['hline', 'Pivot Line', 'P'], ['measure', 'Measure', 'M']
  ];
  panels.TOOLS = TOOLS;
  panels.rail = () => {
    const btn = (id, label, key, on) => el('button.rail-btn', {
      type: 'button', data: { id, tip: label + (key ? '  ' + key : '') }, 'aria-label': label,
      'aria-keyshortcuts': key && key.length === 1 ? key : null, html: icons[id], onclick: on
    });
    const tools = TOOLS.map(([id, label, key]) => btn(id, label, key, () => global.WATChart.setTool(id)));
    const toggleLayer = (name, label) => {
      const s = store();
      s.pushUndo(label);
      s.scene.ui.layers[name] = !s.scene.ui.layers[name];
      s.emit('layers');
    };
    const ai = btn('ai', 'AI 주석 레이어 켜기/끄기', '', () => toggleLayer('ai', 'AI 레이어'));
    const eye = btn('eye', '내 드로잉 보이기/숨기기', '', () => toggleLayer('user', '내 드로잉 레이어'));
    const undo = btn('undo', '실행 취소', '⌘Z', () => app().undo());
    const trash = btn('trash', '이 차트의 내 드로잉 · AI 주석 지우기', '', () => {
      const s = store();
      const cid = s.workspace.chartId;
      const list = s.getMotionAnnotations(cid);
      const kept = list.filter((a) => a.tier === 'author');
      if (kept.length === list.length) return app().toast('지울 드로잉이 없어요.');
      s.pushUndo('내 드로잉 지우기');
      s.scene.motionAnnotations[cid] = kept;
      s.emit('motion-annotations');
      app().toast('드로잉 ' + (list.length - kept.length) + '개를 지웠어요.', { action: '되돌리기', run: () => app().undo() });
    });
    const root = el('div.rail', { role: 'toolbar', 'aria-label': '드로잉 도구' },
      el('div.rail-group', tools), el('div.rail-gap'), el('div.rail-group', ai, eye, undo, trash));
    const update = () => {
      const s = store();
      tools.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === global.WATChart.tool)));
      ai.setAttribute('aria-pressed', String(s.scene.ui.layers.ai !== false));
      eye.setAttribute('aria-pressed', String(s.scene.ui.layers.user !== false));
      undo.disabled = s.undoStack.length === 0;
    };
    return { el: root, update };
  };

  /* ───────────── status bar: the one-line creed ───────────── */
  panels.status = () => {
    const net = el('b', '0');
    const rev = el('b', '0');
    const bars = el('span.st-x');
    const src = el('span.st-src');
    const idb = el('b', { id: 'saveIndicator', title: 'IndexedDB 저장 상태. 첫 화면은 이걸 기다리지 않아요.' }, '…');
    const ledgerBtn = el('button.st-link', { type: 'button', title: t('Open transparent operating ledger', '투명 운영 장부 열기'), onclick: () => app().openDialog('ledgerDialog') }, el('span', t('Ledger ', '장부 ')), el('b', '$0'));
    const root = el('div.status',
      el('span.st-creed', el('i.st-dot'), 'SERVER LOGS: 0', el('s'), 'OWN YOUR DRIVE'),
      src,
      el('span.st-right',
        ledgerBtn,
        el('span', { title: t('External origin requests (0 before connect)', '이 페이지가 다른 오리진으로 보낸 요청 수 (Drive 연결 전에는 0)') }, 'EXT REQ ', net),
        el('span.st-x', 'IDB ', idb),
        el('span.st-x', 'REV ', rev), bars,
        el('span.st-love', { title: 'Human objective function' }, 'objective = ', el('b', 'love')),
        el('a.st-link', { href: '../llms.txt', title: 'Agent instructions' }, 'llms.txt')));
    const external = () => {
      if (location.protocol === 'file:') return 0;
      try {
        return performance.getEntriesByType('resource').filter((r) => {
          try { return new URL(r.name).origin !== location.origin; } catch (e) { return false; }
        }).length;
      } catch (e) { return 0; }
    };
    const update = () => {
      const s = store();
      const ch = s.getActiveChart();
      const all = s.getActiveBars();
      const weekly = s.workspace.tf !== 'daily';
      ledgerBtn.querySelector('span').textContent = t('Ledger ', '장부 ');
      src.textContent = s.isBlind()
        ? t('Blind review · Ticker & date hidden · Educational only, not advice', '블라인드 복기 중 · 종목과 날짜 비공개 · 교육용, 투자 권유 아님')
        : ch.sourceId === 'local'
          ? ch.title + t(' · Local browser only · Educational only, not advice', ' · 내 브라우저에만 있는 차트 · 교육용, 투자 권유 아님')
          : ch.chartId + ' · ' + (ch.releaseId || 'synthetic-v1') + t(' · CC0 synthetic data · Educational only, not advice', ' · CC0 합성 데이터 · 교육용, 투자 권유 아님');
      net.textContent = String(external());
      rev.textContent = String(s.stateRevision);
      bars.textContent = all.length + (weekly ? 'W' : 'D') + ' BARS';
      if (idb.textContent === '…' && s.hydrated) idb.textContent = 'OK';
    };
    /* the counter is live: a request made after an explicit Drive connect shows up at once */
    try {
      new PerformanceObserver(() => { net.textContent = String(external()); }).observe({ type: 'resource', buffered: false });
    } catch (e) { /* the count still refreshes on every scene change */ }
    return { el: root, update };
  };

  /* ───────────── watchlist ───────────── */
  function spark(rows) {
    const W = 64;
    const H = 22;
    if (rows.length < 2) return '';
    const step = Math.max(1, Math.floor(rows.length / 90));
    const pick = rows.filter((_, i) => i % step === 0 || i === rows.length - 1);
    const lo = Math.log(Math.min(...pick.map((b) => b.c)));
    const hi = Math.log(Math.max(...pick.map((b) => b.c)));
    const pts = pick.map((b, i) => (i / (pick.length - 1) * W).toFixed(1) + ',' + (H - 2 - ((Math.log(b.c) - lo) / ((hi - lo) || 1)) * (H - 4)).toFixed(1)).join(' ');
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" aria-hidden="true"><polyline points="' + pts + '" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';
  }
  panels.watch = () => {
    const list = el('div.watch-list');
    const sub = el('span');
    const addBtn = el('button.watch-add', { type: 'button', onclick: () => app().openUpload() }, t('＋ Import CSV / JSON / Pack', '＋ CSV / JSON / 팩 불러오기'));
    const kmBox = el('div.keymap');
    const root = el('div.panel.watch', el('header.panel-h', el('b', 'WATCH'), sub),
      el('div.panel-scroll', list, addBtn), kmBox);
    let key = '';
    const update = (reason) => {
      const s = store();
      const cut = s.cutoff();
      const blind = s.isBlind();
      const lang = global.WATI18n ? global.WATI18n.lang : 'en';
      const k = [lang, s.charts.map((c) => c.chartId).join(','), s.workspace.chartId, blind, cut.active ? cut.date : ''].join('|');
      if (k === key && LIVE.has(reason)) return;
      key = k;
      const f = chartFmt();
      const isKo = lang === 'ko';
      addBtn.textContent = t('＋ Import CSV / JSON / Pack', '＋ CSV / JSON / 팩 불러오기');
      sub.textContent = t('Public ' + s.demoCharts.length + ' · Local ' + (s.charts.length - s.demoCharts.length), '공개 사례 ' + s.demoCharts.length + ' · 내 차트 ' + (s.charts.length - s.demoCharts.length));
      fill(kmBox, el('h4', 'KEYMAP'),
        [['W / D', t('Weekly · Daily', '주봉 · 일봉')], ['R', t('Replay', '리플레이')], ['← →', t('Step Bar', '한 봉')], ['Space', t('Play / Pause', '재생')], ['B V X', t('Buy · 50% · Close', '매수 · 50% · 청산')], ['E', t('Lock / Unlock', '잠금 해제')], ['L', t('EN / KO', '한/영 전환')], ['⌘K', t('Ask Chart', '차트에 말 걸기')], ['⌘Z', t('Undo', '되돌리기')]]
          .map(([kTxt, vTxt]) => el('div', el('kbd', kTxt), el('span', vTxt))));
      fill(list, s.charts.map((c) => {
        const all = c.series.weekly || c.series.daily || [];
        /* during replay every row stops at the cursor date: no row may show the future */
        const end = cut.active ? s.barAt(all, cut.date) : -1;
        const rows = cut.active ? all.slice(0, (end < 0 ? all.length : end + (all[end] && all[end].date === cut.date ? 1 : 0)) || 1) : all;
        const a = rows[0];
        const b = rows[rows.length - 1];
        const current = c.chartId === s.workspace.chartId;
        const local = c.sourceId === 'local';
        return el('button.watch-row', {
          type: 'button', 'aria-current': current && !blind ? 'true' : null,
          onclick: () => app().selectChart(c.chartId)
        },
          el('span.w-id', el('b', { text: local ? app().badge(c) : c.chartId }), el('i', { text: isKo ? c.title : (c.titleEn || c.title) })),
          el('span.w-spark', { html: blind ? '' : spark(rows) }),
          el('span.w-num', el('b', blind ? '—' : f.price(b.c)), el('i', blind ? 'BLIND' : f.pct((b.c / a.c - 1) * 100, 0) + (b.rs != null ? ' · RS ' + b.rs.toFixed(0) : ''))));
      }));
    };
    return { el: root, update };
  };

  /* ───────────── quarterly results panel ───────────── */
  panels.earnings = () => {
    const body = el('tbody');
    const sub = el('span');
    const empty = el('p.panel-empty');
    const headers = [
      ['분기', '분기'],
      ['공개일', '공개일'],
      ['EPS', 'EPS ($)'],
      ['EPS%', 'EPS YoY'],
      ['매출', '매출 ($M)'],
      ['매출%', '매출 YoY']
    ];
    const root = el('div.panel.fund',
      el('header.panel-h', el('b', 'EARNINGS'), sub),
      el('div.panel-scroll', el('table.fund-table',
        el('thead', el('tr', headers.map(([h, title], i) => el('th', { scope: 'col', class: i === 1 ? 'col-date' : i > 1 ? 'num' : null, title }, h)))), body), empty));
    const bar = (v) => {
      const cell = el('td.num.bar-cell');
      if (v == null) { cell.append('—'); return cell; }
      const b = el('i.bar' + (v < 0 ? '.neg' : v >= 25 ? '.hot' : ''));
      b.style.width = Math.min(100, Math.abs(v) / 1.5) + '%';
      cell.append(b, el('b', chartFmt().pct(v, 0)));
      return cell;
    };
    let key = '';
    const update = () => {
      const s = store();
      const ch = s.getActiveChart();
      const cut = s.cutoff();
      const blind = s.isBlind();
      const k = [ch.chartId, blind, cut.active ? cut.date : ''].join('|');
      if (k === key) return;
      key = k;
      const funds = Array.isArray(ch.fundamentals) ? ch.fundamentals : [];
      const rows = blind ? [] : funds.filter((q) => !cut.active || q.date <= cut.date).slice().reverse();
      sub.textContent = blind ? '블라인드 중에는 가려 둡니다' : '합성 실적 · 공개일 기준' + (cut.active ? ' · 리플레이: 공개된 분기만' : '');
      fill(body, rows.map((q) => el('tr',
        el('th', { scope: 'row', title: q.date }, q.quarter),
        el('td.dim.col-date', { title: q.date }, String(q.date || '').replace(/^20/, '')),
        el('td.num', Number(q.eps).toFixed(2)),
        bar(q.epsYoY),
        el('td.num', String(q.salesM)),
        bar(q.salesYoY))));
      empty.textContent = rows.length ? '' : blind ? '종목을 가린 동안에는 실적도 보이지 않아요.' : funds.length ? '아직 공개된 분기가 없어요. 봉을 넘겨 보세요.' : '이 차트에는 분기 실적이 없어요. 합성 사례에만 합성 실적이 붙어 있습니다.';
      empty.hidden = rows.length > 0;
    };
    return { el: root, update };
  };

  /* ───────────── AI command console ───────────── */
  panels.console = () => {
    const log = el('div.console-log', { 'aria-live': 'polite' });
    const input = el('input.console-input', { type: 'text', spellcheck: 'false', autocomplete: 'off', placeholder: '예: 캔들로 바꾸고 거래량 크게', 'aria-label': '마개조 명령' });
    const root = el('div.panel.console', el('header.panel-h', el('b', 'CONSOLE'), el('span', '로컬 규칙 파서 · 모델 호출 0 · MCP는 헤더에서')), log,
      el('form.console-form', {
        onsubmit: (e) => {
          e.preventDefault();
          const v = input.value.trim();
          if (v) global.WATCustomizer.ai.run(v, 'console');
          input.value = '';
        }
      }, el('span.prompt', 'wat>'), input));
    let seen = -1;
    const update = () => {
      const ai = global.WATCustomizer.ai;
      if (seen === ai.log.length) return;
      seen = ai.log.length;
      const rows = [el('div.c-sys', '# 문장을 scene 패치(JSON)로 옮겨 적용합니다. 서버로 가는 것은 없어요.')];
      ai.log.slice(-12).forEach((e) => {
        rows.push(el('div.c-in', el('span.prompt', 'wat>'), e.text));
        if (e.ok) {
          rows.push(el('div.c-ok', '✓ ' + e.label));
          if (e.patch) rows.push(el('div.c-op', JSON.stringify(e.patch).slice(0, 180)));
        } else rows.push(el('div.c-err', '· ' + e.message));
      });
      if (!ai.log.length) rows.push(el('div.c-hint', '해 볼 말: ', ['캔들로', '거래량 크게', '종이 테마', '매매 패드 오른쪽에'].map((t) => el('button', { type: 'button', onclick: () => ai.run(t, 'console') }, t))));
      fill(log, rows);
      log.scrollTop = log.scrollHeight;
    };
    return { el: root, update };
  };

  /* ───────────── paper trade pad: position sized from account risk ───────────── */
  panels.pad = () => {
    const root = el('div.panel.pad');
    const update = () => {
      const s = store();
      const f = chartFmt();
      const ws = s.workspace;
      const pad = ws.pad || (ws.pad = { risk: 1, stop: 7, equity: 100000 });
      const ch = s.getActiveChart();
      const bars = s.getActiveBars();
      const cut = s.cutoff();
      const blind = s.isBlind();
      const k = bars[cut.idx];
      const sum = s.getPositionSummary(ws.chartId, k.c);
      const stopPx = k.c * (1 - pad.stop / 100);
      const riskAmt = (pad.equity * pad.risk) / 100;
      const qty = Math.max(0, Math.floor(riskAmt / Math.max(0.01, k.c - stopPx)));
      const setPad = (key, value) => {
        pad[key] = value;
        s.emit('pad');
      };
      const step = (key, delta, min, max, label) => el('div.pad-step',
        el('button', { type: 'button', 'aria-label': label + ' 줄이기', onclick: () => setPad(key, +clamp(pad[key] - delta, min, max).toFixed(2)) }, '−'),
        el('b', pad[key].toFixed(key === 'risk' ? 2 : 1) + '%'),
        el('button', { type: 'button', 'aria-label': label + ' 늘리기', onclick: () => setPad(key, +clamp(pad[key] + delta, min, max).toFixed(2)) }, '+'));
      const row = (name, v, cls) => el('div.pad-row', el('span', name), el('b' + (cls ? '.' + cls : ''), v));
      const money = (v) => (v >= 0 ? '+' : '−') + '$' + f.num(Math.abs(v));
      const fills = s.getTrades().slice(-4).reverse();
      fill(root,
        el('header.panel-h', el('b', 'PAD'), el('span', '가상 매매 · 실주문 없음')),
        el('div.pad-body',
          el('div.pad-quote',
            el('span', (blind ? 'BLIND' : (ch.sourceId === 'local' ? ch.title : ch.chartId)) + ' · ' + (blind ? 'BAR #' + cut.idx : k.date)),
            el('b', f.price(k.c)), el('i', cut.active ? '리플레이 커서 종가' : '마지막 봉 종가')),
          el('div.pad-grid',
            el('label', '계좌 위험'), step('risk', 0.25, 0.25, 3, '계좌 위험'),
            el('label', '손절 폭'), step('stop', 0.5, 2, 15, '손절 폭')),
          row('가상 계좌', '$' + f.num(pad.equity)), row('위험 금액', '$' + f.num(riskAmt)), row('손절가', f.price(stopPx)), row('수량', f.num(qty) + ' 주'),
          el('div.pad-actions',
            el('button.buy', {
              type: 'button', title: '가상 매수 (B)',
              onclick: () => (qty ? global.WATReplay.trade('buy', { qty, stop: stopPx }) : app().toast('수량이 0이에요. 손절 폭이나 위험 비율을 조정해 보세요.'))
            }, '▲ 가상 매수 ', el('kbd', 'B')),
            el('button.sell', { type: 'button', title: '50% 분할 매도 (V)', onclick: () => global.WATReplay.trade('sell50') }, '▼ 50% ', el('kbd', 'V')),
            el('button.flat', { type: 'button', title: '전량 청산 · 손절 (X)', onclick: () => global.WATReplay.trade('close') }, '■ 청산 ', el('kbd', 'X'))),
          el('div.pad-pos',
            row('보유', sum.qty ? f.num(sum.qty) + ' 주 @ ' + f.price(sum.avgPrice) : '없음'),
            row('평가 손익', sum.qty ? money(sum.unrealized) : '—', sum.qty ? (sum.unrealized >= 0 ? 'pos' : 'neg') : ''),
            row('실현 손익', sum.realized ? money(sum.realized) : '—', sum.realized ? (sum.realized >= 0 ? 'pos' : 'neg') : ''),
            row('누적 수익률', (sum.pnlPct > 0 ? '+' : '') + sum.pnlPct.toFixed(1) + '%', sum.pnlPct > 0.05 ? 'pos' : sum.pnlPct < -0.05 ? 'neg' : '')),
          el('div.pad-fills', el('h4', 'FILLS', fills.length ? el('button', { type: 'button', onclick: () => global.WATReplay.trade('reset') }, '비우기') : null),
            fills.length
              ? fills.map((t) => el('div', el('i.' + (t.side === 'buy' ? 'buy' : 'sell'), t.side === 'buy' ? '▲' : '▼'), el('span', blind ? 'BAR #' + t.bar : t.date), el('b', f.num(t.qty) + ' @ ' + f.price(t.price))))
              : el('p', '아직 체결이 없어요. R로 미래를 가리고 연습해 보세요.')),
          el('p.pad-note', '교육용 가상 체결. 현재 봉 종가에 체결한 것으로 적습니다. 위험 1% 규칙은 연습용 기본값이고, 투자 권유가 아니에요.')));
    };
    return { el: root, update };
  };

  /* ───────────── editorial note (plate) ───────────── */
  const HEADLINES = {
    'SYN-001': '컵을 다 채우고 나서야, 손잡이.',
    'SYN-002': '크게 흔들린 자리, 조용해진 몇 주.',
    'SYN-003': '상장 뒤 첫 쉼표, 그리고 문.'
  };
  panels.note = () => {
    const root = el('article.note');
    let key = '';
    const update = () => {
      const s = store();
      const f = chartFmt();
      const ch = s.getActiveChart();
      const ws = s.workspace;
      const cut = s.cutoff();
      const blind = s.isBlind();
      const k = [ch.chartId, ws.tf, blind, cut.active ? cut.date : '', s.scene.style.maShortPeriod, s.scene.style.maLongPeriod].join('|');
      if (k === key) return;
      key = k;
      const st = s.getStory(ch, ws.tf);
      const weekly = ws.tf !== 'daily';
      const seen = (date) => !cut.active || (date && date <= cut.date);
      const item = (num, title, text) => el('section.note-item', el('span.note-n', { text: num }), el('div', el('h3', { text: title }), el('p', { text })));
      const legend = (cls, label) => el('li', el('u.k-' + cls), label);
      const short = weekly ? s.scene.style.maShortPeriod : s.scene.style.maShortPeriod * 5;
      const long = weekly ? s.scene.style.maLongPeriod : s.scene.style.maLongPeriod * 5;
      const items = [];
      if (st.pivot && !blind) {
        if (seen(st.pivot.knownAt)) {
          items.push(item('1', '베이스', '고점 ' + f.price(st.base.top) + '에서 저점 ' + f.price(st.base.low) + '까지 ' + f.pct(st.base.depth, 1) + '. ' + st.base.weeks + '주 동안 새 고점이 없었고, 끝자락에서 변동폭이 줄었다.'));
          items.push(item('2', '피벗 돌파', st.pivot.date + ', 종가가 피벗 ' + f.price(st.pivot.price) + '을 처음 넘겼다. 거래량은 직전 평균의 ' + st.pivot.volRatio.toFixed(1) + '배' + (st.pivot.rs != null ? ', 상대강도선은 ' + st.pivot.rs.toFixed(0) + '.' : '.')));
        }
        if (st.climax && seen(st.climax.knownAt)) {
          items.push(item('3', '클라이맥스', st.climax.date + '의 고저 폭은 ' + st.climax.range.toFixed(1) + '%.' + (cut.active ? ' 이 폭이 끝인지는 그 주에는 알 수 없다.' : ' 피벗에서 고점까지 ' + f.pct(st.peak.gain, 0) + '. 이 폭이 끝인지는 그 주에는 알 수 없었다.')));
        }
        if (!items.length) items.push(el('p.note-wait', '리플레이 커서가 아직 베이스 안에 있다. 천장을 넘기는 봉이 나오면 여기에 한 줄씩 적힌다.'));
      }
      fill(root,
        el('div.note-kicker', 'CASE STUDY  ·  ' + (blind ? 'BLIND' : ch.sourceId === 'local' ? 'MY CHART' : '사례 ' + String(ch.chartId).replace(/\D/g, ''))),
        el('h2', { text: blind ? '이름을 가리고 읽는 연습.' : (HEADLINES[ch.chartId] || ch.title) }),
        el('p.note-lede', {
          text: blind ? '종목명과 날짜를 가렸다. 남은 것은 가격과 거래량뿐이다. 쉬어 간 자리를 찾고, 그 천장을 넘기는 봉이 나오는지, 그 봉에 거래량이 붙는지 본다.'
            : ch.sourceId === 'local' ? '이 도판은 당신이 올린 차트다. 파일은 이 브라우저 밖으로 나가지 않는다. 읽는 순서는 같다. 쉬어 간 자리를 찾고, 그 천장을 넘긴 봉을 찾고, 그 봉의 거래량을 본다.'
            : '이 도판은 실제 종목이 아니다. 수학 곡선과 시드 난수로 그린 합성 사례다. 그래도 읽는 순서는 같다. 쉬어 간 자리를 찾고, 그 천장을 넘긴 봉을 찾고, 그 봉의 거래량을 본다.'
        }),
        items,
        el('div.note-key', el('h4', '읽는 법'),
          el('ul', legend('fast', 'MA' + short + ' · ' + (weekly ? short + '주선' : short + '일선')), legend('slow', 'MA' + long + ' · ' + (weekly ? long + '주선' : long + '일선')),
            legend('bench', 'S&P500 · 첫 봉에 맞춰 재기준'), legend('rs', 'RS · 종목 ÷ 지수'), legend('pivot', '피벗 · 베이스의 천장'))),
        el('blockquote.note-quote', '“태양에도 특허를 낼 건가요?”', el('cite', 'Jonas Salk, 1955')),
        el('p.note-foot', ch.sourceId === 'local' ? '판단은 읽는 사람의 몫이고, 여기는 연습장이다.' : '이 도판은 CC0다. 복사하고, 고치고, 가져가도 된다. 판단은 읽는 사람의 몫이고, 여기는 연습장이다.'));
    };
    return { el: root, update };
  };

  /* ───────────── motion timeline: the replay cursor is the clock ───────────── */
  panels.timeline = () => {
    const playBtn = el('button.tl-btn.play', { type: 'button', 'aria-label': '재생 / 정지 (Space)', onclick: () => global.WATReplay.togglePlay() }, '▶');
    const code = el('b.tl-code');
    const rows = el('div.tl-rows');
    const head = el('div.tl-head', { 'aria-hidden': 'true' }, el('i'));
    const hint = el('span', '클립을 끌어 타이밍을 옮기세요 · Space 재생');
    const seek = (idx) => {
      const s = store();
      const n = s.getActiveBars().length;
      global.WATReplay.stopPlay();
      s.workspace.replayActive = true;
      s.workspace.replayBar = clamp(Math.round(idx), Math.min(10, n - 1), n - 1);
      global.WATChart.ensureBarVisible(s.workspace.replayBar);
      s.emit('replay-scrub');
    };
    const addCaption = () => {
      const s = store();
      const n = s.getActiveBars().length;
      const at = s.cutoff().active ? s.cutoff().idx : Math.max(0, n - 30);
      s.pushUndo('자막 추가');
      s.getMotionAnnotations().push({
        id: 'cap-' + Date.now(), type: 'caption', tier: 'user', _rawBar: true, tf: s.workspace.tf,
        startBar: at, endBar: Math.min(n - 1, at + 14), peakBar: at, barIndex: at, label: '여기에 자막 한 줄.', sub: ''
      });
      s.emit('motion-annotations');
    };
    const root = el('div.panel.tl',
      el('header.panel-h.tl-bar',
        el('b', 'TIMELINE'),
        el('button.tl-btn', { type: 'button', 'aria-label': '처음으로', title: '처음으로', onclick: () => seek(0) }, '⏮'),
        playBtn,
        el('button.tl-btn', { type: 'button', 'aria-label': '끝으로 · 전부 펼치기', title: '끝으로 · 전부 펼치기', onclick: () => { global.WATReplay.stopPlay(); global.WATReplay.toggleReplay(false); } }, '⏭'),
        code,
        el('button.tl-btn.wide', { type: 'button', title: '재생 위치에 자막 추가', onclick: addCaption }, '＋ 자막'),
        hint),
      el('div.tl-body', rows, head));
    let total = 1;
    let dragging = false;
    let key = '';
    const tick = () => {
      const s = store();
      const cut = s.cutoff();
      const bars = s.getActiveBars();
      root.style.setProperty('--t', String(total > 1 ? cut.idx / (total - 1) : 1));
      code.textContent = (s.isBlind() ? 'BAR #' + cut.idx : bars[cut.idx].date) + '  ·  봉 ' + (cut.idx + 1) + ' / ' + total;
      playBtn.textContent = global.WATReplay.isPlaying ? '❚❚' : '▶';
    };
    const lane = () => rows.querySelector('.tl-lane');
    const toBars = (ann) => {
      /* re-anchor to the active timeframe before editing, so indices stay honest */
      const s = store();
      for (const k of ['startBar', 'endBar', 'peakBar', 'barIndex', 'tailBar']) if (ann[k] != null) ann[k] = s.annBar(ann, ann[k]);
      ann._rawBar = true;
      ann.tf = s.workspace.tf;
    };
    rows.addEventListener('pointerdown', (e) => {
      const s = store();
      const del = e.target.closest('.tl-del');
      if (del) {
        const cid = s.workspace.chartId;
        s.pushUndo('타임라인 · 클립 삭제');
        s.scene.motionAnnotations[cid] = s.getMotionAnnotations(cid).filter((a) => a.id !== del.dataset.id);
        s.emit('motion-annotations');
        return;
      }
      const clip = e.target.closest('.tl-clip[data-id]');
      const ln = lane();
      if (!ln) return;
      const r = ln.getBoundingClientRect();
      if (clip) {
        const ann = s.getMotionAnnotations().find((a) => a.id === clip.dataset.id);
        if (!ann) return;
        const resize = e.target.classList.contains('tl-grip');
        const x0 = e.clientX;
        const s0 = s.annBar(ann, ann.startBar != null ? ann.startBar : ann.barIndex || 0);
        const e0 = s.annBar(ann, ann.endBar != null ? ann.endBar : s0 + 12);
        let ns = s0;
        let ne = e0;
        dragging = true;
        clip.setPointerCapture(e.pointerId);
        clip.classList.add('drag');
        const move = (ev) => {
          const d = Math.round(((ev.clientX - x0) / r.width) * (total - 1));
          if (resize) ne = clamp(e0 + d, s0 + 1, total - 1);
          else { ns = clamp(s0 + d, 0, total - 1 - (e0 - s0)); ne = ns + (e0 - s0); }
          clip.style.left = (ns / (total - 1)) * 100 + '%';
          clip.style.width = ((ne - ns + 1) / (total - 1)) * 100 + '%';
        };
        const up = () => {
          clip.removeEventListener('pointermove', move);
          clip.classList.remove('drag');
          dragging = false;
          if (ns === s0 && ne === e0) return;
          s.pushUndo('타임라인 · ' + (ann.label || ann.type));
          toBars(ann);
          const shift = ns - s0;
          ann.startBar = ns;
          ann.endBar = ne;
          if (shift) for (const k of ['peakBar', 'barIndex', 'tailBar']) if (ann[k] != null) ann[k] = clamp(ann[k] + shift, 0, total - 1);
          s.emit('motion-annotations');
        };
        clip.addEventListener('pointermove', move);
        clip.addEventListener('pointerup', up, { once: true });
        clip.addEventListener('pointercancel', up, { once: true });
        return;
      }
      if (!e.target.closest('.tl-lane')) return;
      const scrub = (ev) => seek(((ev.clientX - r.left) / r.width) * (total - 1));
      scrub(e);
      const move = (ev) => scrub(ev);
      global.addEventListener('pointermove', move);
      global.addEventListener('pointerup', () => global.removeEventListener('pointermove', move), { once: true });
    });
    const update = (reason) => {
      if (dragging) return;
      const s = store();
      const bars = s.getActiveBars();
      const blind = s.isBlind();
      total = bars.length;
      const anns = s.getMotionAnnotations();
      const k = [s.workspace.chartId, s.workspace.tf, total, blind, JSON.stringify(anns.map((a) => [a.id, a.startBar, a.endBar, a.label, a.tier, a.type, a.tf]))].join('|');
      if (k !== key) {
        key = k;
        const pct = (v) => (clamp(v, 0, total - 1) / Math.max(1, total - 1)) * 100 + '%';
        const ticks = [];
        for (let i = 1; i < total; i++) {
          if (blind) { if (i % 20 === 0) ticks.push([i, 'B' + i]); continue; }
          if (bars[i].date.slice(0, 4) !== bars[i - 1].date.slice(0, 4)) ticks.push([i, bars[i].date.slice(0, 4)]);
        }
        const ruler = el('div.tl-row.tl-ruler', el('div.tl-label', blind ? 'bar' : 'session'), el('div.tl-lane', ticks.map(([i, t]) => {
          const mark = el('i', t);
          mark.style.left = pct(i);
          return mark;
        })));
        const clipFor = (ann, label, kind, text) => {
          const s0 = s.annBar(ann, ann.startBar != null ? ann.startBar : ann.barIndex || 0);
          const e0 = s.annBar(ann, ann.endBar != null ? ann.endBar : s0 + 12);
          const clip = el('div.tl-clip.k-' + kind, { data: { id: ann.id }, title: label + ' · 봉 ' + s0 + ' → ' + e0 }, el('span', { text }), el('i.tl-grip'));
          clip.style.left = pct(s0);
          clip.style.width = ((e0 - s0 + 1) / Math.max(1, total - 1)) * 100 + '%';
          return el('div.tl-row', el('div.tl-label', el('span', { text: label }), el('button.tl-del', { type: 'button', data: { id: ann.id }, title: '클립 삭제', 'aria-label': label + ' 삭제' }, '×')), el('div.tl-lane', clip));
        };
        const reveal = el('div.tl-clip.k-reveal', el('span', '봉을 왼쪽부터 공개 · 리플레이 커서'));
        reveal.style.left = '0%';
        reveal.style.width = '100%';
        const names = { zone: 'ZONE', callout: 'CALLOUT', arrow: 'ARROW', trend: 'TREND', hline: 'PIVOT', caption: 'CAPTION' };
        const tierName = { author: '저자', user: '나', ai: '[AI]' };
        let capNo = 0;
        fill(rows, ruler,
          el('div.tl-row', el('div.tl-label', 'BARS · 봉 공개'), el('div.tl-lane', reveal)),
          anns.filter((a) => !blind || a.tier === 'user').map((a) => {
            if (a.type === 'caption') return clipFor(a, 'CAPTION ' + String(++capNo).padStart(2, '0'), 'caption', a.label || '');
            const tier = a.tier === 'ai' ? 'ai' : a.tier === 'user' ? 'user' : 'author';
            return clipFor(a, (names[a.type] || 'NOTE') + ' · ' + tierName[tier], tier, a.label || '그려 넣기');
          }));
      }
      hint.textContent = s.cutoff().active ? '리플레이 커서가 시계입니다 · 클립을 끌어 타이밍을 옮기세요' : '레인을 누르면 그 봉에서 리플레이 · 클립을 끌어 타이밍을 옮기세요';
      tick();
      if (reason === 'play-state') tick();
    };
    return { el: root, update };
  };

  /* ───────────── card & video export (real PNG, real WebM) ───────────── */
  panels.card = () => {
    const root = el('div.panel.cardp');
    const canvas = el('canvas.card-canvas', { 'aria-label': '카드 미리보기' });
    const frame = el('div.card-frame', canvas);
    const stage = el('div.card-stage', frame);
    const controls = el('div.cardp-body');
    const progressFill = el('div.progress-fill', { id: 'videoProgressFill' });
    const progressText = el('div.verdict', { id: 'videoProgressText' }, '브라우저 안에서 캔버스를 녹화합니다. 서버로 가는 것은 없어요.');
    const progress = el('div.progress', progressFill);
    fill(root, el('header.panel-h', el('b', 'CARD'), el('span', '쇼츠 · 영상 · PNG 카드 추출')), el('div.panel-scroll', stage, controls));
    let duration = 8;
    let raf = 0;
    let ctrlKey = '';
    const paint = () => {
      raf = 0;
      const s = store();
      const ratio = (s.scene.card && s.scene.card.ratio) || '9:16';
      const spec = global.WATExporter.CARD_SIZES[ratio] || global.WATExporter.CARD_SIZES['9:16'];
      const availW = Math.max(120, stage.clientWidth - 28);
      const availH = Math.max(140, Math.min(310, global.innerHeight * 0.34));
      const w = Math.min(availW, (availH * spec.w) / spec.h);
      const h = (w * spec.h) / spec.w;
      frame.style.width = Math.round(w) + 'px';
      frame.style.height = Math.round(h) + 'px';
      frame.dataset.ratio = ratio;
      const pw = Math.round(spec.w / 2);
      const ph = Math.round(spec.h / 2);
      if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
      const cut = s.cutoff();
      global.WATExporter.renderFrame(canvas.getContext('2d'), pw, ph, {
        headline: s.scene.card.title,
        progress: cut.active ? cut.idx / Math.max(1, cut.total - 1) : null
      });
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(paint); };
    const setCard = (key, value, label) => {
      const s = store();
      s.pushUndo(label);
      s.scene.card[key] = value;
      s.emit('card');
    };
    const buildControls = () => {
      const s = store();
      const card = s.scene.card;
      const ch = s.getActiveChart();
      const caps = s.getMotionAnnotations().filter((a) => a.type === 'caption');
      const seg = (cur, opts, label, on) => el('div.seg', { role: 'group', 'aria-label': label }, opts.map(([v, t]) => el('button', { type: 'button', 'aria-pressed': String(cur === v), onclick: () => on(v) }, t)));
      const size = global.WATExporter.CARD_SIZES[card.ratio] || global.WATExporter.CARD_SIZES['9:16'];
      const vsize = global.WATExporter.VIDEO_SIZES[card.ratio] || global.WATExporter.VIDEO_SIZES['9:16'];
      const title = el('input', { type: 'text', maxlength: '28', value: card.title || '', placeholder: ch.title, 'aria-label': '카드 제목', onchange: (e) => setCard('title', e.target.value.trim().slice(0, 28), '카드 제목') });
      const recordBtn = el('button.btn.solid.wide', {
        type: 'button', id: 'btnExportWebm',
        onclick: async () => {
          recordBtn.disabled = true;
          try {
            const name = await global.WATExporter.exportWebm(card.ratio, duration, card.title, (pct, cur, end) => {
              progressFill.style.width = pct + '%';
              progressText.textContent = '녹화 중 · ' + pct + '% · 봉 ' + cur + ' / ' + end;
            });
            const info = global.WATExporter.lastExport;
            progressFill.style.width = '100%';
            progressText.dataset.state = 'ok';
            progressText.textContent = '✓ ' + name + ' · ' + (info ? (info.bytes / 1024).toFixed(0) + ' KB' : '') + ' · 이 브라우저에서 바로 저장했어요.';
            app().toast('WebM 리플레이 영상을 저장했어요: ' + name);
          } catch (err) {
            progressText.dataset.state = 'bad';
            progressText.textContent = '녹화 실패 · ' + err.message;
          }
          recordBtn.disabled = false;
        }
      }, '● WebM 녹화 · 저장 (' + vsize.w + '×' + vsize.h + ')');
      fill(controls,
        el('label.fld', el('span', '프레임 비율'), seg(card.ratio, [['9:16', '9:16'], ['16:9', '16:9'], ['1:1', '1:1']], '프레임 비율', (v) => setCard('ratio', v, '프레임 비율 ' + v))),
        el('label.fld', el('span', '제목'), title),
        el('div.fld', el('span', '자막 트랙 · 봉에 묶임'),
          caps.length ? caps.map((c) => el('div.cap-row', el('i', '#' + s.annBar(c, c.startBar)),
            el('input', {
              type: 'text', maxlength: '40', value: c.label || '', 'aria-label': '자막',
              onchange: (e) => { s.pushUndo('자막 수정'); c.label = e.target.value.trim().slice(0, 40); s.emit('motion-annotations'); }
            }))) : el('p.fine', '자막이 없어요. 타임라인의 ＋ 자막으로 재생 위치에 한 줄을 얹어 보세요.'),
          el('label.chk', el('input', { type: 'checkbox', checked: card.captions !== false ? '' : null, onchange: (e) => setCard('captions', e.target.checked, '자막 ' + (e.target.checked ? '켜기' : '끄기')) }), '자막을 카드에 넣기')),
        el('button.btn.wide', {
          type: 'button', id: 'btnExportPng',
          onclick: async () => {
            try {
              const name = await global.WATExporter.exportPng(card.ratio, card.title);
              app().toast('PNG 카드를 저장했어요: ' + name);
            } catch (err) { app().toast('PNG 추출 실패: ' + err.message); }
          }
        }, 'PNG 카드 저장 (' + size.w + '×' + size.h + ')'),
        el('div.fld', el('span', '영상 길이'), seg(duration, [[5, '5초'], [8, '8초'], [12, '12초']], '영상 길이', (v) => { duration = v; ctrlKey = ''; update(); })),
        recordBtn, progress, progressText,
        el('p.fine', '카드와 영상은 같은 렌더러로 그립니다. 리플레이 중이면 커서 봉까지만 담겨요. 서버 인코딩 없이 이 브라우저의 MediaRecorder가 WebM을 만듭니다.'));
    };
    function update(reason) {
      const s = store();
      const caps = s.getMotionAnnotations().filter((a) => a.type === 'caption');
      const k = [s.workspace.chartId, JSON.stringify(s.scene.card), duration, JSON.stringify(caps.map((c) => [c.id, c.label, c.startBar]))].join('|');
      const typing = controls.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.type === 'text';
      if (k !== ctrlKey && !typing && !global.WATExporter.isRecording) { ctrlKey = k; buildControls(); }
      if (reason !== 'pad') schedule();
    }
    const ro = global.ResizeObserver ? new ResizeObserver(schedule) : null;
    if (ro) ro.observe(stage);
    return { el: root, update, destroy: () => { cancelAnimationFrame(raf); raf = 0; if (ro) ro.disconnect(); } };
  };

  panels.create = (type, node) => (panels[type] ? panels[type](node) : { el: el('div.panel', '모르는 모듈: ' + type) });
  global.WATPanels = panels;
})(window);
