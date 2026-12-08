/* ==========================================================================
   We Are All Traders — Hybrid chat (bottom command bar + right chat panel)
   A sentence goes through the local rule parser in customizer.js and lands
   as one validated scene patch. The answer is a bubble that grows the few
   buttons and sliders that fit what was just said, so the next adjustment
   is a click, not another sentence. Nothing here calls a model or a server:
   a request the local rules cannot read is handed to the user's own AI by
   copy and paste, or to their local wat-mcp.
   ========================================================================== */
(function (global) {
  'use strict';
  const { el, fill } = global.WATDom;
  const L = global.WATLayout;
  const $ = (id) => document.getElementById(id);
  const store = () => global.WATStore;
  const app = () => global.WATApp;
  const cz = () => global.WATCustomizer;
  const t = (en, ko) => (global.WATI18n ? global.WATI18n.t(en, ko) : en);
  const LIVE = new Set(['style-live', 'replay-tick', 'replay-step', 'replay-scrub', 'replay-seek', 'speed', 'pad', 'trade']);
  const MAX_MESSAGES = 40;

  const svg = (d) => '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" aria-hidden="true"><path d="' + d + '"/></svg>';
  const ICO = {
    copy: svg('M7.5 7.5h8v8h-8zM4.5 12.5v-8h8'),
    paste: svg('M10 3.5v8M6.8 8.6L10 11.8l3.2-3.2M4 13v3.5h12V13'),
    plug: svg('M7.5 3v4M12.5 3v4M5.5 7h9v2.5a4.5 4.5 0 0 1-9 0zM10 14v3.5'),
    cloud: svg('M6 15.5h8.2a3.3 3.3 0 0 0 .6-6.5A4.6 4.6 0 0 0 6 8.2a3.7 3.7 0 0 0 0 7.3z'),
    undo: svg('M7.5 4L4 7.5 7.5 11M4.5 7.5H12a4 4 0 0 1 0 8H8.5'),
    image: svg('M3.5 4.5h13v11h-13zM3.5 13l3.5-3.5 3 3 2.5-2 4 3.5'),
    rec: svg('M10 6.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z'),
    bench: svg('M3.5 4.5h13v11h-13zM12 4.5v11')
  };

  /* ---- tiny builders ---- */
  const row = (...kids) => el('div.ctl-row', kids);
  const tag = (text) => el('span.ctl-tag', text);
  const mini = (label, on, opt) => {
    const o = opt || {};
    return el('button.mini' + (o.cls ? '.' + o.cls : ''), {
      type: 'button', title: o.title || null, disabled: o.disabled ? '' : null,
      'aria-pressed': o.pressed == null ? null : String(Boolean(o.pressed)), onclick: on
    }, o.icon ? el('span.ico', { html: o.icon }) : null, label);
  };
  const say = (text) => () => Chat.send(text, 'chip');
  const commit = (label, mutate, reason) => cz().ui.commit(label, mutate, reason);
  const slider = (...args) => cz().ui.slider(...args);

  /* ---- inline controls, one small set per kind of command ---- */
  const barsList = () => [['ohlc', t('HLC Bar', 'HLC 바')], ['candle', t('Candles', '캔들')], ['hollow', t('Hollow', '중공 캔들')], ['line', t('Line', '라인')]];
  const controls = {
    bar() {
      const sc = store().scene;
      return [
        row(barsList().map(([v, lbl]) => mini(lbl, () => commit(t('Bar · ', '봉 · ') + lbl, (x) => { x.barStyle = v; }), { pressed: sc.barStyle === v }))),
        row(mini(t('Swap Up/Down', '상승/하락 색 전환'), () => commit(t('Swap bar colors', '상승 · 하락 색 전환'), (x) => { const up = x.style.barUp; x.style.barUp = x.style.barDown; x.style.barDown = up; })),
          themeToggle())
      ];
    },
    theme() {
      const s = store();
      return [
        row(tag(t('Theme', '테마')), [['pirate-night', t('Ink Black', '잉크 블랙')], ['paper-classic', t("O'Neil Paper", '오닐 종이')]].map(([v, lbl]) => mini(lbl, () => s.setTheme(v, true), { pressed: s.scene.theme === v }))),
        row(tag(t('Bars', '봉')), barsList().map(([v, lbl]) => mini(lbl, () => commit(t('Bar · ', '봉 · ') + lbl, (x) => { x.barStyle = v; }), { pressed: s.scene.barStyle === v })))
      ];
    },
    scale() {
      const sc = store().scene;
      return [row(tag(t('Scale', '가격축')), [['log', t('Log', '로그')], ['linear', t('Linear', '선형')]].map(([v, lbl]) => mini(lbl, () => commit(t('Scale · ', '스케일 · ') + lbl, (x) => { x.scale = v; }, 'scale'), { pressed: sc.scale === v })))];
    },
    volume() {
      const sc = store().scene;
      return [
        slider(t('Volume Height', '거래량 높이'), 8, 34, 1, sc.panels.volumeRatio, (v) => v + '%', (x, v) => { x.panels.volumeRatio = v; }),
        row(overlay('volMa', t('Vol MA', '거래량 평균선')), indicator('vol-surge-pocket', t('Vol Surge', '거래량 급증 마커')))
      ];
    },
    rs() {
      const sc = store().scene;
      return [
        row(overlay('rs', t('RS Pane', 'RS 선 · 패널')), overlay('sp500', t('S&P 500', 'S&P500 비교선'))),
        slider(t('RS Height', 'RS 높이'), 0, 30, 1, sc.panels.rsRatio == null ? 12 : sc.panels.rsRatio, (v) => (v ? v + '%' : t('Off', '끔')), (x, v) => { x.panels.rsRatio = v; })
      ];
    },
    fund() {
      const sc = store().scene;
      const out = [row(tag(t('Earnings', '분기 실적')), [['off', t('Off', '끔')], ['strip', t('Strip', '띠')], ['panel', t('Panel', '패널')]].map(([v, lbl]) => mini(lbl, () => commit(t('Earnings · ', '분기 실적 · ') + lbl, (x) => { x.ui.fund = v; if (v === 'panel' && x.panels.fundamentalsRatio === 0) x.panels.fundamentalsRatio = 11; }), { pressed: sc.ui.fund === v })),
        indicator('eps-accel-badge', t('EPS Accel', 'EPS 가속 배지')))];
      if (sc.ui.fund === 'panel') out.push(slider(t('Earnings Height', '실적 패널'), 4, 28, 1, sc.panels.fundamentalsRatio == null ? 11 : sc.panels.fundamentalsRatio, (v) => v + '%', (x, v) => { x.panels.fundamentalsRatio = v; }));
      return out;
    },
    ma() {
      const s = store();
      const sc = s.scene;
      const weekly = s.workspace.tf !== 'daily';
      const show = (v) => (weekly ? v + t('W', '주') : v * 5 + t('D', '일'));
      return [
        row(overlay('maShort', t('Fast MA', '단기 이평')), overlay('maLong', t('Slow MA', '장기 이평'))),
        slider(t('Fast Period', '단기 기간'), 1, 60, 1, sc.style.maShortPeriod, show, (x, v) => { x.style.maShortPeriod = v; }),
        slider(t('Slow Period', '장기 기간'), 10, 200, 1, sc.style.maLongPeriod, show, (x, v) => { x.style.maLongPeriod = v; })
      ];
    },
    ind() {
      return [row(indicator('ma10-overheat', t('Overheat Zone', '과열 구간')), indicator('vol-surge-pocket', t('Vol Surge', '거래량 급증')), indicator('eps-accel-badge', t('EPS Accel', 'EPS 가속 배지'))),
        row(mini(t('Open Indicator Code', '지표 코드 열기'), () => openBench('indicators'), { icon: ICO.bench }))];
    },
    overlay() {
      const sc = store().scene;
      const layer = (key, label) => mini(label, () => commit(label, (x) => { x.ui.layers[key] = x.ui.layers[key] === false; }, 'layers'), { pressed: sc.ui.layers[key] !== false });
      return [row(overlay('pivot', t('Pivot', '피벗선')), overlay('motionAnnotations', t('Notes', '모션 주석')), overlay('grid', t('Grid', '격자')),
        layer('author', t('Author', '저자 주석')), layer('user', t('My Drawings', '내 드로잉')), layer('ai', t('[AI] Notes', '[AI] 주석')))];
    },
    ui() {
      return [row(mini(t('Open Style Workbench', '스타일 탭에서 더 고치기'), () => openBench('style'), { icon: ICO.bench }))];
    },
    preset() {
      const cur = store().scene.preset;
      const names = { zen: t('Zen', '젠'), plate: t('Plate', '오닐 도판'), terminal: t('Terminal', '터미널'), studio: t('Studio', '스튜디오') };
      return [row(Object.keys(L.PRESETS).map((id) => mini(names[id] || L.PRESETS[id].name, () => cz().applyPreset(id), { pressed: cur === id, title: L.PRESETS[id].note }))), benchRow()];
    },
    module() {
      const lay = store().scene.layout;
      const mods = [['pad', t('Trade Pad', '매매 패드')], ['watch', t('Watchlist', '워치리스트')], ['earnings', t('Earnings', '실적표')], ['console', t('AI Console', 'AI 콘솔')], ['note', t('Plate Note', '도판 해설')]];
      return [row(mods.map(([type, name]) => {
        const on = L.has(lay, type);
        return mini(name, () => {
          try { L.commit(name + (on ? t(' undock', ' 떼기') : t(' dock', ' 붙이기')), on ? L.undock(store().scene.layout, type) : L.dock(store().scene.layout, type, L.MODULES[type].edges[0])); } catch (e) { app().toast(e.message); }
        }, { pressed: on });
      }))];
    },
    replay() {
      const s = store();
      const R = global.WATReplay;
      const on = Boolean(s.workspace.replayActive) && !s.blind60Active();
      const after = (fn) => () => { fn(); Chat.refresh(); };
      return [row(
        mini(on ? t('Stop Replay', '리플레이 끄기') : t('Start Replay', '리플레이 켜기'), after(() => R.toggleReplay(!on)), { pressed: on }),
        on ? mini(t('◀ Prev', '◀ 이전 봉'), after(() => R.stepBar(-1))) : null,
        on ? mini(R.isPlaying ? t('❚❚ Pause', '❚❚ 멈춤') : t('▶ Play', '▶ 재생'), after(() => R.togglePlay())) : null,
        on ? mini(t('Next ▶', '다음 봉 ▶'), after(() => R.stepBar(1))) : null,
        mini(t('60s Blind', '60초 블라인드'), after(() => R.startBlind60(false)), { disabled: s.blind60Active() }))];
    },
    blind() {
      const s = store();
      const R = global.WATReplay;
      const on = s.blind60Active();
      return [row(mini(on ? t('End Blind', '블라인드 끝내기') : t('Start 60s Blind', '60초 블라인드 시작'), () => { if (on) R.endBlind60(false); else R.startBlind60(false); Chat.refresh(); }, { pressed: on }),
        mini(t('Next Case', '다음 사례로'), () => { R.startBlind60(true); Chat.refresh(); }))];
    },
    tf() {
      const tf = store().workspace.tf;
      return [row(tag(t('Interval', '봉 주기')), mini(t('Weekly W', '주봉 W'), () => app().setTimeframe('weekly'), { pressed: tf === 'weekly' }), mini(t('Daily D', '일봉 D'), () => app().setTimeframe('daily'), { pressed: tf === 'daily' }))];
    },
    chart() {
      const s = store();
      const step = (d) => () => {
        const list = s.charts;
        const at = Math.max(0, list.findIndex((x) => x.chartId === s.workspace.chartId));
        app().selectChart(list[(at + d + list.length) % list.length].chartId);
      };
      return [row(mini(t('◀ Prev', '◀ 이전 차트'), step(-1)), mini(t('Next ▶', '다음 차트 ▶'), step(1)), mini(t('＋ CSV / JSON / Pack', '＋ CSV / JSON / 팩'), () => app().openUpload()))].concat(controls.tf());
    },
    annotate() {
      const sc = store().scene;
      return [row(
        mini(t('My Drawings', '내 드로잉 보이기'), () => commit(t('Toggle my drawings', '내 드로잉 레이어'), (x) => { x.ui.layers.user = x.ui.layers.user === false; }, 'layers'), { pressed: sc.ui.layers.user !== false }),
        mini(t('Place Callout', '콜아웃 직접 찍기'), () => global.WATChart.setTool('callout')),
        mini(t('Pivot Line', '피벗선 긋기'), () => global.WATChart.setTool('hline')))];
    },
    export() { return exportRows(this); },
    store() { return exportRows(this); },
    help() {
      const exs = global.WATI18n && global.WATI18n.isKo()
        ? cz().ai.examples
        : ['candles', 'paper plate', 'larger volume', '20 50 ma', 'terminal', 'shorts card', 'zen'];
      return [row(exs.map((txt) => mini(txt, say(txt), { cls: 'ex' }))),
        row(mini(t('Command Palette', '전체 명령 팔레트'), () => cz().openCmdk()), mini(t('Unlock Layout', '레이아웃 잠금 해제'), () => app().setLayer(1), { icon: ICO.bench }))];
    }
  };

  function themeToggle() {
    const s = store();
    const paper = s.scene.theme === 'paper-classic';
    return mini(paper ? t('Ink Black', '잉크 블랙으로') : t("O'Neil Paper", '오닐 종이로'), () => s.setTheme(paper ? 'pirate-night' : 'paper-classic', true));
  }
  function overlay(key, label) {
    const sc = store().scene;
    return mini(label, () => commit(label + (sc.overlays[key] ? ' 끄기' : ' 켜기'), (x) => { x.overlays[key] = !x.overlays[key]; if (key === 'rs' && x.overlays.rs && x.panels.rsRatio === 0) x.panels.rsRatio = 12; }, 'overlays'), { pressed: sc.overlays[key] });
  }
  function indicator(id, label) {
    const s = store();
    const cur = s.indicators.items.find((x) => x.id === id);
    return mini(label, () => {
      const item = s.indicators.items.find((x) => x.id === id);
      s.pushUndo(label + (item && item.enabled ? ' 끄기' : ' 켜기'));
      if (item) item.enabled = !item.enabled;
      else {
        const fresh = s.createDefaultIndicatorsDoc().items.find((x) => x.id === id);
        if (fresh) s.indicators.items.push(Object.assign(fresh, { enabled: true }));
      }
      s.emit('indicators');
      global.WATSandbox.recomputeAll();
    }, { pressed: Boolean(cur && cur.enabled) });
  }
  function openBench(tab) {
    if (tab) app().ui.tab = tab;
    app().setLayer(1);
    if (app().setBench) app().setBench(true);
  }
  function benchRow() {
    const on = app().ui.layer === 1;
    return row(mini(on ? t('Lock Layout (E)', '레이아웃 잠그기 (E)') : t('Unlock Layout (E)', '레이아웃 잠금 해제 (E)'), () => { app().setLayer(on ? 0 : 1); Chat.refresh(); }, { icon: ICO.bench, pressed: on }));
  }

  /* export · storage · agents: every button works where it stands */
  function exportRows(msg) {
    const s = store();
    const png = (ratio, label) => mini(label, async () => {
      try {
        const name = await global.WATExporter.exportPng(ratio, s.scene.card.title);
        note(msg, '✓ ' + name + ' · 이 브라우저에서 바로 저장했어요.', 'ok');
      } catch (e) { note(msg, 'PNG 추출 실패 · ' + e.message, 'bad'); }
    }, { icon: ICO.image, title: global.WATExporter.CARD_SIZES[ratio].w + '×' + global.WATExporter.CARD_SIZES[ratio].h });
    const rec = mini(global.WATExporter.isRecording ? '녹화 중…' : 'WebM 녹화', async () => {
      const ratio = s.scene.card.ratio || '16:9';
      note(msg, '녹화 시작 · ' + ratio + ' · 8초', '');
      Chat.refresh();
      try {
        const name = await global.WATExporter.exportWebm(ratio, 8, s.scene.card.title, (pct, cur, end) => note(msg, '녹화 중 · ' + pct + '% · 봉 ' + cur + ' / ' + end, ''));
        const info = global.WATExporter.lastExport;
        note(msg, '✓ ' + name + (info ? ' · ' + (info.bytes / 1024).toFixed(0) + ' KB' : '') + ' · 서버 인코딩 없이 저장했어요.', 'ok');
      } catch (e) { note(msg, '녹화 실패 · ' + e.message, 'bad'); }
      Chat.refresh();
    }, { icon: ICO.rec, cls: 'rec', disabled: global.WATExporter.isRecording, title: '리플레이 영상을 이 브라우저에서 녹화 (카드 비율 ' + (s.scene.card.ratio || '16:9') + ')' });
    return [
      row(png('16:9', '16:9 PNG'), png('9:16', '9:16 쇼츠 PNG'), png('1:1', '1:1 PNG'), rec),
      row(mini('Drive 열기', () => $('btnDriveOpen').click(), { icon: ICO.cloud, title: '내 Google Drive · 로컬 폴더 · .wat.json 백업' }),
        mini('MCP 연결', () => app().openDialog('mcpDialog'), { icon: ICO.plug, title: '내 컴퓨터의 wat-mcp와 페어링' }),
        mini('.wat.json 백업', () => $('btnExportBackup').click(), { title: 'SHA-256 무결성 값이 든 백업 한 장' }),
        mini('스튜디오로', () => cz().applyPreset('studio'), { title: '모션 타임라인 · 자막 · 카드 설정 화면' }))
    ];
  }
  function note(msg, text, state) {
    msg.note = { text, state };
    if (msg.noteEl) {
      msg.noteEl.textContent = text;
      msg.noteEl.dataset.state = state || '';
      msg.noteEl.hidden = !text;
    }
  }

  const ai = () => global.WATAiConnect;

  /* the hand-off: what the local rules cannot read goes to the user's own model */
  function handoffRows(msg) {
    const draft = msg.paste || (msg.paste = { open: false, text: '' });
    const conn = ai();
    const byokReady = Boolean(conn && conn.isByokReady());
    const openPaste = () => {
      draft.open = true;
      Chat.refresh(true);
      if (msg.pasteEl) msg.pasteEl.focus();
    };
    const out = [
      row(
        byokReady
          ? mini(conn.getStatus().providerShort + '에 바로 묻기', () => Chat.askByok(msg.ask), { cls: 'ai', title: '연결된 API 키로 브라우저에서 직접 호출합니다' })
          : mini('AI 연결 설정 (BYOK)', () => conn && conn.open('connect'), { cls: 'ai', title: 'Gemini 무료 키 · GPT · Claude · Ollama 직접 연결' }),
        mini('AI 프롬프트 복사', () => app().copy(conn ? conn.buildStructuredPrompt(msg.ask) : cz().buildPromptForAI(msg.ask), '요청 · scene · 허용 어휘를 복사했어요. 쓰는 AI에 그대로 붙여 넣으세요.'), { icon: ICO.copy, cls: 'ai', title: '이 요청과 현재 scene.wat.json, 허용 어휘를 클립보드로' }),
        mini('AI 응답 Patch 붙여넣기', () => { draft.open = !draft.open; Chat.refresh(true); if (draft.open && msg.pasteEl) msg.pasteEl.focus(); }, { icon: ICO.paste, cls: 'ai', pressed: draft.open, title: '모델이 돌려준 JSON 패치를 붙여 넣고 검증 · 적용' }),
        mini('wat-mcp 연결', () => app().openDialog('mcpDialog'), { icon: ICO.plug, cls: 'ai', title: '로컬 에이전트가 이 탭을 직접 고치게 하기' })
      )
    ];
    if (conn && Array.isArray(conn.WEB_AIS)) {
      out.push(row(
        tag('웹 AI'),
        conn.WEB_AIS.map((w) => mini(w.label, () => conn.openWebHandoff(w.id, msg.ask, openPaste), { cls: 'ai web-ai', title: '프롬프트를 복사하고 ' + w.short + ' 새 탭을 엽니다' }))
      ));
    }
    if (!draft.open) return out;
    const verdict = el('div.verdict');
    const diff = el('ul.diff');
    const apply = el('button.btn.solid', { type: 'button', disabled: '' }, '검증된 패치 적용');
    const ta = el('textarea.code', { rows: '4', spellcheck: 'false', 'aria-label': 'AI 응답 Patch 붙여넣기', placeholder: '모델의 답을 그대로 붙여 넣으세요. ```json 블록이나 { reply, patch } 형식을 자동으로 읽어 검증합니다.' });
    ta.value = draft.text;
    msg.pasteEl = ta;
    const check = () => {
      draft.text = ta.value;
      apply.disabled = true;
      fill(diff);
      if (!ta.value.trim()) { verdict.textContent = '차트는 문장을 믿지 않고 검증된 패치만 믿어요.'; verdict.dataset.state = ''; return null; }
      try {
        const patchTarget = conn ? (conn.normalizePayload(ta.value).patch || ta.value) : ta.value;
        const res = cz().validatePatchOnCopy(patchTarget);
        if (!res.ok) {
          verdict.textContent = '검증 실패 · 화면은 그대로예요 (' + res.errors.length + '건)';
          verdict.dataset.state = 'bad';
          fill(diff, res.errors.slice(0, 5).map((e) => el('li.bad', { text: e })));
          return null;
        }
        verdict.textContent = '✓ 사본 검증 통과 · 변경 ' + res.diffLines.length + '건';
        verdict.dataset.state = 'ok';
        fill(diff, res.diffLines.slice(0, 8).map((l) => el('li', { text: l })));
        apply.disabled = false;
        return res;
      } catch (e) {
        verdict.textContent = 'JSON으로 읽지 못했어요 → ' + e.message;
        verdict.dataset.state = 'bad';
        return null;
      }
    };
    ta.addEventListener('input', check);
    apply.addEventListener('click', () => {
      const res = check();
      if (!res) return;
      const base = store().undoStack.length;
      try {
        if (conn) {
          const outRes = conn.applyAiPayload(ta.value, 'AI Patch 적용');
          if (!outRes.ok) {
            verdict.textContent = '검증 실패 · ' + outRes.errors.join('; ');
            verdict.dataset.state = 'bad';
            return;
          }
          const kinds = kindsOfPatch(outRes.patch);
          ta.blur();
          draft.open = false;
          draft.text = '';
          Chat.post({
            role: 'bot', state: 'ok',
            text: outRes.reply || ('AI 패치 ' + outRes.diffLines.length + '건을 원자적으로 적용했어요. 마음에 안 들면 한 번에 되돌릴 수 있어요.'),
            detail: outRes.diffLines.slice(0, 6).join('\n'),
            kinds, inlineActions: outRes.inlineActions, base, changed: outRes.changed
          });
        } else {
          const lines = cz().applyValidatedPatch(ta.value, 'AI Patch 적용');
          const kinds = kindsOfPatch(safeJson(ta.value));
          ta.blur();
          draft.open = false;
          draft.text = '';
          Chat.post({ role: 'bot', state: 'ok', text: 'AI 패치 ' + lines.length + '건을 원자적으로 적용했어요. 마음에 안 들면 한 번에 되돌릴 수 있어요.', detail: lines.slice(0, 6).join('\n'), kinds, base, changed: true });
        }
      } catch (e) {
        verdict.textContent = '적용 실패 · ' + e.message;
        verdict.dataset.state = 'bad';
      }
    });
    out.push(el('div.ctl-paste', ta, verdict, diff, row(apply)));
    check();
    return out;
  }

  function inlineActionRows(msg) {
    if (!Array.isArray(msg.inlineActions) || !msg.inlineActions.length) return [];
    return [row(
      tag('추천 액션'),
      msg.inlineActions.map((act) => mini(act.label, () => {
        if (act.patch) {
          const base = store().undoStack.length;
          try {
            const lines = cz().applyValidatedPatch(act.patch, 'AI · ' + act.label);
            Chat.post({
              role: 'bot', state: 'ok',
              text: '✓ ' + act.label + ' (' + lines.length + '건 적용)',
              detail: lines.slice(0, 5).join('\n'),
              kinds: kindsOfPatch(act.patch), base, changed: true
            });
          } catch (e) {
            note(msg, '적용 실패 · ' + e.message, 'bad');
          }
        } else if (act.say) {
          Chat.send(act.say, 'chip');
        }
      }, { cls: 'ai' }))
    )];
  }
  function safeJson(text) {
    try {
      const fence = String(text).match(/```(?:json)?\s*([\s\S]*?)```/i);
      return JSON.parse(fence ? fence[1] : text);
    } catch (e) { return null; }
  }
  function kindsOfPatch(p) {
    const out = [];
    if (!p || typeof p !== 'object') return out;
    const src = Array.isArray(p.ops) ? p.ops.map((o) => String(o.path || '')).join(' ') : Object.keys(p).join(' ');
    if (/barStyle|barUp|barDown|colors/.test(src)) out.push('bar');
    if (/theme/.test(src)) out.push('theme');
    if (/preset|layout|modules/.test(src)) out.push('preset');
    if (/indicators/.test(src)) out.push('ind');
    if (/annotations/.test(src)) out.push('overlay');
    if (/panels/.test(src)) out.push('volume');
    return out;
  }

  /* layout and mode commands all end with the four presets and the door to Layer 1 */
  const LAYOUT_KINDS = ['preset', 'module', 'layer', 'reset', 'replay', 'blind'];
  function buildControls(msg) {
    const rows = [];
    const seen = new Set();
    const kinds = msg.kinds || [];
    kinds.forEach((k) => {
      const key = k === 'store' ? 'export' : k;
      if (key === 'preset' || !controls[key] || seen.has(key)) return;
      seen.add(key);
      rows.push(...controls[key].call(msg).filter(Boolean));
    });
    if (kinds.some((k) => LAYOUT_KINDS.includes(k))) rows.push(...controls.preset());
    if (msg.inlineActions && msg.inlineActions.length) rows.push(...inlineActionRows(msg));
    if (msg.handoff) rows.push(...handoffRows(msg));
    return rows;
  }

  /* ---- the chat itself ---- */
  const Chat = {
    messages: [],
    isOpen: false,
    auto: true,
    unread: 0,
    _base: null,

    init() {
      this.panel = $('chat');
      this.log = $('chatLog');
      this.input = $('chatInput');
      this.input2 = $('chatInput2');
      if (!this.panel || !this.log || !this.input) return;
      const ui = app().ui;
      this.auto = ui.chat !== 'off';
      const submit = (input) => (e) => {
        e.preventDefault();
        const v = input.value.trim();
        if (!v) { this.open(true); return; }
        input.value = '';
        this.send(v, 'bar');
      };
      $('chatForm').addEventListener('submit', submit(this.input));
      if (this.input2) $('chatForm2').addEventListener('submit', submit(this.input2));
      document.querySelectorAll('#chatChips [data-say]').forEach((b) => b.addEventListener('click', () => this.send(b.dataset.say, 'chip')));
      $('btnChat').addEventListener('click', () => this.toggle());
      $('btnChatToggle').addEventListener('click', () => this.toggle());
      $('btnChatClose').addEventListener('click', () => this.open(false, true));
      $('btnChatHelp').addEventListener('click', () => this.send(t('help', '도움말'), 'chip'));
      this.welcomeMsg = {
        role: 'bot', state: 'sys', kinds: ['help'],
        text: t(
          'Talk to the chart — type "candles", "paper plate", "larger volume", "20 50 ma", or "shorts card". Changes apply locally in 0ms with inline controls and ⌘Z Undo. Zero server logs.',
          '차트에 말을 걸어 보세요. “캔들로”, “거래량 크게”, “과열 구간 표시”, “쇼츠 카드”처럼 적으면 화면이 바로 바뀌고, 이어서 고칠 버튼이 말풍선 아래에 생겨요. 이 대화는 서버로 가지 않습니다.'
        )
      };
      this.post(this.welcomeMsg, true);
      if (global.WATI18n) {
        global.WATI18n.subscribe(() => {
          if (this.welcomeMsg && this.welcomeMsg.node) {
            const pEl = this.welcomeMsg.node.querySelector('.msg-text');
            if (pEl) {
              pEl.textContent = t(
                'Talk to the chart — type "candles", "paper plate", "larger volume", "20 50 ma", or "shorts card". Changes apply locally in 0ms with inline controls and ⌘Z Undo. Zero server logs.',
                '차트에 말을 걸어 보세요. “캔들로”, “거래량 크게”, “과열 구간 표시”, “쇼츠 카드”처럼 적으면 화면이 바로 바뀌고, 이어서 고칠 버튼이 말풍선 아래에 생겨요. 이 대화는 서버로 가지 않습니다.'
              );
            }
          }
          this.sync();
          this.refresh(true);
        });
      }
      store().subscribe((reason) => this.refresh(false, reason));
      this.sync();
    },

    /* open: true | false. manual marks an explicit choice the next command respects. */
    open(on, manual) {
      const next = Boolean(on);
      if (manual) {
        this.auto = next;
        app().ui.chat = next ? 'auto' : 'off';
        app().saveUi();
      }
      if (next === this.isOpen) return;
      /* on a narrow screen the chat and the workbench take turns */
      if (next && app().ui.layer === 1 && global.innerWidth < 1360) app().setLayer(0);
      this.isOpen = next;
      if (next) { this.unread = 0; this.refresh(true); }
      this.sync();
      if (next) this.scrollEnd();
    },

    toggle() {
      this.open(!this.isOpen, true);
      if (this.isOpen) this.focus();
    },

    focus() {
      const target = this.isOpen && this.input2 ? this.input2 : this.input;
      if (target) { target.focus(); target.select(); }
    },

    sync() {
      document.body.dataset.chat = this.isOpen ? 'open' : 'closed';
      this.panel.inert = !this.isOpen;
      const btn = $('btnChat');
      btn.setAttribute('aria-pressed', String(this.isOpen));
      btn.dataset.unread = this.unread ? '1' : '0';
      const tog = $('btnChatToggle');
      tog.setAttribute('aria-expanded', String(this.isOpen));
      tog.querySelector('span').textContent = this.isOpen ? t('Hide', '접기') : t('Chat', '대화');
      tog.dataset.unread = this.unread ? '1' : '0';
    },

    send(text) {
      const t = String(text || '').trim();
      if (!t) return null;
      if (/^[/:]?(명령\s*)?(팔레트|palette)$/i.test(t)) { cz().openCmdk(); return null; }
      this._base = store().undoStack.length;
      if (this.auto) this.open(true);
      return cz().ai.run(t, 'chat');
    },

    /* every sentence the parser handled, whichever input it came from, becomes one exchange */
    onEntry(entry) {
      const base = this._base != null ? this._base : store().undoStack.length - (entry.changed ? 1 : 0);
      this._base = null;
      this.post({ role: 'user', text: entry.text }, true);
      const missed = entry.ok && entry.misses && entry.misses.length ? entry.misses : null;
      if (entry.ok) {
        this.post({
          role: 'bot', state: 'ok', kinds: entry.kinds || [], base, changed: entry.changed, ask: missed ? missed.join(', ') : entry.text, handoff: Boolean(missed),
          text: (entry.says && entry.says.length ? entry.says.join(' ') : '✓ ' + entry.label)
            + (missed ? ' 다만 “' + missed.join('”, “') + '”는 로컬 규칙으로 옮기지 못했어요. 이 부분은 AI 모델이 JSON Patch나 커스텀 지표로 만들어 드릴 수 있어요.' : ''),
          detail: entry.patch ? JSON.stringify(entry.patch) : ''
        });
      } else if (entry.unparsed) {
        if (ai() && ai().isByokReady()) {
          this.askByok(entry.text, base);
        } else {
          this.post({
            role: 'bot', state: 'miss', kinds: [], base, ask: entry.text, handoff: true,
            text: '이 문장은 로컬 규칙으로는 옮기지 못했어요. API 키를 직결하거나 아래 웹 AI 버튼으로 프롬프트를 복사해 바로 이어갈 수 있어요. 돌려받은 JSON은 사본 검증을 통과한 것만 Undo 한 번짜리로 적용돼요.'
          });
        }
      } else {
        this.post({ role: 'bot', state: 'bad', kinds: [], base, text: '적용하지 못했어요 · ' + entry.message + ' 화면은 그대로예요.' });
      }
      if (!this.isOpen) { this.unread += 1; this.sync(); }
      return this.isOpen;
    },

    async askByok(askText, baseUndo) {
      const conn = ai();
      if (!conn || !conn.isByokReady()) {
        if (conn) conn.open('connect');
        return null;
      }
      const base = baseUndo != null ? baseUndo : store().undoStack.length;
      const st = conn.getStatus();
      const pending = {
        role: 'bot', state: 'sys', kinds: [], base, ask: askText,
        text: st.providerLabel + ' (' + st.model + ')에 요청하는 중…'
      };
      this.post(pending);
      try {
        const res = await conn.ask(askText);
        if (!res.ok) {
          pending.state = 'bad';
          pending.text = (res.reply ? res.reply + '\n' : '') + '검증 실패로 화면은 그대로예요 · ' + (res.errors || []).slice(0, 3).join('; ');
          pending.handoff = true;
          pending.inlineActions = res.inlineActions || [];
        } else {
          pending.state = 'ok';
          pending.text = res.reply;
          pending.detail = res.diffLines && res.diffLines.length ? res.diffLines.slice(0, 6).join('\n') : '';
          pending.kinds = kindsOfPatch(res.patch);
          pending.inlineActions = res.inlineActions || [];
          pending.changed = res.changed;
        }
        if (pending.node) {
          pending.node.dataset.state = pending.state;
          const pEl = pending.node.querySelector('.msg-text');
          if (pEl) pEl.textContent = pending.text;
          let codeEl = pending.node.querySelector('.msg-patch');
          if (pending.detail) {
            if (!codeEl) {
              codeEl = el('code.msg-patch', { title: '적용한 scene 패치' });
              pending.node.insertBefore(codeEl, pending.ctl);
            }
            codeEl.textContent = pending.detail.slice(0, 220);
          } else if (codeEl) {
            codeEl.remove();
          }
        }
        this.refresh(true);
        this.scrollEnd();
        return res;
      } catch (e) {
        pending.state = 'bad';
        pending.text = 'AI 호출 실패 · ' + e.message + ' 아래 웹 AI 버튼으로 이어갈 수 있어요.';
        pending.handoff = true;
        if (pending.node) {
          pending.node.dataset.state = 'bad';
          const pEl = pending.node.querySelector('.msg-text');
          if (pEl) pEl.textContent = pending.text;
        }
        this.refresh(true);
        this.scrollEnd();
        return null;
      }
    },

    post(msg, quiet) {
      this.messages.push(msg);
      while (this.messages.length > MAX_MESSAGES) {
        const old = this.messages.shift();
        if (old.node) old.node.remove();
      }
      if (msg.role === 'user') {
        msg.node = el('div.msg.me', el('span.prompt', 'wat>'), el('span', { text: msg.text }));
      } else {
        msg.ctl = el('div.msg-ctl');
        msg.noteEl = el('div.verdict.msg-note', { hidden: '' });
        msg.node = el('div.msg.bot', { data: { state: msg.state || 'ok' } },
          el('p.msg-text', { text: msg.text }),
          msg.detail ? el('code.msg-patch', { text: msg.detail.slice(0, 220), title: '적용한 scene 패치' }) : null,
          msg.ctl, msg.noteEl);
      }
      this.log.append(msg.node);
      /* only the newest answer keeps its Undo: older bubbles lose theirs on repaint */
      this.refresh(true);
      if (!quiet) this.scrollEnd();
      else this.log.scrollTop = this.log.scrollHeight;
    },

    scrollEnd() {
      const log = this.log;
      requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
    },

    lastBot() {
      for (let i = this.messages.length - 1; i >= 0; i--) if (this.messages[i].role === 'bot') return this.messages[i];
      return null;
    },

    refresh(force, reason) {
      if (!this.log || (!force && LIVE.has(reason))) return;
      if (!this.isOpen && !force) return;
      const last = this.lastBot();
      const s = store();
      const active = document.activeElement;
      this.messages.forEach((msg) => {
        if (!msg.ctl) return;
        const inside = active && msg.ctl.contains(active);
        if (inside && (active.tagName === 'TEXTAREA' || (active.tagName === 'INPUT' && active.type === 'text'))) return;
        const keep = inside ? active.getAttribute('aria-label') || active.textContent : null;
        let rows;
        try { rows = buildControls(msg); } catch (e) { rows = []; console.error('[chat controls]', e); }
        if (msg === last && msg.base != null && s.undoStack.length > msg.base) {
          rows.push(row(mini(t('Undo', '되돌리기'), () => { app().undo(); }, { icon: ICO.undo, cls: 'undo', title: t('Undo last change (⌘Z)', '이 대화에서 바꾼 것을 한 단계씩 되돌립니다 (⌘Z)') })));
        }
        fill(msg.ctl, rows);
        msg.ctl.hidden = !rows.length;
        if (msg.note) note(msg, msg.note.text, msg.note.state);
        if (keep) {
          const again = Array.from(msg.ctl.querySelectorAll('button, input')).find((n) => (n.getAttribute('aria-label') || n.textContent) === keep);
          if (again) again.focus({ preventScroll: true });
        }
      });
      const undoChip = $('chipUndo');
      if (undoChip) undoChip.disabled = s.undoStack.length === 0;
    }
  };

  global.WATChat = Chat;
})(window);
