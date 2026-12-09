/* ==========================================================================
   We Are All Traders — Canonical State, Undo/Redo, IndexedDB, SHA-256 Backup
   & 3-File BYOS StorageAdapter (scene / indicators / workspace .wat.json)
   ========================================================================== */
(function (global) {
  'use strict';
  global.WATModules = global.WATModules || {};
  const W = global.WATModules;

  const FILES = Object.freeze(['scene.wat.json', 'indicators.wat.json', 'workspace.wat.json']);
  const MAX_BYTES = 100 * 1024 * 1024;
  const DB_NAME = 'WATStudioDB_v3';
  const DB_STORE = 'documents';
  const LS_KEY = 'wat_studio_v3';
  // Local charts and private packs live under their own IndexedDB key and are rewritten only when
  // the (copy-on-write) map changes, so a large pack is not re-saved on every style tweak or replay tick.
  const CHARTS_KEY = 'local-charts.wat.json';

  // Synthetic quarterly fundamentals (14~15 quarters) & author motion annotations (enriched in-memory on CC0 demos)
  const DEMO_EXTRAS = {
    'SYN-001': {
      pattern: 'Cup with Handle (다년 1·2차 베이스)',
      summary: '1차 바닥 돌파 후 2차 컵앤핸들 수축·피벗 돌파, 실적 가속과 클라이맥스까지 190주 서사',
      fundamentals: [
        { quarter: '21Q1', date: '2021-03-31', eps: 0.14, epsYoY: 8,  salesM: 142, salesYoY: 11 },
        { quarter: '21Q2', date: '2021-06-30', eps: 0.17, epsYoY: 12, salesM: 158, salesYoY: 14 },
        { quarter: '21Q3', date: '2021-09-30', eps: 0.21, epsYoY: 19, salesM: 176, salesYoY: 18 },
        { quarter: '21Q4', date: '2021-12-31', eps: 0.27, epsYoY: 28, salesM: 198, salesYoY: 23 },
        { quarter: '22Q1', date: '2022-03-31', eps: 0.34, epsYoY: 36, salesM: 224, salesYoY: 27 },
        { quarter: '22Q2', date: '2022-06-30', eps: 0.39, epsYoY: 31, salesM: 249, salesYoY: 25 },
        { quarter: '22Q3', date: '2022-09-30', eps: 0.42, epsYoY: 22, salesM: 271, salesYoY: 20 },
        { quarter: '22Q4', date: '2022-12-31', eps: 0.47, epsYoY: 26, salesM: 298, salesYoY: 22 },
        { quarter: '23Q1', date: '2023-03-31', eps: 0.56, epsYoY: 38, salesM: 336, salesYoY: 29 },
        { quarter: '23Q2', date: '2023-06-30', eps: 0.74, epsYoY: 54, salesM: 394, salesYoY: 38 },
        { quarter: '23Q3', date: '2023-09-30', eps: 0.96, epsYoY: 71, salesM: 462, salesYoY: 49 },
        { quarter: '23Q4', date: '2023-12-31', eps: 1.24, epsYoY: 88, salesM: 548, salesYoY: 61 },
        { quarter: '24Q1', date: '2024-03-31', eps: 1.56, epsYoY: 102, salesM: 642, salesYoY: 72 },
        { quarter: '24Q2', date: '2024-06-30', eps: 1.72, epsYoY: 84, salesM: 710, salesYoY: 58 },
        { quarter: '24Q3', date: '2024-08-23', eps: 1.65, epsYoY: 46, salesM: 728, salesYoY: 34 }
      ],
      defaultMotionAnnotations: [
        { id: 'ma-100', type: 'zone', tier: 'author', startBar: 80, endBar: 122, peakBar: 118, priceTop: 74.1, priceBottom: 49.0, label: '2차 컵 & 핸들 베이스', sub: '핸들 구간 거래량 건조 · 변동성 수축' },
        { id: 'ma-101', type: 'callout', tier: 'author', startBar: 122, endBar: 152, peakBar: 124, barIndex: 124, price: 74.1, label: '피벗 $74.10 돌파!', sub: '기관 거래량 2.2x 급증 · RS 신고가' },
        { id: 'ma-102', type: 'arrow', tier: 'author', startBar: 156, endBar: 185, peakBar: 172, barIndex: 172, price: 162.0, label: '클라이맥스 가속 구간', sub: 'EPS +102% 정점 · 분배 거래량 주의' },
        { id: 'cap-101', type: 'caption', tier: 'author', startBar: 62, endBar: 104, label: '먼저, 오래 쉬어 간 자리.' },
        { id: 'cap-102', type: 'caption', tier: 'author', startBar: 122, endBar: 150, label: '거래량이 붙은 주에 문이 열렸다.' },
        { id: 'cap-103', type: 'caption', tier: 'author', startBar: 160, endBar: 189, label: '누구나 열어 볼 수 있는 차트.' }
      ]
    },
    'SYN-002': {
      pattern: 'High-Volatility Base Breakout (190주)',
      summary: '1차 상승 후 깊은 흔들기(Shakeout)와 40주선 회복, 강력한 2차 돌파 및 추세 가속',
      fundamentals: [
        { quarter: '21Q1', date: '2021-03-31', eps: 0.09, epsYoY: 6,  salesM: 94,  salesYoY: 12 },
        { quarter: '21Q2', date: '2021-06-30', eps: 0.12, epsYoY: 15, salesM: 109, salesYoY: 17 },
        { quarter: '21Q3', date: '2021-09-30', eps: 0.16, epsYoY: 22, salesM: 126, salesYoY: 21 },
        { quarter: '21Q4', date: '2021-12-31', eps: 0.22, epsYoY: 31, salesM: 148, salesYoY: 28 },
        { quarter: '22Q1', date: '2022-03-31', eps: 0.29, epsYoY: 42, salesM: 174, salesYoY: 34 },
        { quarter: '22Q2', date: '2022-06-30', eps: 0.31, epsYoY: 24, salesM: 192, salesYoY: 26 },
        { quarter: '22Q3', date: '2022-09-30', eps: 0.34, epsYoY: 18, salesM: 210, salesYoY: 20 },
        { quarter: '22Q4', date: '2022-12-31', eps: 0.41, epsYoY: 29, salesM: 238, salesYoY: 27 },
        { quarter: '23Q1', date: '2023-03-31', eps: 0.52, epsYoY: 46, salesM: 276, salesYoY: 36 },
        { quarter: '23Q2', date: '2023-06-30', eps: 0.69, epsYoY: 68, salesM: 328, salesYoY: 48 },
        { quarter: '23Q3', date: '2023-09-30', eps: 0.89, epsYoY: 84, salesM: 392, salesYoY: 59 },
        { quarter: '23Q4', date: '2023-12-31', eps: 1.14, epsYoY: 96, salesM: 464, salesYoY: 67 },
        { quarter: '24Q1', date: '2024-03-31', eps: 1.38, epsYoY: 91, salesM: 530, salesYoY: 62 },
        { quarter: '24Q2', date: '2024-06-30', eps: 1.49, epsYoY: 68, salesM: 582, salesYoY: 47 },
        { quarter: '24Q3', date: '2024-08-23', eps: 1.42, epsYoY: 38, salesM: 596, salesYoY: 29 }
      ],
      defaultMotionAnnotations: [
        { id: 'ma-201', type: 'zone', tier: 'author', startBar: 74, endBar: 120, peakBar: 116, priceTop: 63.0, priceBottom: 37.5, label: '고변동성 베이스 소화', sub: '다중 흔들기 완료 · 우측 타이트닝' },
        { id: 'ma-202', type: 'callout', tier: 'author', startBar: 119, endBar: 148, peakBar: 121, barIndex: 121, price: 62.93, label: '피벗 $62.93 돌파', sub: 'RS 선행 신고가 · 거래량 폭증' },
        { id: 'cap-201', type: 'caption', tier: 'author', startBar: 58, endBar: 100, label: '크게 흔들린 자리, 조용해진 몇 주.' },
        { id: 'cap-202', type: 'caption', tier: 'author', startBar: 119, endBar: 148, label: '천장을 넘긴 주, 거래량이 답했다.' },
        { id: 'cap-203', type: 'caption', tier: 'author', startBar: 160, endBar: 189, label: '누구나 열어 볼 수 있는 차트.' }
      ]
    },
    'SYN-003': {
      pattern: 'IPO Base Acceleration (175주)',
      summary: '상장 초기 매물 소화와 1차 상승 이후 타이트한 2차 베이스 돌파 및 세 자릿수 실적 가속',
      fundamentals: [
        { quarter: '21Q2', date: '2021-06-30', eps: 0.06, epsYoY: 22, salesM: 68,  salesYoY: 35 },
        { quarter: '21Q3', date: '2021-09-30', eps: 0.09, epsYoY: 31, salesM: 82,  salesYoY: 41 },
        { quarter: '21Q4', date: '2021-12-31', eps: 0.13, epsYoY: 39, salesM: 98,  salesYoY: 48 },
        { quarter: '22Q1', date: '2022-03-31', eps: 0.18, epsYoY: 45, salesM: 118, salesYoY: 52 },
        { quarter: '22Q2', date: '2022-06-30', eps: 0.22, epsYoY: 38, salesM: 136, salesYoY: 44 },
        { quarter: '22Q3', date: '2022-09-30', eps: 0.26, epsYoY: 34, salesM: 158, salesYoY: 40 },
        { quarter: '22Q4', date: '2022-12-31', eps: 0.34, epsYoY: 49, salesM: 186, salesYoY: 49 },
        { quarter: '23Q1', date: '2023-03-31', eps: 0.45, epsYoY: 66, salesM: 224, salesYoY: 59 },
        { quarter: '23Q2', date: '2023-06-30', eps: 0.62, epsYoY: 92, salesM: 278, salesYoY: 74 },
        { quarter: '23Q3', date: '2023-09-30', eps: 0.88, epsYoY: 118, salesM: 346, salesYoY: 88 },
        { quarter: '23Q4', date: '2023-12-31', eps: 1.18, epsYoY: 142, salesM: 428, salesYoY: 96 },
        { quarter: '24Q1', date: '2024-03-31', eps: 1.52, epsYoY: 134, salesM: 512, salesYoY: 89 },
        { quarter: '24Q2', date: '2024-06-30', eps: 1.71, epsYoY: 98, salesM: 576, salesYoY: 68 },
        { quarter: '24Q3', date: '2024-08-23', eps: 1.66, epsYoY: 61, salesM: 604, salesYoY: 46 }
      ],
      defaultMotionAnnotations: [
        { id: 'ma-301', type: 'zone', tier: 'author', startBar: 68, endBar: 106, peakBar: 103, priceTop: 64.76, priceBottom: 50.5, label: 'IPO 2차 타이트 베이스', sub: '좁은 종가 밀집 · 기관 매집' },
        { id: 'ma-302', type: 'callout', tier: 'author', startBar: 106, endBar: 138, peakBar: 108, barIndex: 108, price: 64.76, label: '피벗 $64.76 돌파', sub: 'EPS +142% · 매출 +96% YoY 가속' },
        { id: 'cap-301', type: 'caption', tier: 'author', startBar: 44, endBar: 90, label: '상장 뒤 첫 쉼표.' },
        { id: 'cap-302', type: 'caption', tier: 'author', startBar: 106, endBar: 136, label: '좁아진 종가, 그리고 문.' },
        { id: 'cap-303', type: 'caption', tier: 'author', startBar: 146, endBar: 174, label: '누구나 열어 볼 수 있는 차트.' }
      ]
    }
  };

  // Fable 5.2 design tokens: ink black / O'Neil paper. Keys are the renderer contract.
  const THEME_PALETTES = {
    'paper-classic': {
      plotBg: '#FAF7EE', frame: '#3B1C12',
      gridMajor: 'rgba(59,28,18,0.26)', gridMinor: 'rgba(59,28,18,0.10)',
      axis: '#261A14', axisMuted: '#6B6156',
      barUp: '#181512', barDown: '#C42B2B',
      volUp: 'rgba(24,21,18,0.40)', volDown: 'rgba(196,43,43,0.55)', volMa: '#8A5A2B',
      maShort: '#C2611A', maLong: '#2A2420', rs: '#1D4ED8', sp500: '#8A8174', pivot: '#106C5D',
      tradeBuy: '#047857', tradeSell: '#B91C1C',
      noteAuthor: '#106C5D', noteUser: '#1E40AF', noteAi: '#6D28D9',
      maskBg: 'rgba(233,227,212,0.90)', maskHatch: 'rgba(59,28,18,0.08)',
      crosshair: 'rgba(27,23,20,0.55)', tooltipBg: '#1B1714', tooltipText: '#FAF7EE',
      amber: '#B4730A', ink: '#1B1714', mute: '#7B7163'
    },
    'pirate-night': {
      plotBg: '#090B0E', frame: '#4A4843',
      gridMajor: 'rgba(236,231,219,0.115)', gridMinor: 'rgba(236,231,219,0.07)',
      axis: '#DAD5C9', axisMuted: '#8A867C',
      barUp: '#E8E3D7', barDown: '#F0503C',
      volUp: 'rgba(232,227,215,0.26)', volDown: 'rgba(240,80,60,0.50)', volMa: '#B8823A',
      maShort: '#FF8A5C', maLong: '#96928A', rs: '#6EA8FF', sp500: '#6F6B63', pivot: '#2DD4BF',
      tradeBuy: '#34D399', tradeSell: '#FDA4AF',
      noteAuthor: '#2DD4BF', noteUser: '#93C5FD', noteAi: '#C084FC',
      maskBg: 'rgba(9,11,14,0.88)', maskHatch: 'rgba(236,231,219,0.08)',
      crosshair: 'rgba(236,231,219,0.50)', tooltipBg: '#ECE7DB', tooltipText: '#0A0A0B',
      amber: '#FFB224', ink: '#ECE7DB', mute: '#7C786F'
    },
    // X (x.com) benchmark skins. Four chromatic signals only — blue (RS · selection),
    // emerald (up), crimson (down), gold (pivot · the slow key average) — on OLED black /
    // midnight navy. The fast average is the brightest neutral so it never reads as a bar or
    // as the pivot. barInk is the monochrome up-bar; vol*Alpha balance two saturated hues.
    'x-lights-out': {
      plotBg: '#000000', frame: '#2F3336',
      gridMajor: 'rgba(231,233,234,0.11)', gridMinor: 'rgba(231,233,234,0.06)',
      axis: '#E7E9EA', axisMuted: '#8B98A5',
      barUp: '#00BA7C', barDown: '#F4212E', barInk: '#E7E9EA',
      volUp: 'rgba(0,186,124,0.50)', volDown: 'rgba(244,33,46,0.56)', volUpAlpha: 0.5, volDownAlpha: 0.56, volMa: '#8B98A5',
      maShort: '#E7E9EA', maLong: '#FFAD1F', rs: '#1D9BF0', sp500: '#536471', pivot: '#FFAD1F',
      tradeBuy: '#5CE1B0', tradeSell: '#FF8A93',
      noteAuthor: '#FFAD1F', noteUser: '#8ECDF8', noteAi: '#A891FF',
      maskBg: 'rgba(0,0,0,0.88)', maskHatch: 'rgba(231,233,234,0.09)',
      crosshair: 'rgba(231,233,234,0.50)', tooltipBg: '#E7E9EA', tooltipText: '#0F1419',
      amber: '#FFAD1F', ink: '#E7E9EA', mute: '#8B98A5'
    },
    'x-dim': {
      plotBg: '#15202B', frame: '#38444D',
      gridMajor: 'rgba(247,249,249,0.11)', gridMinor: 'rgba(247,249,249,0.06)',
      axis: '#F7F9F9', axisMuted: '#8B98A5',
      barUp: '#00BA7C', barDown: '#F4212E', barInk: '#F7F9F9',
      volUp: 'rgba(0,186,124,0.50)', volDown: 'rgba(244,33,46,0.58)', volUpAlpha: 0.5, volDownAlpha: 0.58, volMa: '#8B98A5',
      maShort: '#F7F9F9', maLong: '#FFAD1F', rs: '#1D9BF0', sp500: '#6E7F8D', pivot: '#FFAD1F',
      tradeBuy: '#5CE1B0', tradeSell: '#FF8A93',
      noteAuthor: '#FFAD1F', noteUser: '#8ECDF8', noteAi: '#B3A0FF',
      maskBg: 'rgba(21,32,43,0.88)', maskHatch: 'rgba(247,249,249,0.09)',
      crosshair: 'rgba(247,249,249,0.50)', tooltipBg: '#F7F9F9', tooltipText: '#0F1419',
      amber: '#FFAD1F', ink: '#F7F9F9', mute: '#8B98A5'
    }
  };

  // Skin registry. `mode` is the CSS family (html[data-mode]); `accent` is the UI signal a
  // skin ships with; `chrome` paints the browser toolbar (meta theme-color).
  const THEMES = {
    'pirate-night': { mode: 'ink', accent: '#FFB224', chrome: '#090B0E', en: 'Ink Black', ko: '잉크 블랙' },
    'x-lights-out': { mode: 'ink', accent: '#1D9BF0', chrome: '#000000', en: 'X Black', ko: 'X 블랙' },
    'x-dim': { mode: 'ink', accent: '#1D9BF0', chrome: '#15202B', en: 'X Dim', ko: 'X 딤' },
    'paper-classic': { mode: 'paper', accent: '#FFB224', chrome: '#E9E3D4', en: "O'Neil Paper", ko: '오닐 종이' }
  };
  const THEME_ORDER = Object.keys(THEMES);
  // Deep links and sentences may use short names: ?theme=x, #theme=dim, #theme=paper.
  const THEME_ALIASES = {
    ink: 'pirate-night', night: 'pirate-night', paper: 'paper-classic',
    x: 'x-lights-out', 'x-black': 'x-lights-out', 'lights-out': 'x-lights-out', lightsout: 'x-lights-out', twitter: 'x-lights-out',
    dim: 'x-dim', xdim: 'x-dim'
  };
  const resolveTheme = (name) => {
    const key = String(name == null ? '' : name).trim().toLowerCase().replace(/[\s_]+/g, '-');
    return Object.hasOwn(THEMES, key) ? key : (Object.hasOwn(THEME_ALIASES, key) ? THEME_ALIASES[key] : null);
  };
  const themeLabel = (name) => {
    const meta = THEMES[name] || THEMES['pirate-night'];
    return global.WATI18n && global.WATI18n.isKo() ? meta.ko : meta.en;
  };
  // One painter for every way a skin lands (button, sentence, patch, deep link): it swaps the
  // palette defaults and carries the accent along unless the user picked their own.
  function paintTheme(scene, name) {
    const to = THEMES[name];
    if (!to) return false;
    const from = THEMES[scene.theme] || THEMES['pirate-night'];
    const p = THEME_PALETTES[name];
    scene.theme = name;
    scene.style = Object.assign(scene.style || {}, {
      plotBg: p.plotBg, barUp: p.barUp, barDown: p.barDown, maShortColor: p.maShort,
      maLongColor: p.maLong, pivotColor: p.pivot, rsColor: p.rs, sp500Color: p.sp500
    });
    if (scene.ui && String(scene.ui.accent || '').toUpperCase() === from.accent) scene.ui.accent = to.accent;
    return true;
  }

  const FONTS = {
    grotesk: '"Helvetica Neue", Helvetica, "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", Arial, sans-serif',
    mono: 'ui-monospace, "SF Mono", SFMono-Regular, Menlo, "Cascadia Mono", Consolas, "D2Coding", "Apple SD Gothic Neo", "Malgun Gothic", monospace',
    serif: 'ui-serif, "New York", "Iowan Old Style", "Palatino Linotype", Palatino, AppleMyungjo, "Nanum Myeongjo", "Noto Serif KR", Georgia, serif',
    display: '"Helvetica Neue", Helvetica, "Apple SD Gothic Neo", "Noto Sans KR", Arial, sans-serif'
  };
  // X skins draw canvas text with the platform UI face, as x.com does; figures stay on the mono stack.
  const X_SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
  const X_FONTS = Object.assign({}, FONTS, { grotesk: X_SANS, display: X_SANS });
  const fontsFor = (themeName) => (/^x-/.test(String(themeName || '')) ? X_FONTS : FONTS);

  function defaultUi() {
    return {
      accent: '#FFB224', font: 'grotesk', density: 1, radius: 0,
      grid: 'dots', frame: 'none', callouts: 'quiet', fund: 'strip',
      watermark: true, axisWidth: 64,
      layers: { author: true, user: true, ai: true }
    };
  }

  function createDefaultScene(themeName) {
    const t = Object.hasOwn(THEMES, themeName) ? themeName : 'pirate-night';
    const p = THEME_PALETTES[t];
    return {
      format: 'wat-scene',
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      theme: t,
      preset: 'zen',
      barStyle: 'ohlc',
      scale: 'log',
      style: {
        plotBg: p.plotBg,
        barUp: p.barUp,
        barDown: p.barDown,
        maShortColor: p.maShort,
        maShortPeriod: 10,
        maShortWidth: 1.35,
        maLongColor: p.maLong,
        maLongPeriod: 40,
        maLongWidth: 1.6,
        pivotColor: p.pivot,
        rsColor: p.rs,
        sp500Color: p.sp500
      },
      panels: {
        volumeRatio: 15,
        rsRatio: 12,
        fundamentalsRatio: 11
      },
      overlays: {
        maShort: true,
        maLong: true,
        rs: true,
        sp500: true,
        pivot: true,
        volMa: true,
        grid: true,
        motionAnnotations: true
      },
      ui: Object.assign(defaultUi(), { accent: THEMES[t].accent }),
      card: { ratio: '9:16', title: '', captions: true },
      layout: global.WATLayout.presetLayout('zen'),
      motionAnnotations: {}
    };
  }

  // One normalizer for every way a scene document enters the app
  // (IndexedDB, Drive / folder pull, backup restore, JSON tab, Undo).
  function adoptScene(raw) {
    const s = raw && typeof raw === 'object' ? JSON.parse(JSON.stringify(raw)) : {};
    const def = createDefaultScene(s.theme);
    const legacy = !s.ui; // saved before the 2-layer shell: keep the notes, take the new look
    const out = Object.assign({}, def, s, { format: 'wat-scene', schemaVersion: 1, theme: def.theme });
    out.style = Object.assign({}, def.style, legacy ? {} : (s.style || {}));
    out.panels = Object.assign({}, def.panels, legacy ? {} : (s.panels || {}));
    out.overlays = Object.assign({}, def.overlays, s.overlays || {});
    out.ui = Object.assign({}, def.ui, s.ui || {});
    out.ui.layers = Object.assign({}, def.ui.layers, (s.ui && s.ui.layers) || {});
    out.card = Object.assign({}, def.card, s.card || {});
    out.motionAnnotations = s.motionAnnotations && typeof s.motionAnnotations === 'object' ? s.motionAnnotations : {};
    if (!['ohlc', 'candle', 'hollow', 'line'].includes(out.barStyle)) out.barStyle = 'ohlc';
    if (out.scale !== 'linear') out.scale = 'log';
    if (!global.WATLayout.PRESETS[out.preset]) out.preset = 'zen';
    try {
      out.layout = global.WATLayout.normalize(s.layout);
    } catch (_) {
      out.layout = global.WATLayout.presetLayout(out.preset);
    }
    return out;
  }

  function createDefaultIndicatorsDoc() {
    return {
      format: 'wat-indicators',
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      items: [
        {
          id: 'ma10-overheat',
          name: '10주선 이격 +15% 과열 하이라이트',
          author: 'WAT Built-in',
          enabled: false,
          params: {},
          description: '종가가 단기 이동평균선 대비 +15% 이상 이격될 때 과열 구간과 상단 밴드를 표시합니다.',
          code: [
            'function compute({ bars, tf, helpers }) {',
            '  const period = tf === "weekly" ? 10 : 50;',
            '  const ma = helpers.sma(bars, period);',
            '  const upper = ma.map(v => v == null ? null : v * 1.15);',
            '  const highlights = [];',
            '  const markers = [];',
            '  let runStart = null;',
            '  for (let i = 0; i < bars.length; i++) {',
            '    const over = ma[i] != null && bars[i].c >= ma[i] * 1.15;',
            '    if (over && runStart === null) runStart = i;',
            '    if ((!over || i === bars.length - 1) && runStart !== null) {',
            '      const end = over ? i : i - 1;',
            '      highlights.push({ startBar: runStart, endBar: end, color: "rgba(217, 119, 6, 0.13)", label: "+15% 과열" });',
            '      markers.push({ bar: runStart, price: bars[runStart].h, shape: "diamond", color: "#D97706", text: "+15% 이격" });',
            '      runStart = null;',
            '    }',
            '  }',
            '  return {',
            '    lines: [{ name: "MA+15% 과열선", values: upper, color: "#D97706", width: 1.2, dash: [5, 4] }],',
            '    highlights,',
            '    markers',
            '  };',
            '}'
          ].join('\n')
        },
        {
          id: 'vol-surge-pocket',
          name: '거래량 급증 포켓 피벗 시그널',
          author: 'WAT Built-in',
          enabled: true,
          params: {},
          description: '직전 평균 대비 거래량이 1.45배 이상 터지며 양봉 마감한 돌파 시그널을 포착합니다.',
          code: [
            'function compute({ bars, tf, helpers }) {',
            '  const win = tf === "weekly" ? 10 : 30;',
            '  const volMa = helpers.volSma(bars, win);',
            '  const markers = [];',
            '  for (let i = win; i < bars.length; i++) {',
            '    const b = bars[i];',
            '    const avg = volMa[i];',
            '    if (avg && b.v >= avg * 1.45 && b.c > (b.o != null ? b.o : b.c) && b.c > bars[i - 1].c) {',
            '      const ratio = (b.v / avg).toFixed(1);',
            '      markers.push({ bar: i, price: b.l, position: "below", shape: "up", color: "#106C5D", text: "VOL " + ratio + "x" });',
            '    }',
            '  }',
            '  return { markers };',
            '}'
          ].join('\n')
        },
        {
          id: 'eps-accel-badge',
          name: '분기 실적(EPS) 가속 배지',
          author: 'WAT Built-in',
          enabled: false,
          params: {},
          description: '분기 EPS YoY 성장률이 직전 분기보다 가속하며 +40% 이상인 시점에 실적 가속 배지를 표시합니다.',
          code: [
            'function compute({ bars, fundamentals }) {',
            '  const badges = [];',
            '  for (let q = 1; q < fundamentals.length; q++) {',
            '    const cur = fundamentals[q];',
            '    const prev = fundamentals[q - 1];',
            '    if (cur.epsYoY >= 40 && cur.epsYoY > prev.epsYoY) {',
            '      let idx = bars.findIndex(b => b.date >= cur.date);',
            '      if (idx < 0) idx = bars.length - 1;',
            '      badges.push({ bar: idx, text: cur.quarter + " EPS +" + cur.epsYoY + "%", color: "#0D7A5F" });',
            '    }',
            '  }',
            '  return { badges };',
            '}'
          ].join('\n')
        }
      ]
    };
  }

  function createDefaultWorkspace() {
    return {
      format: 'wat-workspace',
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      revision: 1,
      chartId: 'SYN-001',
      tf: 'weekly',
      replayActive: false,
      replayBar: 120,
      replaySpeed: 1,
      blindMode: false,
      revealed: false,
      onboardingDismissed: false,
      pad: { risk: 1, stop: 7, equity: 100000 },
      tradesByChart: {},
      localCharts: {}
    };
  }

  // ---- IndexedDB + localStorage fallback ----
  function openDB() {
    return new Promise((resolve, reject) => {
      if (!global.indexedDB) return reject(new Error('No IndexedDB'));
      try {
        const req = global.indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      } catch (e) {
        reject(e);
      }
    });
  }

  async function idbGet(key) {
    try {
      const db = await openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, 'readonly');
        const req = tx.objectStore(DB_STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (_) {
      try {
        const raw = global.localStorage.getItem(LS_KEY + '_' + key);
        return raw ? JSON.parse(raw) : null;
      } catch (__) {
        return null;
      }
    }
  }

  async function idbSet(key, val) {
    try {
      const db = await openDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(val, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return 'IndexedDB';
    } catch (_) {
      try {
        global.localStorage.setItem(LS_KEY + '_' + key, JSON.stringify(val));
        return 'localStorage';
      } catch (__) {
        return 'memory';
      }
    }
  }

  async function sha256Hex(value) {
    const bytes = new TextEncoder().encode(JSON.stringify(value));
    if (global.crypto && global.crypto.subtle) {
      const hash = new Uint8Array(await global.crypto.subtle.digest('SHA-256', bytes));
      return Array.from(hash, x => x.toString(16).padStart(2, '0')).join('');
    }
    // Lightweight fallback hash only if SubtleCrypto is unavailable
    let h = 2166136261;
    for (let i = 0; i < bytes.length; i++) {
      h ^= bytes[i];
      h = Math.imul(h, 16777619);
    }
    return ('fallback-' + (h >>> 0).toString(16).padStart(8, '0'));
  }

  function makeUuid() {
    if (global.crypto && global.crypto.randomUUID) return global.crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  // Enrich CC0 demo charts in-memory (leaves app/data/catalog.js untouched)
  const rawDemos = Array.isArray(global.WAT_DEMOS) ? global.WAT_DEMOS : [];
  const demoCharts = rawDemos.map(c => {
    const extra = DEMO_EXTRAS[c.chartId] || {};
    return Object.assign({}, c, {
      pattern: extra.pattern || c.titleEn || 'Synthetic Case',
      summary: extra.summary || (c.title + ' · CC0-1.0 합성 사례'),
      fundamentals: extra.fundamentals || [],
      defaultMotionAnnotations: extra.defaultMotionAnnotations || []
    });
  });

  const chartsById = {};
  demoCharts.forEach(c => { chartsById[c.chartId] = c; });

  const Store = {
    THEME_PALETTES,
    THEMES,
    THEME_ORDER,
    resolveTheme,
    themeLabel,
    paintTheme,
    fontsFor,
    FILES,
    MAX_BYTES,
    demoCharts,
    charts: demoCharts.slice(),
    chartsById,
    scene: createDefaultScene('pirate-night'),
    indicators: createDefaultIndicatorsDoc(),
    workspace: createDefaultWorkspace(),
    stateRevision: 1,
    undoStack: [],
    redoStack: [],
    listeners: new Set(),
    storageListeners: new Set(),
    _saveTimer: null,
    storageEngine: 'IndexedDB',

    subscribe(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    },

    subscribeStorage(fn) {
      this.storageListeners.add(fn);
      return () => this.storageListeners.delete(fn);
    },

    rebuildChartRegistry() {
      const map = {};
      const list = [];
      this.demoCharts.forEach(c => { map[c.chartId] = c; list.push(c); });
      const locals = this.workspace.localCharts || {};
      Object.values(locals).forEach(c => {
        if (c && c.chartId && c.series) {
          map[c.chartId] = Object.assign({
            pattern: 'Local Upload',
            summary: (c.exchange || 'LOCAL') + ' · 브라우저 로컬 차트',
            fundamentals: [],
            defaultMotionAnnotations: []
          }, c);
          list.push(map[c.chartId]);
        }
      });
      this.chartsById = map;
      this.charts = list;
    },

    addLocalChart(chartObj) {
      this.addLocalCharts([chartObj], '내 차트 추가');
    },

    // Local charts are copy-on-write: the undo stack keeps a reference to the old
    // map instead of serialising every bar again, so a private pack stays cheap.
    addLocalCharts(list, label) {
      const items = (list || []).filter(c => c && c.chartId && c.series);
      if (!items.length) return 0;
      this.pushUndo(label || '내 차트 추가');
      const next = Object.assign({}, this.workspace.localCharts || {});
      items.forEach(c => { next[c.chartId] = c; });
      this.workspace.localCharts = next;
      this.rebuildChartRegistry();
      this.workspace.chartId = items[0].chartId;
      this.workspace.tf = items[0].series.weekly ? 'weekly' : 'daily';
      this.workspace.replayActive = false;
      this.workspace.blindMode = false;
      this.emit('local-chart-added');
      return items.length;
    },

    removeLocalCharts(ids, label) {
      const cur = this.workspace.localCharts || {};
      const drop = (ids || []).filter(id => Object.hasOwn(cur, id));
      if (!drop.length) return 0;
      this.pushUndo(label || '내 차트 삭제');
      const next = Object.assign({}, cur);
      drop.forEach(id => { delete next[id]; });
      this.workspace.localCharts = next;
      this.rebuildChartRegistry();
      if (!this.chartsById[this.workspace.chartId]) {
        this.workspace.chartId = 'SYN-001';
        this.workspace.tf = 'weekly';
        this.workspace.replayActive = false;
        this.workspace.blindMode = false;
      }
      this.emit('local-chart-removed');
      return drop.length;
    },

    setChartFundamentals(fundamentals, meta) {
      if (!Array.isArray(fundamentals) || !fundamentals.length) return 0;
      const cid = this.workspace.chartId;
      const active = this.getActiveChart();
      if (!active) return 0;
      const entity = meta && meta.entityName ? String(meta.entityName) : 'SEC EDGAR';
      this.pushUndo('SEC EDGAR 실적 연결 · ' + entity);
      const clean = fundamentals.map((q) => ({
        quarter: String(q.quarter || '').slice(0, 8),
        date: String(q.date || ''),
        eps: Number(q.eps) || 0,
        epsYoY: q.epsYoY == null ? null : Number(q.epsYoY),
        salesM: q.salesM == null ? 0 : Number(q.salesM),
        salesYoY: q.salesYoY == null ? null : Number(q.salesYoY),
        source: q.source || 'sec-edgar-xbrl'
      }));
      if (this.workspace.localCharts && Object.hasOwn(this.workspace.localCharts, cid)) {
        const next = Object.assign({}, this.workspace.localCharts);
        next[cid] = Object.assign({}, next[cid], { fundamentals: clean, fundamentalsMeta: meta || { source: 'sec-edgar-xbrl' } });
        this.workspace.localCharts = next;
        this.rebuildChartRegistry();
      } else {
        active.fundamentals = clean;
        active.fundamentalsMeta = meta || { source: 'sec-edgar-xbrl' };
      }
      if (this.scene && this.scene.ui && this.scene.ui.fund === 'off') {
        this.scene.ui.fund = 'strip';
      }
      if (this.scene && this.scene.panels && (this.scene.panels.fundamentalsRatio == null || this.scene.panels.fundamentalsRatio <= 0)) {
        this.scene.panels.fundamentalsRatio = 11;
      }
      this.emit('fundamentals');
      return clean.length;
    },

    emit(reason, origin) {
      this.stateRevision += 1;
      this.workspace.revision = (this.workspace.revision || 0) + 1;
      const now = new Date().toISOString();
      this.scene.updatedAt = now;
      this.indicators.updatedAt = now;
      this.workspace.updatedAt = now;
      this.listeners.forEach(fn => {
        try { fn(reason, this); } catch (e) { console.error('[Store listener]', e); }
      });
      this.storageListeners.forEach(fn => {
        try { fn(origin || 'local'); } catch (_) {}
      });
      this.scheduleAutoSave(reason);
    },

    snapshot() {
      return JSON.stringify({
        scene: this.scene,
        indicators: this.indicators,
        workspace: this.workspace
      });
    },

    // Undo entries carry scene + indicators + workspace as text, and the local
    // chart map by reference (see addLocalCharts): bars are never re-serialised.
    _undoEntry(label) {
      const charts = this.workspace.localCharts || {};
      const data = JSON.stringify({
        scene: this.scene,
        indicators: this.indicators,
        workspace: Object.assign({}, this.workspace, { localCharts: {} })
      });
      return { label: label || '변경', data, localCharts: charts };
    },

    _adoptUndoEntry(item) {
      const parsed = JSON.parse(item.data);
      this.scene = parsed.scene;
      this.indicators = parsed.indicators;
      this.workspace = parsed.workspace;
      if (item.localCharts) this.workspace.localCharts = item.localCharts;
      this.rebuildChartRegistry();
      this.applyThemeDom();
    },

    pushUndo(label) {
      this.undoStack.push(this._undoEntry(label));
      if (this.undoStack.length > 40) this.undoStack.shift();
      this.redoStack = [];
    },

    undo() {
      if (!this.undoStack.length) return null;
      const item = this.undoStack.pop();
      this.redoStack.push(this._undoEntry(item.label));
      this._adoptUndoEntry(item);
      this.lastUndone = item.label;
      this.emit('undo');
      return item.label;
    },

    redo() {
      if (!this.redoStack.length) return null;
      const item = this.redoStack.pop();
      this.undoStack.push(this._undoEntry(item.label));
      this._adoptUndoEntry(item);
      this.emit('redo');
      return item.label;
    },

    // The scene picks the tokens; CSS owns them. Chart colours the user edited are
    // mirrored into custom properties so DOM legends and panels match the canvas.
    applyThemeDom() {
      const root = document.documentElement;
      const sc = this.scene;
      const ui = sc.ui || defaultUi();
      const theme = Object.hasOwn(THEMES, sc.theme) ? sc.theme : 'pirate-night';
      const meta = THEMES[theme];
      const pal = THEME_PALETTES[theme];
      const st = sc.style || {};
      root.setAttribute('data-wat-theme', theme);
      root.setAttribute('data-mode', meta.mode);
      root.setAttribute('data-font', ui.font || 'grotesk');
      const chrome = document.querySelector('meta[name="theme-color"]');
      if (chrome && chrome.getAttribute('content') !== meta.chrome) chrome.setAttribute('content', meta.chrome);
      const accent = /^#[0-9a-f]{6}$/i.test(ui.accent) ? ui.accent : meta.accent;
      const n = parseInt(accent.slice(1), 16);
      const lum = (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
      const vars = {
        '--accent': accent,
        '--accent-ink': lum > 0.55 ? '#0A0A0B' : '#FFFFFF',
        '--density': String(ui.density || 1),
        '--radius': (ui.radius || 0) + 'px',
        '--c-plot': st.plotBg || pal.plotBg,
        '--c-up': st.barUp || pal.barUp,
        '--c-down': st.barDown || pal.barDown,
        '--c-ma-fast': st.maShortColor || pal.maShort,
        '--c-ma-slow': st.maLongColor || pal.maLong,
        '--c-pivot': st.pivotColor || pal.pivot,
        '--c-rs': st.rsColor || pal.rs,
        '--c-bench': st.sp500Color || pal.sp500
      };
      Object.keys(vars).forEach(k => root.style.setProperty(k, vars[k]));
    },

    setTheme(themeName, recordUndo) {
      const t = resolveTheme(themeName) || 'paper-classic';
      if (recordUndo) this.pushUndo((global.WATI18n && !global.WATI18n.isKo() ? 'Skin · ' : '스킨 · ') + themeLabel(t));
      paintTheme(this.scene, t);
      this.applyThemeDom();
      this.emit('theme');
    },

    resetStyle() {
      this.pushUndo('스타일 초기화');
      const keep = { motionAnnotations: this.scene.motionAnnotations, layout: this.scene.layout, preset: this.scene.preset, card: this.scene.card };
      this.scene = Object.assign(createDefaultScene(this.scene.theme), keep);
      this.applyThemeDom();
      this.emit('style-reset');
    },

    getActiveChart() {
      return this.chartsById[this.workspace.chartId] || this.charts[0];
    },

    getActiveBars() {
      const ch = this.getActiveChart();
      if (!ch || !ch.series) return [];
      const arr = this.workspace.tf === 'daily' ? (ch.series.daily || ch.series.weekly) : (ch.series.weekly || ch.series.daily);
      return arr || [];
    },

    getMotionAnnotations(chartId) {
      const cid = chartId || this.workspace.chartId;
      if (!this.scene.motionAnnotations[cid]) {
        const ch = this.chartsById[cid];
        const defaults = (ch && ch.defaultMotionAnnotations) ? JSON.parse(JSON.stringify(ch.defaultMotionAnnotations)) : [];
        this.scene.motionAnnotations[cid] = defaults;
      }
      return this.scene.motionAnnotations[cid];
    },

    getTrades(chartId) {
      const cid = chartId || this.workspace.chartId;
      if (!this.workspace.tradesByChart[cid]) this.workspace.tradesByChart[cid] = [];
      return this.workspace.tradesByChart[cid];
    },

    getPositionSummary(chartId, currentPrice) {
      const trades = this.getTrades(chartId);
      let qty = 0;
      let cost = 0;
      let realized = 0;
      trades.forEach(tr => {
        if (tr.side === 'buy') {
          qty += tr.qty;
          cost += tr.qty * tr.price;
        } else if (tr.side === 'sell' && qty > 0) {
          const avg = cost / qty;
          const sellQty = Math.min(qty, tr.qty);
          realized += (tr.price - avg) * sellQty;
          qty -= sellQty;
          cost = qty > 0 ? avg * qty : 0;
        }
      });
      const avgPrice = qty > 0 ? cost / qty : 0;
      const unrealized = qty > 0 && currentPrice ? (currentPrice - avgPrice) * qty : 0;
      const totalPnl = realized + unrealized;
      const basis = trades.reduce((acc, t) => acc + (t.side === 'buy' ? t.qty * t.price : 0), 0);
      const pnlPct = basis > 0 ? (totalPnl / basis) * 100 : 0;
      return { qty, avgPrice, realized, unrealized, totalPnl, pnlPct };
    },

    async hydrate() {
      const [s, ind, ws, lc] = await Promise.all([
        idbGet('scene.wat.json'),
        idbGet('indicators.wat.json'),
        idbGet('workspace.wat.json'),
        idbGet(CHARTS_KEY)
      ]);
      if (s && s.format === 'wat-scene') this.scene = adoptScene(s);
      if (ind && ind.format === 'wat-indicators' && Array.isArray(ind.items)) {
        this.indicators = ind;
      }
      if (ws && ws.format === 'wat-workspace') {
        this.workspace = Object.assign(createDefaultWorkspace(), ws);
      }
      // Charts saved before the split still sit inside the workspace record; the separate record wins.
      const split = lc && lc.format === 'wat-local-charts' && lc.charts && typeof lc.charts === 'object';
      if (split) this.workspace.localCharts = Object.assign({}, this.workspace.localCharts || {}, lc.charts);
      this._savedCharts = split && !(ws && ws.localCharts && Object.keys(ws.localCharts).length) ? this.workspace.localCharts : null;
      this.rebuildChartRegistry();
      if (!this.chartsById[this.workspace.chartId]) this.workspace.chartId = 'SYN-001';
      this.getMotionAnnotations(this.workspace.chartId);
      this.applyThemeDom();
      this.emit('hydrate', 'hydrate');
    },

    scheduleAutoSave(reason) {
      if (reason === 'hydrate') return;
      clearTimeout(this._saveTimer);
      this._saveTimer = setTimeout(async () => {
        const eng = await idbSet('scene.wat.json', this.scene);
        await idbSet('indicators.wat.json', this.indicators);
        const charts = this.workspace.localCharts || {};
        if (charts !== this._savedCharts) {
          const where = await idbSet(CHARTS_KEY, { format: 'wat-local-charts', schemaVersion: 1, charts });
          if (where === 'IndexedDB') this._savedCharts = charts;
        }
        // when the chart record could not be written to IndexedDB, the workspace record keeps the charts inline
        await idbSet('workspace.wat.json', this._savedCharts === charts ? Object.assign({}, this.workspace, { localCharts: {} }) : this.workspace);
        this.storageEngine = eng;
        this.savedAt = new Date();
        const el = document.getElementById('saveIndicator');
        if (el) {
          const t = this.savedAt.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          el.textContent = eng === 'IndexedDB' ? 'OK' : eng.toUpperCase();
          el.title = '항해일지에 적었어요 · ' + t + ' · ' + eng;
        }
      }, 300);
    },

    // ---- SHA-256 Single Backup & 3-File Bundle (BYOS) ----
    async exportBackup() {
      const records = {
        scene: JSON.parse(JSON.stringify(this.scene)),
        indicators: JSON.parse(JSON.stringify(this.indicators)),
        workspace: JSON.parse(JSON.stringify(this.workspace))
      };
      return {
        format: 'wat-backup',
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        records,
        integrity: { algorithm: 'SHA-256', digest: await sha256Hex(records) }
      };
    },

    async restoreBackupObject(parsed, origin) {
      if (parsed && parsed.format === 'wat-backup' && parsed.schemaVersion === 1 && parsed.records) {
        if (parsed.integrity && parsed.integrity.algorithm === 'SHA-256') {
          const expected = await sha256Hex(parsed.records);
          if (expected !== parsed.integrity.digest) {
            throw new Error('백업 파일의 SHA-256 무결성 검증에 실패했어요.');
          }
        }
        this.pushUndo('백업 복원');
        if (parsed.records.scene) this.scene = adoptScene(parsed.records.scene);
        if (parsed.records.indicators && Array.isArray(parsed.records.indicators.items)) {
          this.indicators = parsed.records.indicators;
        }
        if (parsed.records.workspace) {
          this.workspace = Object.assign(createDefaultWorkspace(), parsed.records.workspace);
        }
        this.rebuildChartRegistry();
        if (!this.chartsById[this.workspace.chartId]) this.workspace.chartId = 'SYN-001';
        this.applyThemeDom();
        this.emit('restore', origin || 'restore');
        return true;
      }
      // Also accept legacy wat-bundle format
      if (parsed && parsed.format === 'wat-bundle' && parsed.files) {
        this.applyThreeFiles(parsed.files, '.wat.json 번들 복원', origin || 'restore');
        return true;
      }
      throw new Error('유효한 .wat.json 백업 형식이 아니에요.');
    },

    async exportBundleFiles() {
      const bundleId = makeUuid();
      const wsBackup = await this.exportBackup();
      return {
        'scene.wat.json': Object.assign({}, this.scene, { bundleId }),
        'indicators.wat.json': Object.assign({}, this.indicators, { bundleId }),
        'workspace.wat.json': Object.assign({}, wsBackup, { bundleId })
      };
    },

    applyThreeFiles(filesMap, label, origin) {
      this.pushUndo(label || '동기화 불러오기');
      const s = filesMap['scene.wat.json'];
      const ind = filesMap['indicators.wat.json'];
      const ws = filesMap['workspace.wat.json'];
      if (s && s.format === 'wat-scene') this.scene = adoptScene(s);
      if (ind && Array.isArray(ind.items)) {
        this.indicators = ind;
      }
      if (ws) {
        if (ws.format === 'wat-backup' && ws.records && ws.records.workspace) {
          this.workspace = Object.assign(createDefaultWorkspace(), ws.records.workspace);
        } else if (ws.format === 'wat-workspace') {
          this.workspace = Object.assign(createDefaultWorkspace(), ws);
        }
      }
      this.rebuildChartRegistry();
      if (!this.chartsById[this.workspace.chartId]) this.workspace.chartId = 'SYN-001';
      this.applyThemeDom();
      this.emit('external-load', origin || 'pull');
    }
  };

  // ---- Conflict-Aware StorageAdapter (from Codex) ----
  class StorageAdapter {
    constructor(remote) {
      this.remote = remote;
      this.baseline = null;
      this.localRevision = null;
    }

    async inspect() {
      const entries = await this.remote.list();
      const version = JSON.stringify(FILES.map(name => (entries[name] && entries[name].version) || null));
      return { entries, version, empty: FILES.every(name => !entries[name]) };
    }

    async push(force) {
      const current = await this.inspect();
      if (!force && !current.empty && current.version !== this.baseline) {
        return false; // Remote changed since last sync -> conflict!
      }
      const bundle = await Store.exportBundleFiles();
      const payload = Object.fromEntries(FILES.map(name => [name, JSON.stringify(bundle[name], null, 2) + '\n']));
      if (Object.values(payload).some(value => new Blob([value]).size > MAX_BYTES)) {
        throw new Error('동기화 파일은 각각 100 MiB 이하여야 합니다.');
      }
      this.baseline = null;
      for (const name of FILES) {
        await this.remote.write(name, payload[name], current.entries[name]);
      }
      this.baseline = (await this.inspect()).version;
      this.localRevision = Store.workspace.revision;
      return true;
    }

    async pull(expectedRevision) {
      const rev = expectedRevision != null ? expectedRevision : Store.workspace.revision;
      const current = await this.inspect();
      if (FILES.some(name => !current.entries[name])) {
        throw new Error('저장소에 동기화 파일 세 개(scene, indicators, workspace)가 모두 있어야 합니다.');
      }
      const bundle = Object.fromEntries(await Promise.all(FILES.map(async name => [
        name,
        JSON.parse(await this.remote.read(current.entries[name]))
      ])));
      if ((await this.inspect()).version !== current.version) {
        throw new Error('파일이 읽는 중에 변경되었어요. 다시 불러오세요.');
      }
      // Verify bundleId consistency if present on all 3
      const ids = FILES.map(n => bundle[n] && bundle[n].bundleId).filter(Boolean);
      if (ids.length === 3 && new Set(ids).size > 1) {
        throw new Error('세 파일의 저장 회차(bundleId)가 서로 다릅니다.');
      }
      // Verify SHA-256 if workspace is wat-backup
      const wsDoc = bundle['workspace.wat.json'];
      if (wsDoc && wsDoc.format === 'wat-backup' && wsDoc.integrity && wsDoc.integrity.algorithm === 'SHA-256') {
        const digest = await sha256Hex(wsDoc.records);
        if (digest !== wsDoc.integrity.digest) {
          throw new Error('원격 workspace.wat.json의 SHA-256 무결성 검증에 실패했어요.');
        }
      }
      if (expectedRevision != null && Store.workspace.revision !== rev) {
        throw new Error('불러오는 동안 로컬 작업이 변경되었어요. 다시 선택해 주세요.');
      }
      Store.applyThreeFiles(bundle, '원격 저장소 불러오기', 'pull');
      this.baseline = current.version;
      this.localRevision = Store.workspace.revision;
      return true;
    }
  }

  // ---- Shared read helpers: what is knowable right now, and the measured case story ----
  function barAt(bars, date) {
    let lo = 0;
    let hi = bars.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (bars[mid].date < date) lo = mid + 1; else hi = mid;
    }
    return lo < bars.length ? lo : -1;
  }

  Store.barAt = barAt;

  Store.blind60Active = function () {
    return Boolean(global.WATReplay && global.WATReplay.blind60 && !global.WATReplay.blind60.revealed);
  };

  Store.isBlind = function () {
    return Boolean((this.workspace.blindMode && !this.workspace.revealed) || this.blind60Active());
  };

  // Replay cut-off. While it is active nothing after `date` may reach the screen.
  Store.cutoff = function () {
    const bars = this.getActiveBars();
    const active = Boolean(this.workspace.replayActive || this.blind60Active());
    const idx = active ? Math.max(0, Math.min(bars.length - 1, Math.floor(this.workspace.replayBar))) : bars.length - 1;
    return { active, idx, date: bars[idx] ? bars[idx].date : '9999-99-99', total: bars.length };
  };

  // Annotation bar indices are stored per timeframe. Notes without `_rawBar` are weekly
  // author indices; everything is re-anchored by session date when the timeframe differs.
  Store.annBar = function (ann, value) {
    if (value == null) return null;
    const chart = this.getActiveChart();
    const tf = this.workspace.tf;
    const src = ann._rawBar ? (ann.tf || tf) : 'weekly';
    if (src === tf || !chart || !chart.series || !chart.series[src] || !chart.series[tf]) return value;
    const from = chart.series[src];
    const to = chart.series[tf];
    const row = from[Math.max(0, Math.min(from.length - 1, Math.round(value)))];
    if (!row) return value;
    const idx = barAt(to, row.date);
    return idx < 0 ? to.length - 1 : idx;
  };

  // The case story is measured from the bars and the published tags, never asserted.
  const storyCache = new Map();
  Store.getStory = function (chart, tf) {
    const out = { pivot: null, base: null, peak: null, climax: null, contraction: null };
    const bars = chart && chart.series && (chart.series[tf] || chart.series.weekly || chart.series.daily);
    if (!bars || !bars.length) return out;
    const key = chart.chartId + '|' + tf + '|' + bars.length;
    if (storyCache.has(key)) return storyCache.get(key);
    storyCache.set(key, out);
    const notes = chart.annotations || [];
    const piv = notes.find(a => a.kind === 'line' && a.price != null);
    if (!piv) return out;
    const weekly = tf !== 'daily';
    const pi = barAt(bars, piv.startDate);
    if (pi < 1) return out;
    const span = weekly ? 70 : 350;
    const gap = weekly ? 3 : 15;
    let bs = Math.max(0, pi - span);
    for (let i = bs; i <= pi - gap; i++) if (bars[i].h >= bars[bs].h) bs = i;
    let lowI = bs;
    for (let i = bs; i < pi; i++) if (bars[i].l < bars[lowI].l) lowI = i;
    const win = weekly ? 10 : 50;
    let avgVol = 0;
    let n = 0;
    for (let i = Math.max(0, pi - win); i < pi; i++) { avgVol += bars[i].v || 0; n++; }
    avgVol /= n || 1;
    let peakI = pi;
    for (let i = pi; i < bars.length; i++) if (bars[i].h > bars[peakI].h) peakI = i;
    out.pivot = {
      i: pi, date: bars[pi].date, price: piv.price, knownAt: piv.knownAt || piv.startDate,
      volRatio: avgVol ? (bars[pi].v || 0) / avgVol : 0, rs: bars[pi].rs, tag: piv.tag || piv.text || '피벗 돌파'
    };
    out.base = {
      i0: bs, i1: pi, lowI, top: bars[bs].h, low: bars[lowI].l,
      depth: (bars[lowI].l / bars[bs].h - 1) * 100,
      weeks: Math.round((Date.parse(bars[pi].date) - Date.parse(bars[bs].date)) / 6048e5)
    };
    out.peak = { i: peakI, date: bars[peakI].date, price: bars[peakI].h, gain: (bars[peakI].h / piv.price - 1) * 100 };
    const cl = notes.find(a => a.id === 'range-expansion');
    if (cl) {
      const ci = barAt(bars, cl.startDate);
      if (ci >= 0) out.climax = { i: ci, date: bars[ci].date, knownAt: cl.knownAt || cl.startDate, tag: cl.tag, tagEn: cl.tagEn || cl.tag, range: (bars[ci].h / bars[ci].l - 1) * 100 };
    }
    const ct = notes.find(a => a.id === 'base-contraction');
    if (ct) {
      const c0 = barAt(bars, ct.startDate);
      const c1 = barAt(bars, ct.knownAt || ct.startDate);
      if (c0 >= 0) out.contraction = { i0: c0, i1: c1 < 0 ? c0 : c1, knownAt: ct.knownAt || ct.startDate, tag: ct.tag, tagEn: ct.tagEn || ct.tag };
    }
    return out;
  };

  Store.setScene = function (raw, label) {
    if (!raw || raw.format !== 'wat-scene') throw new Error('format 이 "wat-scene" 인 문서가 필요해요.');
    const next = adoptScene(raw);
    this.pushUndo(label || 'scene.wat.json 편집');
    this.scene = next;
    this.applyThemeDom();
    this.emit('scene-replace');
  };

  Store.FONTS = FONTS;
  Store.adoptScene = adoptScene;
  Store.defaultUi = defaultUi;
  Store.StorageAdapter = StorageAdapter;
  Store.createDefaultScene = createDefaultScene;
  Store.createDefaultIndicatorsDoc = createDefaultIndicatorsDoc;
  global.WATStore = Store;
  W.storage = {
    files: FILES,
    maxBytes: MAX_BYTES,
    StorageAdapter,
    revision: () => Promise.resolve(Store.workspace.revision),
    subscribe: (fn) => Store.subscribeStorage(fn),
    exportBundleFiles: () => Store.exportBundleFiles(),
    exportBackup: () => Store.exportBackup()
  };
})(window);
