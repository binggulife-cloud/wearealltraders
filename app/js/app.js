/* ==========================================================================
   We Are All Traders — Shell controller (2-layer UI, button + chat hybrid)
   Layer 0: one slim header, a tool rail, a full-bleed chart and a one-line
   chat bar. A sentence or a chip changes the chart; the answer opens in the
   right chat panel with the few controls that fit it. Layer 1 (E): the same
   screen becomes a workbench where every module is a node of scene.wat.json.
   First paint is synchronous; IndexedDB hydration and the indicator sandbox
   start afterwards and never block the chart.
   ========================================================================== */
(function (global) {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const UI_KEY = 'wat-ui-v1';
  const LIVE = new Set(['replay-tick', 'replay-step', 'replay-scrub', 'replay-seek', 'style-live']);
  const t = (en, ko) => (global.WATI18n ? global.WATI18n.t(en, ko) : en);

  const App = {
    ui: { layer: 0, bench: false, tab: 'assemble', side: 'right', chat: 'auto' },
    ready: null,
    _toastTimer: 0,

    /* ---- small services ---- */
    toast(message, opt) {
      const host = $('toast');
      if (!host) return;
      clearTimeout(this._toastTimer);
      const kids = [document.createElement('span')];
      kids[0].textContent = message;
      if (opt && opt.action) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = opt.action;
        b.addEventListener('click', () => { opt.run(); host.hidden = true; });
        kids.push(b);
      }
      host.replaceChildren(...kids);
      host.hidden = false;
      this._toastTimer = setTimeout(() => { host.hidden = true; }, (opt && opt.ms) || 4200);
    },

    async copy(text, done) {
      try {
        await navigator.clipboard.writeText(text);
      } catch (e) {
        const ta = document.createElement('textarea');
        ta.className = 'offscreen';
        ta.value = text;
        document.body.append(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (err) { /* the text stays available in the panel */ }
        ta.remove();
      }
      this.toast(done);
    },

    openDialog(id) {
      const d = $(id);
      if (d && d.showModal && !d.open) d.showModal();
    },

    openUpload() {
      $('uploadErrorMsg').textContent = '';
      this.openDialog('uploadDialog');
    },

    /* the short tag in the header and menus: SYN-001, a pack number or symbol, ★ MY */
    badge(ch) {
      if (!ch || ch.sourceId !== 'local') return ch ? ch.chartId : '';
      if (!ch.pack) return '★ MY';
      const sym = String(ch.symbol || '');
      return sym && sym !== ch.chartId && sym.length <= 7 ? sym : '#' + String(ch.pack.no).padStart(3, '0');
    },

    downloadCsv() {
      const store = global.WATStore;
      const ch = store.getActiveChart();
      const cut = store.cutoff();
      const rows = store.getActiveBars().slice(0, cut.idx + 1);
      global.WATModules.files.download((ch.sourceId === 'local' ? 'my-chart' : ch.chartId) + '-' + store.workspace.tf + '.csv', global.WATModules.files.toCSV(rows), 'text/csv;charset=utf-8');
      this.toast(cut.active ? '리플레이 커서 봉까지의 CSV를 내려받았어요.' : 'CSV 데이터를 내려받았어요.');
    },

    downloadJson() {
      const ch = global.WAT.exportChartJSON();
      global.WATModules.files.download((ch.sourceId === 'local' ? 'my-chart' : ch.chartId) + '.json', JSON.stringify(ch, null, 2) + '\n', 'application/json');
      this.toast('JSON 데이터를 내려받았어요.');
    },

    undo() {
      const label = global.WATStore.undo();
      if (label) {
        global.WATSandbox.recomputeAll();
        this.toast(t('Undone · ', '되돌렸어요 · ') + label);
      }
      return label;
    },

    /* ---- skins: one click, one Undo entry, a short cross-fade ---- */
    setSkin(name, opt) {
      const store = global.WATStore;
      const id = store.resolveTheme(name);
      if (!id || id === store.scene.theme) return false;
      const run = () => store.setTheme(id, true);
      const reduced = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (document.startViewTransition && !reduced && !document.hidden) {
        const vt = document.startViewTransition(run);
        [vt.ready, vt.finished, vt.updateCallbackDone].forEach((pr) => pr && pr.catch(() => {}));
      } else run();
      if (!opt || opt.toast !== false) {
        this.toast(t('Skin · ', '스킨 · ') + store.themeLabel(id), { action: t('Undo ⌘Z', '되돌리기 ⌘Z'), run: () => this.undo() });
      }
      return true;
    },

    syncSkin() {
      const store = global.WATStore;
      const cur = Object.hasOwn(store.THEMES, store.scene.theme) ? store.scene.theme : 'pirate-night';
      document.querySelectorAll('#skinDots [data-skin]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.skin === cur)));
    },

    redo() {
      const label = global.WATStore.redo();
      if (label) {
        global.WATSandbox.recomputeAll();
        this.toast(t('Redone · ', '다시 적용했어요 · ') + label);
      }
      return label;
    },

    /* ---- chart selection ---- */
    selectChart(chartId) {
      const store = global.WATStore;
      if (!store.chartsById[chartId]) return;
      global.WATReplay.stopPlay();
      global.WATReplay.endBlind60(true);
      store.workspace.chartId = chartId;
      const ch = store.chartsById[chartId];
      if (!ch.series[store.workspace.tf]) store.workspace.tf = ch.series.weekly ? 'weekly' : 'daily';
      store.workspace.replayActive = false;
      store.workspace.blindMode = false;
      store.workspace.revealed = false;
      store.getMotionAnnotations(chartId);
      global.WATChart.resetView();
      store.emit('chart-change');
      global.WATSandbox.recomputeAll();
    },

    setTimeframe(tf) {
      const store = global.WATStore;
      const ch = store.getActiveChart();
      if (store.workspace.tf === tf) return;
      if (!ch || !ch.series || !ch.series[tf]) {
        this.toast('이 차트는 ' + (tf === 'daily' ? '일봉' : '주봉') + ' 데이터를 포함하지 않아요.');
        return;
      }
      global.WATReplay.stopPlay();
      global.WATReplay.endBlind60(true);
      store.workspace.tf = tf;
      store.workspace.replayActive = false;
      store.workspace.blindMode = false;
      global.WATChart.resetView();
      store.emit('tf-change');
      global.WATSandbox.recomputeAll();
    },

    /* ---- layers ---- */
    saveUi() {
      try { localStorage.setItem(UI_KEY, JSON.stringify(this.ui)); } catch (e) { /* private mode: the session still works */ }
    },

    setLayer(n) {
      this.ui.layer = n ? 1 : 0;
      if (this.ui.layer === 0) {
        this.ui.bench = false;
        const pop = $('unlockModMenu');
        if (pop) pop.hidden = true;
      }
      this.saveUi();
      this.applyBench();
      global.WATCustomizer.render('layer', true);
      this.syncHeader();
      setTimeout(() => global.WATChart.resize(), 180);
    },

    setBench(on) {
      const next = Boolean(on);
      if (next && this.ui.layer === 0) this.ui.layer = 1;
      this.ui.bench = next;
      if (next && global.WATChat && global.WATChat.isOpen && global.innerWidth < 1360) global.WATChat.open(false);
      this.saveUi();
      this.applyBench();
      global.WATCustomizer.render('bench', true);
      this.syncHeader();
      setTimeout(() => global.WATChart.resize(), 480);
    },

    setTab(id) {
      this.ui.tab = id;
      this.saveUi();
      global.WATCustomizer.render('tab', true);
    },

    setBenchSide(side) {
      this.ui.side = side === 'left' ? 'left' : 'right';
      this.saveUi();
      this.applyBench();
      global.WATCustomizer.render('side', true);
    },

    applyBench() {
      const shell = $('shell');
      const bench = global.WATCustomizer.el;
      shell.dataset.side = this.ui.side;
      document.body.dataset.layer = String(this.ui.layer);
      document.body.dataset.bench = this.ui.layer === 1 && this.ui.bench ? '1' : '0';
      if (bench) bench.inert = !(this.ui.layer === 1 && this.ui.bench);
      const ub = $('unlockBar');
      if (ub) ub.hidden = this.ui.layer !== 1;
    },

    onTool() {
      const rail = global.WATLayout.instances.get('rail');
      if (rail && rail.mod.update) rail.mod.update('tool');
      if (global.innerWidth <= 760 && document.body.dataset.mobRail === 'open') {
        document.body.dataset.mobRail = '';
        const fab = $('btnMobileRailToggle');
        if (fab) fab.setAttribute('aria-expanded', 'false');
      }
    },

    onPlayState() {
      this.syncReplayBar();
      const tl = global.WATLayout.instances.get('timeline');
      if (tl && tl.wrap && tl.wrap.isConnected) tl.mod.update('play-state');
    },

    tradeAllowed() {
      const store = global.WATStore;
      return store.workspace.replayActive || global.WATLayout.has(store.scene.layout, 'pad');
    },

    trade(action) {
      if (!this.tradeAllowed()) {
        this.toast('가상매매는 리플레이(R)를 켜거나 매매 패드를 붙이면 열려요.');
        return;
      }
      global.WATReplay.trade(action);
    },

    /* ---- header: the one fixed anchor ---- */
    syncHeader() {
      const store = global.WATStore;
      const ws = store.workspace;
      const ch = store.getActiveChart();
      const blind = store.isBlind();
      const isKo = global.WATI18n && global.WATI18n.isKo();
      const chTitle = isKo ? ch.title : (ch.titleEn || ch.title);
      const sym = $('sym');
      sym.querySelector('b').textContent = blind ? 'BLIND' : this.badge(ch);
      sym.querySelector('span').textContent = blind ? t('Ticker & date hidden', '종목 · 날짜 비공개') : chTitle;
      $('tfWeekly').setAttribute('aria-pressed', String(ws.tf === 'weekly'));
      $('tfDaily').setAttribute('aria-pressed', String(ws.tf === 'daily'));
      $('btnReplayToggle').setAttribute('aria-pressed', String(Boolean(ws.replayActive)));
      const unlocked = this.ui.layer === 1;
      $('layer').setAttribute('aria-checked', String(unlocked));
      const lockIcon = $('lockIcon');
      const lockLabel = $('lockLabel');
      if (lockIcon) lockIcon.textContent = unlocked ? '🔓' : '🔒';
      if (lockLabel) lockLabel.textContent = unlocked ? t('Unlocked', '잠금 해제') : t('Locked', '잠금');
      const ub = $('unlockBar');
      if (ub) {
        ub.hidden = !unlocked;
        const curPreset = store.scene.preset || 'zen';
        ub.querySelectorAll('[data-ub-preset]').forEach((b) => {
          b.setAttribute('aria-pressed', String(b.dataset.ubPreset === curPreset));
        });
        const bBtn = $('btnUnlockBench');
        if (bBtn) bBtn.setAttribute('aria-pressed', String(Boolean(unlocked && this.ui.bench)));
      }
      document.title = (blind ? 'BLIND' : (ch.sourceId === 'local' ? ch.title : ch.chartId + ' · ' + chTitle)) + ' — We Are All Traders';
    },

    renderUnlockModMenu() {
      const pop = $('unlockModMenu');
      if (!pop) return;
      const { el, fill } = global.WATDom;
      const L = global.WATLayout;
      const lay = global.WATStore.scene.layout;
      const isKo = global.WATI18n && global.WATI18n.isKo();
      const items = Object.keys(L.MODULES).filter((k) => k !== 'chart').map((type) => {
        const spec = L.MODULES[type];
        const on = L.has(lay, type);
        return el('button.ub-mod-item', {
          type: 'button', role: 'menuitem', data: { on: on ? '1' : '0', mod: type },
          onclick: () => {
            try {
              L.commit(t(spec.en, spec.ko) + (on ? t(' removed', ' 떼기') : t(' added', ' 붙이기')),
                on ? L.undock(global.WATStore.scene.layout, type) : L.dock(global.WATStore.scene.layout, type, spec.edges[0]));
              this.renderUnlockModMenu();
            } catch (err) { this.toast(err.message); }
          }
        },
          el('span.ub-mod-check', on ? '✓' : '+'),
          el('b', isKo ? spec.ko : spec.en),
          el('i', spec.edges[0]));
      });
      fill(pop, items);
    },

    syncReplayBar() {
      const store = global.WATStore;
      const ws = store.workspace;
      const bar = $('replayBar');
      const bars = store.getActiveBars();
      const on = Boolean(ws.replayActive) && !store.blind60Active();
      bar.hidden = !on;
      if (!on || !bars.length) return;
      const cut = store.cutoff();
      const blind = store.isBlind();
      $('btnPlayPause').textContent = global.WATReplay.isPlaying ? '❚❚' : '▶';
      $('replaySpeed').value = String(ws.replaySpeed || 1);
      const scrub = $('replayScrubber');
      scrub.min = Math.min(10, bars.length - 1);
      scrub.max = bars.length - 1;
      scrub.value = cut.idx;
      $('scrubberBarInfo').textContent = (blind ? 'BAR #' + cut.idx : bars[cut.idx].date) + '  ·  봉 ' + (cut.idx + 1) + ' / ' + bars.length;
      $('btnBlind').setAttribute('aria-pressed', String(Boolean(ws.blindMode && !ws.revealed)));
      const sum = store.getPositionSummary(ws.chartId, bars[cut.idx].c);
      $('hudQty').textContent = sum.qty + '주';
      $('hudAvg').textContent = sum.avgPrice > 0 ? sum.avgPrice.toFixed(2) : '—';
      const pnl = $('hudPnl');
      pnl.textContent = (sum.pnlPct > 0 ? '+' : '') + sum.pnlPct.toFixed(1) + '%';
      pnl.className = sum.pnlPct > 0.05 ? 'pos' : (sum.pnlPct < -0.05 ? 'neg' : '');
    },

    symbolMenu() {
      const old = $('sym-menu');
      if (old) { old.remove(); return; }
      const { el, fill } = global.WATDom;
      const store = global.WATStore;
      const f = global.WATChart.fmt;
      const symBtn = $('sym');
      const close = () => { menu.remove(); document.removeEventListener('pointerdown', away, true); symBtn.setAttribute('aria-expanded', 'false'); };
      const away = (e) => !menu.contains(e.target) && !symBtn.contains(e.target) && close();
      const r = symBtn.getBoundingClientRect();
      const blind = store.isBlind();
      const item = (c) => {
        const rows = c.series.weekly || c.series.daily || [];
        const a = rows[0];
        const b = rows[rows.length - 1];
        const local = c.sourceId === 'local';
        return el('button.menu-item', {
          type: 'button', role: 'option', 'aria-selected': String(!blind && c.chartId === store.workspace.chartId),
          data: { find: (c.title + ' ' + (c.symbol || '') + ' ' + this.badge(c) + ' ' + (c.titleEn || '')).toLowerCase() },
          onclick: () => { close(); this.selectChart(c.chartId); }
        },
          el('b', { text: this.badge(c) }),
          el('span', el('strong', { text: c.title }), el('i', { text: (local ? (c.pack ? '프라이빗 팩 · ' : '내 브라우저 · ') : (c.titleEn || '') + ' · ') + a.date.slice(0, 4) + '–' + b.date.slice(0, 4) })),
          el('em', f.pct((b.c / a.c - 1) * 100, 0)));
      };
      const locals = store.charts.filter((c) => c.sourceId === 'local');
      const mine = locals.filter((c) => !c.pack);
      const packs = new Map();
      locals.filter((c) => c.pack).forEach((c) => {
        if (!packs.has(c.pack.id)) packs.set(c.pack.id, { title: c.pack.title, charts: [] });
        packs.get(c.pack.id).charts.push(c);
      });
      const drop = (ids, label, done) => () => {
        close();
        const n = store.removeLocalCharts(ids, label);
        if (!n) return;
        global.WATChart.resetView();
        global.WATSandbox.recomputeAll();
        this.toast(done, { action: '되돌리기', run: () => this.undo() });
      };
      const active = store.getActiveChart();
      const groups = [
        el('div.menu-g', el('div.menu-h', '공개 사례 · CC0 합성 데이터'), store.demoCharts.map(item)),
        mine.length ? el('div.menu-g', el('div.menu-h', el('span', '내 차트 · 이 브라우저에만'),
          active.sourceId === 'local' && !active.pack ? el('button.link', { type: 'button', onclick: drop([active.chartId], '내 차트 삭제', '“' + active.title + '” 차트를 이 브라우저에서 지웠어요.') }, '지금 차트 삭제') : null),
          mine.map(item)) : null
      ];
      packs.forEach((pack) => {
        pack.charts.sort((x, y) => x.pack.no - y.pack.no);
        groups.push(el('div.menu-g', el('div.menu-h', el('span', { text: '프라이빗 팩 · ' + pack.title + ' · ' + pack.charts.length + '개 · 이 브라우저와 내 Drive에만' }),
          el('button.link', { type: 'button', onclick: drop(pack.charts.map((c) => c.chartId), '팩 삭제 · ' + pack.title, '팩 “' + pack.title + '”의 차트 ' + pack.charts.length + '개를 지웠어요.') }, '팩 삭제')),
        pack.charts.map(item)));
      });
      const list = el('div.menu-list', { role: 'listbox', 'aria-label': '차트 선택' }, groups);
      const visible = () => Array.from(list.querySelectorAll('.menu-item:not([hidden])'));
      const find = store.charts.length > 8 ? el('input.menu-find', {
        type: 'search', spellcheck: 'false', autocomplete: 'off', placeholder: '차트 ' + store.charts.length + '개에서 찾기 — 이름 · 심볼 · 번호', 'aria-label': '차트 찾기',
        oninput: (e) => {
          const q = e.target.value.trim().toLowerCase();
          list.querySelectorAll('.menu-item').forEach((n) => { n.hidden = Boolean(q) && !n.dataset.find.includes(q); });
          list.querySelectorAll('.menu-g').forEach((g) => { g.hidden = !g.querySelector('.menu-item:not([hidden])'); });
        }
      }) : null;
      const menu = el('div.menu', { id: 'sym-menu' },
        find, list,
        el('div.menu-f',
          el('button.btn', { type: 'button', id: 'btnUploadOpen', onclick: () => { close(); this.openUpload(); } }, '＋ CSV / JSON / 팩 불러오기'),
          el('button.btn', { type: 'button', id: 'btnExportCsv', onclick: () => { close(); this.downloadCsv(); } }, '↓ CSV'),
          el('button.btn', { type: 'button', id: 'btnExportJson', onclick: () => { close(); this.downloadJson(); } }, '↓ JSON'),
          el('span', '올린 파일과 팩은 이 브라우저(와 연결한 내 Drive)에만 있고, 공개 사이트에는 올라가지 않습니다.')));
      menu.style.left = r.left + 'px';
      menu.style.top = r.bottom + 6 + 'px';
      document.body.append(menu);
      symBtn.setAttribute('aria-expanded', 'true');
      document.addEventListener('pointerdown', away, true);
      menu.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.stopPropagation(); close(); symBtn.focus(); return; }
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && !(e.key === 'Enter' && e.target === find)) return;
        const rows = visible();
        if (!rows.length) return;
        e.preventDefault();
        if (e.key === 'Enter') { rows[0].click(); return; }
        const at = rows.indexOf(document.activeElement);
        const next = rows[Math.max(0, Math.min(rows.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (at === 0 && e.key === 'ArrowUp' && find) find.focus();
        else next.focus();
      });
      const first = list.querySelector('.menu-item[aria-selected=true]') || list.querySelector('.menu-item');
      if (find) find.focus();
      else if (first) first.focus();
      if (first && first.scrollIntoView) first.scrollIntoView({ block: 'nearest' });
    },

    /* ---- store → screen ---- */
    sync(reason) {
      const store = global.WATStore;
      store.applyThemeDom();
      global.WATLayout.render(store.scene);
      document.body.dataset.preset = store.scene.preset || 'zen';
      this.syncHeader();
      this.syncSkin();
      this.syncReplayBar();
      global.WATLayout.update(reason);
      global.WATCustomizer.render(reason);
      if (!LIVE.has(reason) && global.WATChart.canvas) global.WATChart._legendKey = '';
      global.WATChart.requestDraw();
    },

    /* deep link: #layer=1&preset=terminal&tab=ai&chart=SYN-002&tf=daily&theme=paper
       A skin may also ride the query string: ?theme=x-lights-out · ?theme=x-dim · #theme=x-dim */
    applyHash() {
      const q = new URLSearchParams(location.hash.slice(1));
      const store = global.WATStore;
      const skin = store.resolveTheme(q.get('theme') || new URLSearchParams(location.search).get('theme'));
      const C = global.WATCustomizer;
      let touched = false;
      const adopt = (patch) => {
        try {
          const res = C.validatePatchOnCopy(patch);
          if (res.ok) { store.scene = res.next.scene; touched = true; }
        } catch (e) { /* an unknown value keeps the last valid state */ }
      };
      if (global.WATLayout.PRESETS[q.get('preset')]) adopt({ preset: q.get('preset') });
      if (skin) adopt({ theme: skin });
      if (store.chartsById[q.get('chart')]) { store.workspace.chartId = q.get('chart'); touched = true; }
      if (q.get('tf') === 'daily' || q.get('tf') === 'weekly') {
        const ch = store.getActiveChart();
        if (ch.series[q.get('tf')]) { store.workspace.tf = q.get('tf'); touched = true; }
      }
      if (q.get('layer') === '1' || q.get('layer') === '0') {
        this.ui.layer = +q.get('layer');
        if (this.ui.layer === 1 && q.get('tab')) this.ui.bench = true;
      }
      if (['assemble', 'style', 'indicators', 'ai', 'json'].includes(q.get('tab'))) this.ui.tab = q.get('tab');
      if (touched) { store.getMotionAnnotations(store.workspace.chartId); store.applyThemeDom(); }
      return touched;
    },

    bindEvents() {
      const store = global.WATStore;
      const replay = global.WATReplay;
      const W = global.WATModules;

      /* header */
      $('sym').addEventListener('click', () => this.symbolMenu());
      $('tfWeekly').addEventListener('click', () => this.setTimeframe('weekly'));
      $('tfDaily').addEventListener('click', () => this.setTimeframe('daily'));
      $('btnReplayToggle').addEventListener('click', () => replay.toggleReplay());
      $('btnBlind60').addEventListener('click', () => (store.blind60Active() ? replay.endBlind60(false) : replay.startBlind60(false)));
      $('layer').addEventListener('click', () => this.setLayer(this.ui.layer ? 0 : 1));
      if ($('btnLangToggle')) $('btnLangToggle').addEventListener('click', () => global.WATI18n && global.WATI18n.toggle());
      if ($('skinDots')) {
        $('skinDots').addEventListener('click', (e) => {
          const dot = e.target.closest('[data-skin]');
          if (!dot) return;
          // On a phone only the current swatch is shown: tapping it walks to the next skin.
          const order = store.THEME_ORDER;
          const next = dot.getAttribute('aria-pressed') === 'true' ? order[(order.indexOf(dot.dataset.skin) + 1) % order.length] : dot.dataset.skin;
          if (dot.getAttribute('aria-pressed') !== 'true' || (global.matchMedia && global.matchMedia('(max-width: 760px)').matches)) this.setSkin(next);
        });
      }
      if ($('btnUnlockLock')) $('btnUnlockLock').addEventListener('click', () => this.setLayer(0));
      if ($('btnUnlockBench')) $('btnUnlockBench').addEventListener('click', () => this.setBench(!this.ui.bench));
      document.querySelectorAll('[data-ub-preset]').forEach((b) => {
        b.addEventListener('click', () => global.WATCustomizer.applyPreset(b.dataset.ubPreset));
      });
      if ($('btnUnlockAddMod')) {
        $('btnUnlockAddMod').addEventListener('click', (e) => {
          e.stopPropagation();
          const pop = $('unlockModMenu');
          if (!pop) return;
          const opening = pop.hidden;
          if (opening) this.renderUnlockModMenu();
          pop.hidden = !opening;
          $('btnUnlockAddMod').setAttribute('aria-expanded', String(opening));
        });
        document.addEventListener('pointerdown', (e) => {
          const pop = $('unlockModMenu');
          const btn = $('btnUnlockAddMod');
          if (pop && !pop.hidden && !pop.contains(e.target) && !btn.contains(e.target)) {
            pop.hidden = true;
            btn.setAttribute('aria-expanded', 'false');
          }
        }, true);
      }
      $('chipUndo').addEventListener('click', () => { if (!this.undo()) this.toast(t('Nothing to undo.', '되돌릴 변경이 없어요.')); });

      /* today's blind (60s) */
      $('btnSealEntry').addEventListener('click', () => replay.sealBlind60('entry'));
      $('btnSealWait').addEventListener('click', () => replay.sealBlind60('wait'));
      $('btnSealStop').addEventListener('click', () => replay.sealBlind60('stop'));
      $('btnBlind60Reveal').addEventListener('click', () => replay.revealBlind60());
      $('btnBlind60Exit').addEventListener('click', () => replay.endBlind60(false));
      $('btnBlindSharePng').addEventListener('click', async () => {
        const res = replay.blind60 && replay.blind60.lastResult;
        if (!res) return;
        try {
          const fname = await global.WATExporter.exportBlindResultCard(res);
          this.toast('공유용 블라인드 결과 카드를 저장했어요: ' + fname);
        } catch (err) {
          this.toast('카드 저장 실패: ' + err.message);
        }
      });
      $('btnBlindRetry').addEventListener('click', () => {
        $('blindResultDialog').close();
        replay.startBlind60(true);
      });

      /* tour strip */
      $('btnTourNext').addEventListener('click', () => replay.nextTourStep());
      $('btnTourRevert').addEventListener('click', () => replay.revertTour());
      $('btnTourClose').addEventListener('click', () => replay.closeTour());

      /* replay bar: transport and paper trades appear only while replay is on */
      $('btnStepBack').addEventListener('click', () => replay.stepBar(-1));
      $('btnPlayPause').addEventListener('click', () => replay.togglePlay());
      $('btnStepFwd').addEventListener('click', () => replay.stepBar(1));
      $('replaySpeed').addEventListener('change', (e) => {
        store.workspace.replaySpeed = Number(e.target.value) || 1;
        if (replay.isPlaying) { replay.stopPlay(); replay.startPlay(); }
        store.emit('speed');
      });
      $('replayScrubber').addEventListener('input', (e) => {
        store.workspace.replayBar = Number(e.target.value);
        global.WATChart.ensureBarVisible(store.workspace.replayBar);
        store.emit('replay-scrub');
      });
      $('btnBlind').addEventListener('click', () => replay.toggleBlind());
      $('btnReveal').addEventListener('click', () => replay.revealAnswer());
      $('btnBuy').addEventListener('click', () => replay.trade('buy'));
      $('btnSell').addEventListener('click', () => replay.trade('sell50'));
      $('btnCloseAll').addEventListener('click', () => replay.trade('close'));
      $('btnCancelPlace').addEventListener('click', () => global.WATChart.setTool('cursor'));
      if ($('btnMobileRailToggle')) {
        $('btnMobileRailToggle').addEventListener('click', () => {
          const open = document.body.dataset.mobRail !== 'open';
          document.body.dataset.mobRail = open ? 'open' : '';
          $('btnMobileRailToggle').setAttribute('aria-expanded', String(open));
        });
      }

      /* upload modal tabs & open market data URL generators (Stooq / SEC EDGAR) */
      document.querySelectorAll('[data-upload-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tab = btn.dataset.uploadTab;
          document.querySelectorAll('[data-upload-tab]').forEach((b) => {
            const on = b.dataset.uploadTab === tab;
            b.classList.toggle('active', on);
            b.setAttribute('aria-selected', String(on));
          });
          const f = $('uploadForm');
          const p = $('uploadPaneOpen');
          if (f) f.classList.toggle('hidden', tab !== 'file');
          if (p) p.classList.toggle('hidden', tab !== 'open');
        });
      });

      const syncStooqGen = () => {
        const tickerEl = $('stooqTicker');
        const tfEl = $('stooqInterval');
        const linkEl = $('stooqDownloadLink');
        const codeEl = $('stooqUrlPreview');
        if (!tickerEl || !linkEl || !codeEl) return;
        const url = W.files.buildStooqUrl(tickerEl.value, tfEl ? tfEl.value : 'd');
        codeEl.textContent = url || t('Enter a valid ticker (e.g. AAPL.US, 005930.KR)', '유효한 티커를 입력하세요 (예: AAPL.US, 005930.KR)');
        if (url) {
          linkEl.href = url;
          linkEl.classList.remove('hidden');
        } else {
          linkEl.removeAttribute('href');
          linkEl.classList.add('hidden');
        }
      };
      if ($('stooqTicker')) $('stooqTicker').addEventListener('input', syncStooqGen);
      if ($('stooqInterval')) $('stooqInterval').addEventListener('change', syncStooqGen);
      document.querySelectorAll('[data-stooq-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if ($('stooqTicker')) $('stooqTicker').value = btn.dataset.stooqPreset;
          syncStooqGen();
        });
      });

      const syncEdgarGen = () => {
        const cikEl = $('edgarCik');
        const linkEl = $('edgarDownloadLink');
        const codeEl = $('edgarUrlPreview');
        if (!cikEl || !linkEl || !codeEl) return;
        const url = W.files.buildEdgarCikUrl(cikEl.value);
        codeEl.textContent = url || t('Enter a numeric SEC CIK (up to 10 digits)', '숫자 CIK(최대 10자리)를 입력하세요');
        if (url) {
          linkEl.href = url;
          linkEl.classList.remove('hidden');
        } else {
          linkEl.removeAttribute('href');
          linkEl.classList.add('hidden');
        }
      };
      if ($('edgarCik')) $('edgarCik').addEventListener('input', syncEdgarGen);
      document.querySelectorAll('[data-edgar-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if ($('edgarCik')) $('edgarCik').value = btn.dataset.edgarPreset;
          syncEdgarGen();
        });
      });

      /* dialogs */
      document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const d = $(btn.dataset.closeDialog);
          if (d && d.close) d.close();
        });
      });
      document.querySelectorAll('dialog.wat-dialog').forEach((d) => {
        d.addEventListener('pointerdown', (e) => { if (e.target === d) d.close(); });
      });
      $('btnDriveFiles').addEventListener('click', async () => {
        const files = await store.exportBundleFiles();
        Object.keys(files).forEach((name, i) => setTimeout(() => W.files.download(name, JSON.stringify(files[name], null, 2) + '\n', 'application/json'), i * 250));
        this.toast('평문 JSON 세 파일을 이 브라우저에서 바로 내려받았어요.');
      });

      $('btnDownloadSampleCsv').addEventListener('click', () => {
        const sample = store.demoCharts[0];
        if (!sample) return;
        W.files.download('sample-daily-ohlcv.csv', W.files.toCSV(sample.series.daily.slice(0, 120)), 'text/csv;charset=utf-8');
        this.toast('샘플 CSV(120일봉)를 내려받았어요.');
      });

      $('btnDownloadSamplePack').addEventListener('click', () => {
        const pack = {
          format: 'wat-pack', version: 1, title: 'Sample pack (CC0 synthetic)',
          charts: store.demoCharts.map((c) => ({
            id: c.chartId, title: c.title, titleEn: c.titleEn, symbol: c.symbol, interval: 'daily', priceBasis: c.priceBasis,
            bars: c.series.daily.map((b) => ({ date: b.date, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v, benchmark: b.benchmark }))
          }))
        };
        W.files.download('sample.wat-pack.json', JSON.stringify(pack) + '\n', 'application/json');
        this.toast('샘플 팩(CC0 합성 차트 ' + pack.charts.length + '개)을 내려받았어요. 같은 형식으로 내 팩을 만들면 됩니다.');
      });

      $('uploadForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errEl = $('uploadErrorMsg');
        errEl.textContent = '';
        const file = $('uploadChartFile').files && $('uploadChartFile').files[0];
        if (!file) return;
        try {
          const res = await W.files.importFile(file, {
            title: $('uploadChartTitle').value,
            interval: $('uploadChartInterval').value,
            priceBasis: $('uploadChartBasis').value
          });
          replay.stopPlay();
          replay.endBlind60(true);
          let done;
          if (res.kind === 'fundamentals') {
            const count = store.setChartFundamentals(res.fundamentals, { source: res.source, entityName: res.entityName, cik: res.cik });
            done = t(
              'Mapped ' + count + ' SEC EDGAR quarters (' + res.entityName + ') onto the earnings strip.',
              'SEC EDGAR 분기 실적 ' + count + '개(' + res.entityName + ')를 현재 차트에 매핑했어요.'
            );
          } else if (res.kind === 'pack') {
            const base = store.undoStack.length;
            store.addLocalCharts(res.charts, '차트 팩 · ' + res.title);
            const skip = res.skipped.length ? ' ' + res.skipped.length + '개는 형식이 맞지 않아 건너뛰었어요 (#' + res.skipped[0].no + ': ' + res.skipped[0].reason + ').' : '';
            done = '프라이빗 팩 “' + res.title + '”의 차트 ' + res.charts.length + '개를 이 브라우저에 담았어요.' + skip;
            if (global.WATChat) global.WATChat.post({ role: 'bot', state: 'ok', kinds: ['chart'], base, text: done + ' 종목 메뉴 검색이나 아래 버튼으로 넘겨 보세요. 팩은 공개 사이트에 올라가지 않아요.' });
          } else {
            store.addLocalChart(res.chart);
            const dLen = res.chart.series.daily ? res.chart.series.daily.length : 0;
            const wLen = res.chart.series.weekly ? res.chart.series.weekly.length : 0;
            const fmtTag = res.meta && res.meta.label ? ' · ' + res.meta.label : '';
            done = t(
              'Loaded "' + res.chart.title + '"' + fmtTag + ' (' + (dLen ? dLen + 'D / ' : '') + wLen + 'W bars).',
              '내 차트 "' + res.chart.title + '"' + fmtTag + ' (' + (dLen ? '일봉 ' + dLen + ' · ' : '') + '주봉 ' + wLen + ')을(를) 열었어요.'
            );
          }
          if (res.kind !== 'fundamentals') global.WATChart.resetView();
          global.WATSandbox.recomputeAll();
          $('uploadDialog').close();
          $('uploadForm').reset();
          this.toast(done, res.kind === 'pack' ? { ms: 7000 } : null);
        } catch (err) {
          errEl.textContent = t('Import error: ', '가져오기 오류: ') + err.message;
        }
      });

      this.bindDragDrop();

      /* keyboard */
      document.addEventListener('keydown', (e) => {
        const t = e.target;
        const tag = (t && t.tagName) || '';
        const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable);
        const mod = e.metaKey || e.ctrlKey;
        if (mod && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          const chat = global.WATChat;
          const bar = chat && (chat.isOpen && chat.input2 ? chat.input2 : chat.input);
          if (!bar || e.shiftKey || (document.activeElement === bar && !bar.value)) { if (bar) bar.blur(); global.WATCustomizer.openCmdk(); } else chat.focus();
          return;
        }
        if (e.key === 'Escape' && t && (t.id === 'chatInput' || t.id === 'chatInput2')) { t.blur(); return; }
        if (typing || e.isComposing || $('cmdk') || document.querySelector('dialog[open]')) return;
        if (mod && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          if (e.shiftKey) this.redo(); else this.undo();
          return;
        }
        if (mod || e.altKey) return;
        const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        const blind60 = store.blind60Active();
        const tool = global.WATPanels.TOOLS.find((x) => x[2].length === 1 && x[2].toLowerCase() === k);
        if (k === 'Escape') {
          if (global.WATChart.tool !== 'cursor' || global.WATChart.measure) global.WATChart.setTool('cursor');
          else if ($('sym-menu')) $('sym-menu').remove();
          else if (this.ui.layer === 1) this.setLayer(0);
          else if (global.WATChat && global.WATChat.isOpen) global.WATChat.open(false, true);
        } else if (k === 'e') this.setLayer(this.ui.layer ? 0 : 1);
        else if (k === 'l') global.WATI18n && global.WATI18n.toggle();
        else if (k === 'r') { if (!blind60) replay.toggleReplay(); }
        else if (k === 'h') { if (!blind60) replay.toggleBlind(); }
        else if (k === 'w') this.setTimeframe('weekly');
        else if (k === 'd') this.setTimeframe('daily');
        else if (k === 'f') {
          if (!document.fullscreenElement) document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {});
          else document.exitFullscreen && document.exitFullscreen().catch(() => {});
        } else if (k === ' ') {
          if (tag === 'BUTTON' || blind60) return;
          e.preventDefault();
          replay.togglePlay();
        } else if (k === 'ArrowRight' || k === 'ArrowLeft') {
          if (!store.workspace.replayActive || blind60) return;
          e.preventDefault();
          replay.stepBar(k === 'ArrowRight' ? 1 : -1);
        } else if (k === 'b') this.trade('buy');
        else if (k === 'v') this.trade('sell50');
        else if (k === 'x') this.trade('close');
        else if (this.ui.layer === 1 && /^[1-4]$/.test(k)) global.WATCustomizer.applyPreset(Object.keys(global.WATLayout.PRESETS)[+k - 1]);
        else if (tool) global.WATChart.setTool(tool[0]);
      });

      store.subscribe((reason) => this.sync(reason));
    },

    /* ---- universal direct canvas drag & drop ---- */
    async handleDroppedFile(file) {
      if (!file) return;
      const store = global.WATStore;
      const replay = global.WATReplay;
      const W = global.WATModules;
      const name = String(file.name || '');
      const lower = name.toLowerCase();

      if (lower.endsWith('.csv')) {
        const res = await W.files.importFile(file, { interval: 'auto' });
        replay.stopPlay();
        replay.endBlind60(true);
        store.addLocalChart(res.chart);
        global.WATChart.resetView();
        global.WATSandbox.recomputeAll();
        const dLen = res.chart.series.daily ? res.chart.series.daily.length : 0;
        const wLen = res.chart.series.weekly ? res.chart.series.weekly.length : 0;
        const fmtTag = res.meta && res.meta.label ? res.meta.label : 'CSV';
        const skipNote = res.meta && res.meta.skipped ? ' · ' + res.meta.skipped + ' skipped' : '';
        this.toast(t(
          'Loaded "' + res.chart.title + '" (' + fmtTag + ' · ' + (dLen ? dLen + 'D / ' : '') + wLen + 'W' + skipNote + ')',
          '"' + res.chart.title + '" 불러옴 (' + fmtTag + ' · ' + (dLen ? '일봉 ' + dLen + ' / ' : '') + '주봉 ' + wLen + ')'
        ), { ms: 5500 });
        return;
      }

      if (!lower.endsWith('.json')) {
        throw new Error(t('Supported files: .csv, .json, .wat-pack.json, .wat.json, .wat-ind.json', '지원 형식: .csv, .json, .wat-pack.json, .wat.json, .wat-ind.json'));
      }

      const text = await W.files.read(file, 64 * 1024 * 1024);
      const parsed = JSON.parse(text);

      /* 0) SEC EDGAR XBRL companyfacts JSON (Public Domain quarterly EPS & Revenue YoY) */
      if (W.files.isEdgarCompanyFacts(parsed)) {
        const edgar = W.files.parseEdgarCompanyFacts(parsed);
        const count = store.setChartFundamentals(edgar.fundamentals, { source: edgar.source, entityName: edgar.entityName, cik: edgar.cik });
        await global.WATSandbox.recomputeAll();
        this.toast(t(
          'Mapped ' + count + ' SEC EDGAR quarters (' + edgar.entityName + ') onto the earnings strip.',
          'SEC EDGAR 분기 실적 ' + count + '개(' + edgar.entityName + ')를 현재 차트에 매핑했어요.'
        ), { ms: 6000 });
        return;
      }

      /* 1) Indicator pack (.wat-ind.json) */
      if (lower.endsWith('.wat-ind.json') || (parsed && !Array.isArray(parsed) && (parsed.format === 'wat-indicator-pack' || parsed.format === 'wat-indicators'))) {
        const added = global.WATSandbox.importPackText(text);
        await global.WATSandbox.recomputeAll();
        this.toast(t('Installed ' + added + ' script indicator(s) from ' + name, name + '에서 스크립트 지표 ' + added + '개를 설치했어요.'));
        return;
      }

      /* 2) Workspace backup (.wat.json) */
      if (parsed && !Array.isArray(parsed) && (parsed.format === 'wat-workspace' || (parsed.sha256 && parsed.workspace) || (parsed.workspace && parsed.scene))) {
        await store.restoreBackupObject(parsed, 'restore');
        await global.WATSandbox.recomputeAll();
        this.toast(t('Restored workspace backup: ' + name, '워크스페이스 백업을 복원했어요: ' + name));
        return;
      }

      /* 3) Scene patch / scene.wat.json */
      if (parsed && !Array.isArray(parsed) && (parsed.format === 'wat-scene' || (parsed.layout && parsed.style && !parsed.bars && !parsed.series))) {
        const res = global.WATCustomizer.applyPatch(parsed, 'Dropped ' + name);
        if (res && res.ok === false) throw new Error(res.error || 'Invalid scene.wat.json');
        this.toast(t('Applied scene from ' + name, name + ' 씬 설정을 적용했어요.'));
        return;
      }

      /* 4) Private chart pack (.wat-pack.json) */
      if (parsed && !Array.isArray(parsed) && parsed.format === 'wat-pack') {
        const pack = W.files.normalizePack(parsed);
        replay.stopPlay();
        replay.endBlind60(true);
        store.addLocalCharts(pack.charts, '차트 팩 · ' + pack.title);
        global.WATChart.resetView();
        global.WATSandbox.recomputeAll();
        this.toast(t(
          'Loaded pack "' + pack.title + '" (' + pack.charts.length + ' charts).',
          '프라이빗 팩 "' + pack.title + '" (차트 ' + pack.charts.length + '개)을 불러왔어요.'
        ), { ms: 6500 });
        return;
      }

      /* 5) Single chart JSON */
      const chart = W.files.normalizeChart(parsed, { title: name.replace(/\.[^.]+$/, ''), interval: 'auto' });
      replay.stopPlay();
      replay.endBlind60(true);
      store.addLocalChart(chart);
      global.WATChart.resetView();
      global.WATSandbox.recomputeAll();
      this.toast(t('Loaded chart "' + chart.title + '".', '차트 "' + chart.title + '"을(를) 불러왔어요.'));
    },

    bindDragDrop() {
      const overlay = $('dropOverlay');
      if (!overlay) return;
      let dragDepth = 0;
      const hasFiles = (e) => Boolean(e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files'));
      const hide = () => { dragDepth = 0; overlay.hidden = true; };

      window.addEventListener('dragenter', (e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        dragDepth += 1;
        overlay.hidden = false;
      });
      window.addEventListener('dragover', (e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        overlay.hidden = false;
      });
      window.addEventListener('dragleave', (e) => {
        if (!hasFiles(e)) return;
        dragDepth = Math.max(0, dragDepth - 1);
        if (dragDepth === 0) overlay.hidden = true;
      });
      window.addEventListener('drop', async (e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        hide();
        const files = Array.from((e.dataTransfer && e.dataTransfer.files) || []);
        for (const file of files) {
          try {
            await this.handleDroppedFile(file);
          } catch (err) {
            this.toast(t('Drop import failed: ', '파일 불러오기 실패: ') + (err && err.message ? err.message : String(err)), { ms: 6000 });
          }
        }
      });
      window.addEventListener('blur', hide);
    },

    /* ---- accurate external (third-party) request counter ---- */
    countExternalRequests() {
      if (location.protocol === 'file:') return { count: 0, cf: 0, hosts: [] };
      const hosts = new Set();
      let count = 0;
      let cf = 0;
      try {
        const entries = performance.getEntriesByType('resource') || [];
        for (let i = 0; i < entries.length; i++) {
          const name = entries[i] && entries[i].name;
          if (!name) continue;
          let u;
          try { u = new URL(name, location.href); } catch (e) { continue; }
          if (u.protocol !== 'http:' && u.protocol !== 'https:') continue;
          if (u.origin === location.origin) continue;
          if (u.hostname === 'static.cloudflareinsights.com' || u.hostname === 'cloudflareinsights.com') {
            cf += 1;
          } else {
            count += 1;
            hosts.add(u.hostname);
          }
        }
      } catch (e) { /* performance API unavailable */ }
      return { count, cf, hosts: Array.from(hosts) };
    },

    enhanceStatusPanel(inst) {
      if (!inst || !inst.el) return inst;
      const right = inst.el.querySelector('.st-right');
      if (!right) return inst;

      /* Locate the EXT REQ span & counter <b> inside status bar */
      let extSpan = null;
      let extVal = null;
      for (const child of Array.from(right.children)) {
        if (child.tagName === 'SPAN' && child.textContent && child.textContent.trim().startsWith('EXT REQ')) {
          extSpan = child;
          extVal = child.querySelector('b');
          break;
        }
      }

      const syncExt = () => {
        if (!extVal) return;
        const stats = this.countExternalRequests();
        extVal.textContent = stats.count === 0 && stats.cf > 0 ? '0 (+CF)' : String(stats.count);
        if (extSpan) {
          if (stats.count === 0 && stats.cf > 0) {
            extSpan.title = t(
              '0 external app requests (+' + stats.cf + ' Cloudflare Web Analytics beacon)',
              '앱 외부 요청 0건 (+Cloudflare Web Analytics 비콘 ' + stats.cf + '건)'
            );
          } else if (stats.count > 0) {
            extSpan.title = t(
              'External origin requests (' + stats.hosts.join(', ') + ')',
              '외부 오리진 요청 (' + stats.hosts.join(', ') + ')'
            );
          } else {
            extSpan.title = t(
              'External origin requests (0 before connect)',
              '이 페이지가 다른 오리진으로 보낸 요청 수 (연결 전에는 0)'
            );
          }
        }
      };

      /* Add /donate/ (Transparency) and /privacy/ (Privacy) links cleanly before llms.txt */
      const llmsLink = right.querySelector('a.st-link');
      const donateLink = document.createElement('a');
      donateLink.className = 'st-link';
      donateLink.href = '../donate/';
      donateLink.textContent = t('Transparency', '투명성');
      donateLink.title = t('Operating ledger & donations ($0 server cost)', '투명 운영 장부 · 후원');

      const privacyLink = document.createElement('a');
      privacyLink.className = 'st-link';
      privacyLink.href = '../privacy/';
      privacyLink.textContent = t('Privacy', '개인정보');
      privacyLink.title = t('Privacy Policy & Google Drive scope disclosure', '개인정보 처리방침 · Google Drive 권한 안내');

      if (llmsLink) {
        right.insertBefore(donateLink, llmsLink);
        right.insertBefore(privacyLink, llmsLink);
      } else {
        right.append(donateLink, privacyLink);
      }

      const origUpdate = inst.update;
      inst.update = (reason) => {
        if (origUpdate) origUpdate(reason);
        donateLink.textContent = t('Transparency', '투명성');
        privacyLink.textContent = t('Privacy', '개인정보');
        syncExt();
      };

      try {
        new PerformanceObserver(() => { setTimeout(syncExt, 0); }).observe({ type: 'resource', buffered: false });
      } catch (e) { /* count still refreshes on every update */ }
      setTimeout(syncExt, 0);
      return inst;
    },

    init() {
      const store = global.WATStore;
      try {
        const saved = JSON.parse(localStorage.getItem(UI_KEY) || 'null');
        if (saved && typeof saved === 'object') {
          this.ui.layer = saved.layer === 1 ? 1 : 0;
          if (typeof saved.tab === 'string') this.ui.tab = saved.tab;
          this.ui.side = saved.side === 'left' ? 'left' : 'right';
          this.ui.chat = saved.chat === 'off' ? 'off' : 'auto';
        }
      } catch (e) { /* storage unavailable: defaults */ }

      /* 1. synchronous first paint: scene tree → modules → chart, no storage in the way */
      const deep = location.hash.length > 1 || /[?&]theme=/.test(location.search);
      const deepFirst = deep && this.applyHash();
      const firstScene = store.scene;
      store.applyThemeDom();
      store.getMotionAnnotations(store.workspace.chartId);
      global.WATLayout.mount($('stage'), {
        create: (type, node) => {
          const inst = global.WATPanels.create(type, node);
          return type === 'status' ? this.enhanceStatusPanel(inst) : inst;
        },
        onLayout: () => { if (global.WATChart.canvas) global.WATChart.resize(true); },
        layer: () => this.ui.layer
      });
      $('shell').append(global.WATCustomizer.build());
      this.applyBench();
      global.WATLayout.render(store.scene);
      global.WATChart.init($('chartCanvas'));
      global.WATDrive.init();
      this.bindEvents();
      if (global.WATI18n) {
        global.WATI18n.applyDom();
        global.WATI18n.subscribe(() => {
          this.sync('lang');
          if (global.WATChart) {
            global.WATChart._legendKey = '';
            global.WATChart.requestDraw();
          }
        });
      }
      if (global.WATChat) global.WATChat.init();
      if (global.WATAiConnect) global.WATAiConnect.init();
      if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) {
        navigator.serviceWorker.register('../sw.js').catch(() => {});
      }
      this.sync('init');
      document.documentElement.dataset.ready = '1';
      this.bootMs = Math.round(performance.now());

      /* 2. background: IndexedDB hydration, then the sandboxed indicators */
      this.ready = store.hydrate().then(() => {
        store.hydrated = true;
        // A deep link that landed on a browser with nothing saved yet is kept too, so the skin is still there on the next plain visit.
        const again = deep && this.applyHash();
        if (again || (deepFirst && store.scene === firstScene)) store.emit('deeplink', 'hydrate');
        this.applyBench();
        global.WATChart.resetView();
        this.sync('hydrated');
        return global.WATSandbox.recomputeAll();
      }).catch(() => {
        store.hydrated = true;
        return global.WATSandbox.recomputeAll();
      });
    }
  };

  global.WATApp = App;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => App.init());
  } else {
    App.init();
  }
})(window);
