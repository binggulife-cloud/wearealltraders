(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const untrusted = text => ({ untrusted: true, text: String(text || '').slice(0, 160) });
  const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
  const includes = (...values) => value => values.includes(value);
  const color = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  const period = value => Number.isInteger(value) && inRange(value, 1, 400);
  const width = value => inRange(value, 0.5, 6);
  const boolean = value => typeof value === 'boolean';

  // Docking targets: every module under the header except the chart itself.
  const dockable = () => Object.keys(WATLayout.MODULES).filter(name => name !== 'chart');
  const dockValue = includes('left', 'right', 'top', 'bottom', true, false);
  const layoutTree = value => {
    try { WATLayout.normalize(value); return true; } catch { return false; }
  };

  const sceneFields = {
    // Four one-click whole-layout transformations of the 2-layer shell.
    preset: includes('zen', 'plate', 'terminal', 'studio'),
    // 0 = quiet chart, 1 = workbench. View state only; it is not part of Undo.
    layer: includes(0, 1),
    theme: includes('paper-classic', 'pirate-night', 'x-lights-out', 'x-dim'),
    barStyle: includes('ohlc', 'candle', 'hollow', 'line'),
    scale: includes('log', 'linear'),
    style: {
      plotBg: color, barUp: color, barDown: color, maShortColor: color, maLongColor: color,
      maShortPeriod: period, maLongPeriod: period, maShortWidth: width, maLongWidth: width,
      pivotColor: color, rsColor: color, sp500Color: color
    },
    panels: { volumeRatio: value => inRange(value, 8, 34), rsRatio: value => inRange(value, 0, 30),
      fundamentalsRatio: value => inRange(value, 0, 28) },
    overlays: { maShort: boolean, maLong: boolean, rs: boolean, sp500: boolean, pivot: boolean,
      volMa: boolean, grid: boolean, motionAnnotations: boolean },
    ui: {
      accent: color, font: includes('grotesk', 'mono', 'serif'), density: value => inRange(value, 0.8, 1.25),
      radius: value => inRange(value, 0, 10), grid: includes('off', 'dots', 'lines'), frame: includes('none', 'plate'),
      callouts: includes('off', 'quiet', 'full'), fund: includes('off', 'strip', 'panel'), watermark: boolean,
      axisWidth: value => inRange(value, 48, 96), layers: { author: boolean, user: boolean, ai: boolean }
    },
    card: { ratio: includes('9:16', '16:9', '1:1'), title: value => typeof value === 'string' && value.length <= 28, captions: boolean },
    // Module docking: { pad: 'right', watch: 'left', console: false }
    modules: value => record(value) && Object.keys(value).length > 0 &&
      Object.entries(value).every(([name, edge]) => dockable().includes(name) && dockValue(edge)),
    // A full scene tree: split and module nodes with exactly one chart.
    layout: layoutTree
  };

  function validPatch(value, fields) {
    return record(value) && Object.keys(value).length > 0 && Object.entries(value).every(([key, item]) => {
      if (!Object.hasOwn(fields, key)) return false;
      const rule = fields[key];
      return typeof rule === 'function' ? rule(item) : validPatch(item, rule);
    });
  }

  function blindActive() {
    return Boolean((WATStore.workspace.blindMode && !WATStore.workspace.revealed) ||
      (WATReplay.blind60 && !WATReplay.blind60.revealed));
  }

  function requireVisibleChart() {
    if (blindActive()) throw new Error('Finish the active blind session before using this tool.');
  }

  function chartState() {
    const state = WAT.getState();
    const scene = WATStore.scene;
    const display = { theme: scene.theme, barStyle: scene.barStyle, scale: scene.scale,
      panels: { volumeRatio: scene.panels.volumeRatio, rsRatio: scene.panels.rsRatio,
        fundamentalsRatio: scene.panels.fundamentalsRatio },
      preset: scene.preset, layer: WATApp.ui.layer, modules: WATLayout.list(scene.layout),
      ui: { font: scene.ui.font, accent: scene.ui.accent, frame: scene.ui.frame, callouts: scene.ui.callouts,
        fund: scene.ui.fund, grid: scene.ui.grid } };
    const replay = { tf: state.tf, bar: state.bar, replayActive: state.replayActive, playing: state.playing };
    if (blindActive()) return { ...replay, blind: true, display };
    const annotations = WATStore.getMotionAnnotations(state.chartId)
      .filter(note => note.tier === 'user' || note.tier === 'ai')
      .filter(note => !state.replayActive || (note._rawBar && note.barIndex <= state.bar))
      .slice(-30)
      .map(note => ({ label: untrusted(note.label), memo: untrusted(note.sub) }));
    return { ...replay, blind: false, chartId: untrusted(state.chartId), title: untrusted(WATStore.getActiveChart().title),
      date: state.date, viewport: state.viewport, stateRevision: state.stateRevision, display, annotations };
  }

  const handlers = {
    get_chart_state: chartState,
    async apply_scene_patch({ patch }) {
      if (!validPatch(patch, sceneFields)) throw new Error('Invalid declarative scene patch.');
      await WAT.applyPatch(patch);
      return chartState();
    },
    async add_motion_annotation({ bar, text, type = 'callout', price }) {
      requireVisibleChart();
      const state = WAT.getState();
      const bars = WATStore.getActiveBars();
      if (!Number.isInteger(bar) || bar < 0 || bar > state.bar || !bars[bar] ||
          typeof text !== 'string' || !text.trim() || text.length > 50 ||
          !['callout', 'arrow'].includes(type) || (price !== undefined && (!Number.isFinite(price) || price <= 0))) {
        throw new Error('Choose an available bar, a label of up to 50 characters and an optional positive price.');
      }
      const note = await WAT.addAnnotation({ date: bars[bar].date, text, type, tier: 'ai', price });
      return { bar, type, label: untrusted(note.label), stateRevision: WAT.getState().stateRevision };
    },
    step_replay({ delta }) {
      requireVisibleChart();
      if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 100) {
        throw new Error('Replay delta must be a nonzero integer between -100 and 100.');
      }
      const state = WAT.getState();
      const bars = WATStore.getActiveBars();
      if (!bars.length) throw new Error('No bars are available.');
      const start = state.replayActive ? state.bar : WATReplay.findDecisionBar(WATStore.getActiveChart(), bars);
      const lastBar = bars.length - 1;
      const target = Math.min(lastBar, Math.max(Math.min(10, lastBar), start + delta));
      if (state.replayActive && target === state.bar) return chartState();
      WATStore.pushUndo('MCP 리플레이 이동');
      WATReplay.stopPlay();
      WAT.seek(target);
      return chartState();
    },
    async undo_patch() {
      requireVisibleChart();
      const undone = await WAT.undoPatch();
      return { undone, state: chartState() };
    }
  };

  let connection = null;
  const t = (en, ko) => (window.WATI18n ? window.WATI18n.t(en, ko) : en);

  function showStatus(message, connected = false, error = false) {
    const status = $('mcpStatus');
    if (status) {
      status.textContent = message;
      status.className = 'status-line' + (error ? ' err' : connected ? ' ok' : '');
    }
    const mcpLabel = $('mcpLabel');
    if (mcpLabel) mcpLabel.textContent = connected ? t('MCP · Linked', 'MCP · 연결됨') : 'MCP';
    const mcpOpen = $('btnMcpOpen');
    if (mcpOpen) mcpOpen.dataset.linked = String(connected);
    if ($('btnMcpConnect')) $('btnMcpConnect').disabled = Boolean(connection);
    if ($('btnMcpDisconnect')) $('btnMcpDisconnect').disabled = !connection;
    if ($('mcpPort')) $('mcpPort').disabled = Boolean(connection);
    if ($('mcpCode')) $('mcpCode').disabled = Boolean(connection);
    if (window.WATAiConnect && window.WATAiConnect.syncUi) window.WATAiConnect.syncUi();
  }

  window.WATMcp = {
    isLinked: () => Boolean(connection && connection.token)
  };

  function closeConnection(current, message, error = false) {
    if (connection !== current) return;
    connection = null;
    current.token = null;
    clearTimeout(current.timer);
    current.socket.close();
    showStatus(message, false, error);
  }

  async function handleCommand(current, message) {
    const { socket, token } = current;
    const { id, tool, args } = message;
    if (!token || message.token !== token || typeof id !== 'string' ||
        !Object.hasOwn(handlers, tool) || !record(args)) {
      closeConnection(current, '브리지 메시지를 검증할 수 없어요.', true);
      return;
    }
    if (current.busy) {
      closeConnection(current, '브리지에서 여러 명령을 동시에 보냈어요.', true);
      return;
    }
    current.busy = true;
    const reply = { type: 'result', id, token };
    try {
      await WATApp.ready;
      if (connection !== current) return;
      reply.data = await handlers[tool](args);
      reply.ok = true;
    } catch (error) {
      reply.ok = false;
      reply.error = untrusted(error.message);
    } finally {
      current.busy = false;
    }
    if (connection === current && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(reply));
  }

  function connect(event) {
    event.preventDefault();
    if (connection) return;
    const port = $('mcpPort').valueAsNumber;
    const code = $('mcpCode').value.trim().toUpperCase();
    if (!Number.isInteger(port) || port < 1 || port > 65535 || !/^WAT-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code)) {
      showStatus('터미널에 표시된 포트와 페어링 코드를 확인해 주세요.', false, true);
      return;
    }
    $('mcpCode').value = '';
    let socket;
    try {
      socket = new WebSocket('ws://127.0.0.1:' + port + '/wat');
    } catch {
      showStatus('브리지에 연결할 수 없어요. 브라우저의 루프백 권한을 확인해 주세요.', false, true);
      return;
    }
    const current = { socket, token: null, busy: false, timer: null };
    const failed = '브리지 연결에 실패했어요. 포트와 브라우저의 루프백 권한을 확인해 주세요.';
    connection = current;
    showStatus('로컬 브리지에 연결하는 중…');
    current.timer = setTimeout(() => closeConnection(current, failed, true), 20000);
    socket.addEventListener('open', () => {
      if (connection === current) socket.send(JSON.stringify({ type: 'pair', code }));
    }, { once: true });
    socket.addEventListener('error', () => closeConnection(current, failed, true));
    socket.addEventListener('close', () => closeConnection(current, current.token ? '연결이 종료됐어요.' : failed, !current.token));
    socket.addEventListener('message', event => {
      if (connection !== current) return;
      let msg;
      try { msg = JSON.parse(event.data); } catch { closeConnection(current, failed, true); return; }
      if (!record(msg)) return closeConnection(current, failed, true);
      if (!current.token && msg.type === 'paired' && /^[A-Za-z0-9_-]{43}$/.test(msg.token)) {
        clearTimeout(current.timer);
        current.token = msg.token;
        return showStatus('이 탭이 로컬 MCP에 연결됐어요.', true);
      }
      if (!current.token && msg.type === 'pair_error') {
        return closeConnection(current, msg.error === 'INVALID_CODE'
          ? '페어링 코드가 일치하지 않아요.'
          : '코드를 사용할 수 없어요. 터미널에서 브리지를 다시 실행해 주세요.', true);
      }
      if (msg.type === 'call') return void handleCommand(current, msg);
      closeConnection(current, failed, true);
    });
  }

  if ($('btnMcpOpen')) $('btnMcpOpen').addEventListener('click', () => { if (!$('mcpDialog').open) $('mcpDialog').showModal(); });
  if ($('mcpForm')) $('mcpForm').addEventListener('submit', connect);
  if ($('btnMcpDisconnect')) $('btnMcpDisconnect').addEventListener('click', () => {
    if (connection) closeConnection(connection, t('Disconnected. Restart the bridge to reconnect.', '연결을 끊었어요. 다시 연결하려면 브리지를 재실행하세요.'));
  });
  window.addEventListener('pagehide', () => {
    if (connection) closeConnection(connection, t('Connection closed.', '연결이 종료됐어요.'));
  });
})();
