/* ==========================================================================
   We Are All Traders — window.WAT v1 Agent Bridge
   ========================================================================== */
(function (global) {
  'use strict';

  const ok = (data) => Promise.resolve({ ok: true, data });
  const fail = (code, message) => Promise.resolve({ ok: false, error: { code, message } });

  function getStateSnapshot() {
    const store = global.WATStore;
    const chart = store.getActiveChart();
    const bars = store.getActiveBars();
    const ws = store.workspace;
    const idx = ws.replayActive ? Math.floor(ws.replayBar) : bars.length - 1;
    const curPrice = bars[idx] ? bars[idx].c : null;
    return {
      releaseId: chart.releaseId || 'synthetic-v1',
      chartId: chart.chartId,
      tf: ws.tf,
      bar: idx,
      date: bars[idx] ? bars[idx].date : null,
      sessionDate: bars[idx] ? bars[idx].date : null,
      play: ws.replayActive,
      replayActive: ws.replayActive,
      playing: Boolean(global.WATReplay && global.WATReplay.isPlaying),
      blind: Boolean(ws.blindMode && !ws.revealed),
      speed: ws.replaySpeed,
      storage: store.storageEngine,
      viewport: { start: global.WATChart.viewStart, end: global.WATChart.viewEnd },
      trade: store.getPositionSummary(chart.chartId, curPrice),
      annotations: store.getMotionAnnotations(chart.chartId).length,
      preset: store.scene.preset,
      layer: global.WATApp ? global.WATApp.ui.layer : 0,
      modules: global.WATLayout.list(store.scene.layout),
      stateRevision: store.stateRevision
    };
  }

  global.WAT = Object.freeze({
    version: '1.0.0',
    capabilities: [
      'getState', 'listCharts', 'loadChart', 'setTimeframe', 'seek', 'setPlay',
      'play', 'pause', 'addAnnotation', 'addOverlay', 'clearOverlays',
      'exportChartJSON', 'exportData', 'exportBackup', 'getScene',
      'applyPatch', 'undoPatch', 'undo', 'listIndicators', 'upsertIndicator',
      'getDriveStatus', 'exportBundleFiles',
      'setLayer', 'applyPreset', 'dockModule', 'undockModule', 'getLayout'
    ],

    getState() {
      return getStateSnapshot();
    },

    listCharts() {
      return global.WATStore.charts.map(c => ({
        id: c.chartId,
        title: c.title,
        source: c.sourceId || 'synthetic-v1',
        intervals: Object.keys(c.series || {})
      }));
    },

    loadChart(idOrParams, tfArg) {
      const id = typeof idOrParams === 'string' ? idOrParams : (idOrParams && idOrParams.chartId);
      const tf = typeof idOrParams === 'string' ? tfArg : (idOrParams && idOrParams.tf);
      if (!id || !global.WATStore.chartsById[id]) {
        throw new Error('Unknown chartId: ' + id);
      }
      global.WATApp.selectChart(id);
      if (tf === 'daily' || tf === 'weekly') global.WATApp.setTimeframe(tf);
      return getStateSnapshot();
    },

    setTimeframe(tfOrParams) {
      const tf = typeof tfOrParams === 'string' ? tfOrParams : (tfOrParams && tfOrParams.tf);
      if (tf !== 'daily' && tf !== 'weekly') return fail('UNSUPPORTED_TIMEFRAME', 'tf must be daily or weekly');
      global.WATApp.setTimeframe(tf);
      return ok(getStateSnapshot());
    },

    seek(idxOrParams) {
      const bars = global.WATStore.getActiveBars();
      let target = typeof idxOrParams === 'number' ? idxOrParams : (idxOrParams && idxOrParams.bar);
      if (idxOrParams && typeof idxOrParams === 'object' && idxOrParams.sessionDate) {
        target = bars.findIndex(b => b.date === idxOrParams.sessionDate);
      }
      target = Math.max(0, Math.min(bars.length - 1, Math.round(Number(target) || 0)));
      global.WATStore.workspace.replayActive = true;
      global.WATStore.workspace.replayBar = target;
      global.WATChart.ensureBarVisible(target);
      global.WATStore.emit('replay-seek');
      return getStateSnapshot();
    },

    setPlay(on) {
      global.WATReplay.toggleReplay(Boolean(on));
      global.WATReplay.stopPlay();
      return getStateSnapshot();
    },

    play(params) {
      if (params && params.speed) global.WATStore.workspace.replaySpeed = Number(params.speed) || 1;
      global.WATReplay.startPlay();
      return ok(getStateSnapshot());
    },

    pause() {
      global.WATReplay.stopPlay();
      return ok(getStateSnapshot());
    },

    addAnnotation(noteInput) {
      const note = typeof noteInput === 'string' ? { text: noteInput } : (noteInput || {});
      const store = global.WATStore;
      const bars = store.getActiveBars();
      const idx = note.date
        ? Math.max(0, bars.findIndex(b => b.date >= note.date))
        : (store.workspace.replayActive ? Math.floor(store.workspace.replayBar) : bars.length - 1);
      const item = {
        id: 'ann-api-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        type: ['callout', 'arrow', 'zone'].includes(note.type) ? note.type : 'callout',
        tier: ['author', 'user', 'ai'].includes(note.tier) ? note.tier : 'user',
        _rawBar: true,
        tf: store.workspace.tf,
        startBar: Math.max(0, idx - 2),
        endBar: Math.min(bars.length - 1, idx + 12),
        peakBar: idx,
        barIndex: idx,
        price: note.price != null ? Number(note.price) : (bars[idx] ? bars[idx].h : null),
        label: String(note.label || note.text || '메모').slice(0, 50),
        sub: String(note.sub || (bars[idx] ? bars[idx].date : '')).slice(0, 80)
      };
      store.pushUndo('주석 추가');
      store.getMotionAnnotations().push(item);
      store.emit('motion-annotations');
      return Promise.resolve(item);
    },

    addOverlay(params) {
      if (!params || !Array.isArray(params.markers)) return fail('INVALID_INPUT', 'markers array required');
      const reqId = params.requestId || ('ov-' + Date.now());
      const sanitized = params.markers.slice(0, 100).map(m => ({
        sessionDate: String(m.sessionDate || ''),
        price: Number(m.price || 0),
        tag: String(m.tag || '').slice(0, 60),
        text: String(m.text || '').slice(0, 500)
      }));
      global.WATChart.sessionOverlays.push({
        requestId: reqId,
        chartId: global.WATStore.workspace.chartId,
        markers: sanitized
      });
      global.WATChart.requestDraw();
      return ok({ layerId: reqId, count: sanitized.length });
    },

    clearOverlays() {
      global.WATChart.sessionOverlays = [];
      global.WATChart.requestDraw();
      return ok({ cleared: true });
    },

    // During replay every series, tag and quarter is cut at the cursor session date:
    // the inactive timeframe and the metadata may not carry the future either.
    exportChartJSON() {
      const store = global.WATStore;
      const chart = JSON.parse(JSON.stringify(store.getActiveChart()));
      const cut = store.cutoff();
      if (cut.active) {
        Object.keys(chart.series || {}).forEach(tf => {
          chart.series[tf] = chart.series[tf].filter(row => row.date <= cut.date);
        });
        if (Array.isArray(chart.annotations)) chart.annotations = chart.annotations.filter(a => !a.knownAt || a.knownAt <= cut.date);
        if (Array.isArray(chart.fundamentals)) chart.fundamentals = chart.fundamentals.filter(q => q.date <= cut.date);
        delete chart.defaultMotionAnnotations;
        delete chart.summary;
      }
      return chart;
    },

    exportData(params) {
      const opts = params || {};
      const store = global.WATStore;
      const chart = store.getActiveChart();
      const bars = store.getActiveBars();
      const maxBar = store.workspace.replayActive ? Math.floor(store.workspace.replayBar) : bars.length - 1;
      const limit = Math.min(1000, Math.max(1, Number(opts.limit) || 200));
      const rows = bars.slice(0, maxBar + 1).slice(0, limit).map((b, i) => ({
        bar: i,
        sessionDate: b.date,
        o: b.o != null ? b.o.toFixed(2) : null,
        h: b.h.toFixed(2),
        l: b.l.toFixed(2),
        c: b.c.toFixed(2),
        v: b.v != null ? String(b.v) : null,
        rs: b.rs != null ? b.rs.toFixed(2) : null
      }));
      return ok({
        schemaVersion: 1,
        releaseId: chart.releaseId || 'synthetic-v1',
        chartId: chart.chartId,
        tf: store.workspace.tf,
        rows,
        nextCursor: null
      });
    },

    exportBackup() {
      return global.WATStore.exportBackup();
    },

    getScene() {
      return JSON.parse(JSON.stringify(global.WATStore.scene));
    },

    applyPatch(patchOrStr) {
      try {
        global.WATCustomizer.applyValidatedPatch(patchOrStr, 'window.WAT.applyPatch');
        return Promise.resolve(this.getScene());
      } catch (err) {
        return Promise.reject(err);
      }
    },

    undoPatch() {
      const undone = global.WATStore.undo();
      if (undone && global.WATSandbox) global.WATSandbox.recomputeAll();
      return Promise.resolve(Boolean(undone));
    },

    undo() {
      const undone = global.WATStore.undo();
      if (!undone) return fail('OUT_OF_RANGE', '실행 취소할 이력이 없습니다.');
      if (global.WATSandbox) global.WATSandbox.recomputeAll();
      return ok({ undone, stateRevision: global.WATStore.stateRevision });
    },

    listIndicators() {
      return JSON.parse(JSON.stringify(global.WATStore.indicators.items));
    },

    async upsertIndicator(ind) {
      if (!ind || !ind.id || !ind.name || !ind.code) throw new Error('Invalid indicator payload');
      const store = global.WATStore;
      store.pushUndo('지표 업서트');
      const item = {
        id: String(ind.id).slice(0, 48),
        name: String(ind.name).slice(0, 65),
        enabled: ind.enabled !== false,
        params: ind.params || {},
        author: 'API',
        description: String(ind.description || '').slice(0, 160),
        code: String(ind.code)
      };
      const ex = store.indicators.items.findIndex(x => x.id === item.id);
      if (ex >= 0) store.indicators.items[ex] = item;
      else store.indicators.items.push(item);
      store.emit('indicators');
      await global.WATSandbox.recomputeAll();
      return this.getScene();
    },

    getDriveStatus() {
      return global.WATDrive ? global.WATDrive.status() : { connected: false, provider: null, auto: false, lastSync: null, folderId: null, localFolder: null };
    },

    exportBundleFiles() {
      return global.WATStore.exportBundleFiles();
    },

    // ---- 2-layer shell: Layer 0 quiet chart, Layer 1 workbench ----
    setLayer(layer) {
      global.WATApp.setLayer(layer ? 1 : 0);
      return getStateSnapshot();
    },

    applyPreset(name) {
      if (!global.WATLayout.PRESETS[name]) return Promise.reject(new Error('preset must be zen, plate, terminal or studio'));
      return this.applyPatch({ preset: name });
    },

    dockModule(name, edge) {
      return this.applyPatch({ modules: { [name]: edge || true } });
    },

    undockModule(name) {
      return this.applyPatch({ modules: { [name]: false } });
    },

    getLayout() {
      return JSON.parse(JSON.stringify(global.WATStore.scene.layout));
    }
  });
})(window);
