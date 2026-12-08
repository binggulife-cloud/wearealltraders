/* ==========================================================================
   We Are All Traders — Scene layout tree (Layer 1 workbench)
   Everything under the fixed header is one declarative tree stored in
   scene.wat.json: split nodes and module nodes. This file owns the tree
   helpers (dock, undock, validate, presets) and renders the tree into
   nested flex boxes with title bars, splitters and edge drop zones.
   ========================================================================== */
(function (global) {
  'use strict';

  /* ---- tiny DOM helpers shared by the shell (no inline style attributes: CSP) ---- */
  function el(spec, attrs, ...kids) {
    const parts = spec.split('.');
    const node = document.createElement(parts[0] || 'div');
    if (parts.length > 1) node.className = parts.slice(1).join(' ');
    if (attrs != null && (typeof attrs !== 'object' || attrs.nodeType || Array.isArray(attrs))) {
      kids.unshift(attrs);
      attrs = null;
    }
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'text') node.textContent = v;
      else if (k === 'html') node.innerHTML = v; // static, trusted markup only (icons)
      else if (k === 'data') Object.assign(node.dataset, v);
      else if (k === 'style') Object.assign(node.style, v); // CSSOM, object form only
      else if (k === 'value') node.value = v;
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? '' : v);
    }
    const add = (c) => {
      if (c == null || c === false) return;
      if (Array.isArray(c)) c.forEach(add);
      else node.append(c.nodeType ? c : document.createTextNode(String(c)));
    };
    kids.forEach(add);
    return node;
  }
  function fill(node, ...kids) {
    node.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false)
      .map((k) => (k.nodeType ? k : document.createTextNode(String(k)))));
    return node;
  }
  const svg = (d, extra) => '<svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">' + (extra || '') + '<path d="' + d + '"/></svg>';
  const icons = {
    cursor: svg('M5 3.5l10 6.2-4.6 1.1L8.2 15.5z'),
    trend: svg('M4.5 14.5l11-9', '<circle cx="3.5" cy="15.5" r="1.6"/><circle cx="16.5" cy="4.5" r="1.6"/>'),
    callout: svg('M3.5 4.5h13v8.5H9.5L6 16v-3H3.5zM6.5 8h7M6.5 10.5h4.5'),
    arrow: svg('M4.5 15.5l11-11M9.5 4.5h6v6'),
    zone: svg('M3.5 5.5h13v9h-13z', '<path d="M3.5 10h13" stroke-dasharray="1.5 2.5"/>'),
    hline: svg('M2 10h4.5M13.5 10H18M10 6.5l3.5 3.5-3.5 3.5L6.5 10z'),
    measure: svg('M3 13.5L13.5 3l3.5 3.5L6.5 17zM6.2 10.3l1.6 1.6M8.7 7.8l1.6 1.6M11.2 5.3l1.6 1.6'),
    trash: svg('M4 6h12M8 6V3.8h4V6M5.8 6l.8 10.2h6.8L14.2 6M8.6 8.8v4.6M11.4 8.8v4.6'),
    ai: svg('M10 3.5l6.5 6.5-6.5 6.5L3.5 10z', '<circle cx="10" cy="10" r="1" fill="currentColor"/>'),
    eye: svg('M2.5 10s2.8-4.8 7.5-4.8 7.5 4.8 7.5 4.8-2.8 4.8-7.5 4.8S2.5 10 2.5 10z', '<circle cx="10" cy="10" r="2"/>'),
    cloud: svg('M6 15.5h8.2a3.3 3.3 0 0 0 .6-6.5A4.6 4.6 0 0 0 6 8.2a3.7 3.7 0 0 0 0 7.3z'),
    undo: svg('M7.5 4L4 7.5 7.5 11M4.5 7.5H12a4 4 0 0 1 0 8H8.5'),
    redo: svg('M12.5 4L16 7.5 12.5 11M15.5 7.5H8a4 4 0 0 0 0 8h3.5'),
    copy: svg('M7.5 7.5h8v8h-8zM4.5 12.5v-8h8'),
    close: svg('M5 5l10 10M15 5L5 15'),
    grip: svg('M7 5v.01M13 5v.01M7 10v.01M13 10v.01M7 15v.01M13 15v.01')
  };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const uid = (p) => (p || 'n') + Math.random().toString(36).slice(2, 8);

  global.WATDom = { el, fill, icons, clamp, clone, uid };

  /* ---- tree ---- */
  const M = (module, o) => Object.assign({ id: module, type: 'module', module }, o || {});
  const S = (id, dir, children, o) => Object.assign({ id, type: 'split', dir, children }, o || {});

  const MODULES = {
    chart: { ko: '차트', en: 'CHART', size: null, edges: [] },
    rail: { ko: '드로잉 툴', en: 'TOOLS', size: 44, edges: ['left', 'right'] },
    status: { ko: '상태 바', en: 'STATUS', size: 22, edges: ['bottom', 'top'] },
    watch: { ko: '워치리스트', en: 'WATCH', size: 224, edges: ['left', 'right'] },
    earnings: { ko: '실적 패널', en: 'EARNINGS', size: 236, edges: ['bottom', 'right', 'left'] },
    console: { ko: 'AI 콘솔', en: 'CONSOLE', size: 236, edges: ['bottom', 'right', 'left'] },
    pad: { ko: '매매 패드', en: 'PAD', size: 268, edges: ['right', 'left'] },
    note: { ko: '도판 해설', en: 'NOTE', size: 336, edges: ['right', 'left'] },
    timeline: { ko: '모션 타임라인', en: 'TIMELINE', size: 228, edges: ['bottom', 'top'] },
    card: { ko: '카드 · 영상 추출', en: 'CARD', size: 348, edges: ['right', 'left'] }
  };

  const PRESETS = {
    zen: {
      key: '1', name: 'TradingView Zen', ko: '젠 · 고요한 차트', note: 'Layer 0 기본. 익숙한 풀스크린 차트.',
      patch: {
        theme: 'pirate-night', barStyle: 'ohlc',
        ui: { font: 'grotesk', density: 1, grid: 'dots', frame: 'none', callouts: 'quiet', fund: 'strip', watermark: true },
        panels: { volumeRatio: 15, rsRatio: 12 }
      },
      layout: () => S('root', 'col', [S('main', 'row', [M('rail', { size: 44 }), M('chart')]), M('status', { size: 22 })])
    },
    plate: {
      key: '2', name: "O'Neil Editorial Plate", ko: '오닐 인쇄 도판', note: '종이 도판 프레임 · 분기 실적 · 베이스와 돌파 · 도판 해설.',
      patch: {
        theme: 'paper-classic', barStyle: 'ohlc', scale: 'log',
        ui: { font: 'serif', density: 1, grid: 'lines', frame: 'plate', callouts: 'full', fund: 'panel', watermark: false },
        panels: { volumeRatio: 16, rsRatio: 13, fundamentalsRatio: 11 }
      },
      layout: () => S('root', 'col', [S('main', 'row', [M('chart'), M('note', { size: 336 })]), M('status', { size: 22 })])
    },
    terminal: {
      key: '3', name: 'Anarchist Terminal', ko: '아나키스트 터미널', note: '워치리스트 · 실적표 · AI 콘솔 · 1% 위험 매매 패드.',
      patch: {
        theme: 'pirate-night', barStyle: 'candle',
        ui: { font: 'mono', density: 0.92, grid: 'lines', frame: 'none', callouts: 'quiet', fund: 'off', watermark: false },
        panels: { volumeRatio: 18, rsRatio: 14 }
      },
      layout: () =>
        S('root', 'col', [
          S('main', 'row', [
            M('rail', { size: 44 }),
            M('watch', { size: 224 }),
            S('center', 'col', [M('chart', { flex: 3 }), S('deck', 'row', [M('earnings', { flex: 1 }), M('console', { flex: 1.1 })], { size: 236 })]),
            M('pad', { size: 268 })
          ]),
          M('status', { size: 22 })
        ])
    },
    studio: {
      key: '4', name: 'Motion / Shorts Studio', ko: '모션 · 쇼츠 스튜디오', note: '모션 타임라인 · 9:16 / 16:9 PNG 카드 · WebM 녹화.',
      patch: {
        theme: 'pirate-night', barStyle: 'candle',
        ui: { font: 'grotesk', density: 1, grid: 'off', frame: 'none', callouts: 'full', fund: 'off', watermark: false },
        panels: { volumeRatio: 14, rsRatio: 10 }
      },
      layout: () =>
        S('root', 'col', [
          S('main', 'row', [M('rail', { size: 44 }), M('chart'), M('card', { size: 348 })]),
          M('timeline', { size: 228 }),
          M('status', { size: 22 })
        ])
    }
  };

  const L = {
    MODULES,
    PRESETS,
    presetLayout: (name) => (PRESETS[name] || PRESETS.zen).layout(),
    presetPatch(name) {
      const p = PRESETS[name];
      if (!p) throw new Error('모르는 프리셋이에요 → ' + name);
      return Object.assign({ preset: name, layout: p.layout() }, clone(p.patch));
    },
    each(node, fn, parent) {
      fn(node, parent);
      if (node.type === 'split') node.children.forEach((c) => L.each(c, fn, node));
    },
    find(layout, pred) {
      let hit = null;
      L.each(layout, (n, p) => {
        if (!hit && pred(n)) hit = { node: n, parent: p };
      });
      return hit;
    },
    has(layout, type) {
      return !!L.find(layout, (n) => n.type === 'module' && n.module === type);
    },
    list(layout) {
      const out = [];
      L.each(layout, (n) => n.type === 'module' && out.push(n.module));
      return out;
    },
    /* remove matching modules, then collapse empty or single-child splits */
    without(layout, pred) {
      const prune = (node) => {
        if (node.type !== 'split') return pred(node) ? null : node;
        const kids = node.children.map(prune).filter(Boolean);
        if (!kids.length) return null;
        if (kids.length === 1 && node.id !== 'root') {
          const only = kids[0];
          if (node.size != null) { only.size = node.size; delete only.flex; }
          else if (only.size == null || only.type === 'split') { delete only.size; only.flex = node.flex || 1; }
          return only;
        }
        return Object.assign({}, node, { children: kids });
      };
      return prune(clone(layout)) || S('root', 'col', [M('chart')]);
    },
    undock(layout, type) {
      if (type === 'chart') throw new Error('차트 모듈은 뗄 수 없어요. 이 배의 돛이에요.');
      return L.without(layout, (n) => n.type === 'module' && n.module === type);
    },
    dock(layout, type, edge) {
      const spec = MODULES[type];
      if (!spec || type === 'chart') throw new Error('붙일 수 없는 모듈이에요 → ' + type);
      const side = ['left', 'right', 'top', 'bottom'].includes(edge) ? edge : spec.edges[0];
      let root = L.without(layout, (n) => n.type === 'module' && n.module === type);
      if (root.type !== 'split' || root.dir !== 'col' || root.id !== 'root') root = S('root', 'col', [root]);
      const mod = M(type, { size: spec.size || 240 });
      if (side === 'top' || side === 'bottom') {
        if (side === 'top') root.children.unshift(mod);
        else {
          const at = root.children.findIndex((c) => c.type === 'module' && c.module === 'status');
          root.children.splice(at < 0 || type === 'status' ? root.children.length : at, 0, mod);
        }
        return root;
      }
      let rowAt = root.children.findIndex((c) => c.type === 'split' && c.dir === 'row' && L.has(c, 'chart'));
      if (rowAt < 0) {
        rowAt = root.children.findIndex((c) => L.has(c, 'chart'));
        root.children[rowAt] = S('main', 'row', [root.children[rowAt]], { flex: 1 });
      }
      const row = root.children[rowAt];
      if (side === 'left') {
        const railFirst = row.children[0] && row.children[0].module === 'rail' && type !== 'rail';
        row.children.splice(railFirst ? 1 : 0, 0, mod);
      } else row.children.push(mod);
      return root;
    },
    /* A patch may reshape anything, but only into a known shape. Throws with the reason. */
    normalize(input) {
      const need = (cond, msg) => { if (!cond) throw new Error(msg); };
      need(input && typeof input === 'object' && !Array.isArray(input), 'layout 이 빠졌어요.');
      const tree = clone(input);
      const seen = new Set();
      let charts = 0;
      let count = 0;
      const walk = (n, depth) => {
        need(n && typeof n === 'object' && (n.type === 'split' || n.type === 'module'), 'layout 노드 type 은 split | module 이에요.');
        need(depth <= 6 && ++count <= 40, 'layout 이 너무 깊거나 커요.');
        const out = { id: typeof n.id === 'string' && /^[a-z0-9_-]{1,32}$/i.test(n.id) && !seen.has(n.id) ? n.id : uid(n.module || 'split'), type: n.type };
        seen.add(out.id);
        if (n.size != null) out.size = clamp(Math.round(+n.size || 0), 20, 1200);
        else if (n.flex != null) out.flex = clamp(+n.flex || 1, 0.1, 20);
        if (n.type === 'split') {
          need(n.dir === 'row' || n.dir === 'col', 'split.dir 은 row | col 이에요.');
          need(Array.isArray(n.children) && n.children.length, 'split 에는 children 이 필요해요.');
          out.dir = n.dir;
          out.children = n.children.map((c) => walk(c, depth + 1));
        } else {
          need(Object.hasOwn(MODULES, n.module), '모르는 모듈이에요 → ' + String(n.module).slice(0, 24) + ' (가능: ' + Object.keys(MODULES).join(', ') + ')');
          out.module = n.module;
          if (n.module === 'chart') charts++;
        }
        return out;
      };
      const out = walk(tree, 0);
      need(charts === 1, '차트 모듈은 정확히 하나여야 해요. 이 배의 돛이에요.');
      const mods = [];
      L.each(out, (n) => n.type === 'module' && mods.push(n.module));
      need(new Set(mods).size === mods.length, '같은 모듈을 두 번 붙일 수 없어요.');
      return out;
    }
  };

  /* ---- renderer: scene tree → nested flex boxes, module instances reused by id ---- */
  const instances = new Map();
  let host = null;
  let zones = null;
  let lastKey = '';
  let hooks = { create: () => ({ el: el('div') }), onLayout: () => {}, layer: () => 0 };

  const commit = (label, next, reason) => {
    const store = global.WATStore;
    store.pushUndo(label);
    store.scene.layout = L.normalize(next);
    store.emit(reason || 'layout');
  };
  L.commit = commit;

  const t = (en, ko) => (global.WATI18n ? global.WATI18n.t(en, ko) : en);
  const edgeLabel = (edge) => ({
    left: t('Drop Left', '왼쪽에 놓기'),
    right: t('Drop Right', '오른쪽에 놓기'),
    top: t('Drop Top', '위에 놓기'),
    bottom: t('Drop Bottom', '아래에 놓기')
  }[edge] || edge);

  let ghostEl = null;
  function removeGhost() {
    if (ghostEl) { ghostEl.remove(); ghostEl = null; }
  }

  const dockDrag = {
    type: null,
    begin(type) {
      dockDrag.type = type;
      document.body.dataset.docking = '1';
      refreshZoneLabels();
    },
    end() {
      dockDrag.type = null;
      delete document.body.dataset.docking;
      removeGhost();
      if (zones) zones.querySelectorAll('.dropzone').forEach((z) => delete z.dataset.over);
    }
  };
  L.dockDrag = dockDrag;

  function refreshZoneLabels() {
    if (!zones) return;
    zones.querySelectorAll('.dropzone').forEach((z) => {
      const sp = z.querySelector('span');
      if (sp) sp.textContent = edgeLabel(z.dataset.edge);
    });
  }

  function findDropEdge(x, y) {
    if (!zones) return null;
    for (const z of zones.querySelectorAll('.dropzone')) {
      const r = z.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return z.dataset.edge;
    }
    return null;
  }

  function startPointerDrag(e, type) {
    if (e.button !== 0 || hooks.layer() !== 1) return;
    const spec = MODULES[type];
    if (!spec || type === 'chart') return;
    const startX = e.clientX;
    const startY = e.clientY;
    let active = false;
    let overEdge = null;

    const onMove = (ev) => {
      if (!active) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 5) return;
        active = true;
        dockDrag.begin(type);
        ghostEl = el('div.drag-ghost', el('span.dg-grip', '⋮⋮'), el('b', spec.en));
        document.body.append(ghostEl);
      }
      if (ghostEl) {
        ghostEl.style.left = (ev.clientX + 12) + 'px';
        ghostEl.style.top = (ev.clientY - 14) + 'px';
      }
      overEdge = findDropEdge(ev.clientX, ev.clientY);
      if (zones) {
        zones.querySelectorAll('.dropzone').forEach((z) => {
          if (z.dataset.edge === overEdge) z.dataset.over = '1';
          else delete z.dataset.over;
        });
      }
    };

    const onUp = () => {
      global.removeEventListener('pointermove', onMove, true);
      global.removeEventListener('pointerup', onUp, true);
      global.removeEventListener('pointercancel', onUp, true);
      if (!active) return;
      const targetEdge = overEdge;
      dockDrag.end();
      if (targetEdge) {
        try {
          commit(t(spec.en, spec.ko) + ' → ' + edgeLabel(targetEdge), L.dock(global.WATStore.scene.layout, type, targetEdge));
        } catch (err) { global.WATApp && global.WATApp.toast(err.message); }
      }
    };

    global.addEventListener('pointermove', onMove, true);
    global.addEventListener('pointerup', onUp, true);
    global.addEventListener('pointercancel', onUp, true);
  }
  L.startPointerDrag = startPointerDrag;

  function buildZones() {
    return el('div.dropzones', { 'aria-hidden': 'true' }, ['left', 'right', 'top', 'bottom'].map((edge) =>
      el('div.dropzone', {
        data: { edge },
        ondragover: (e) => { e.preventDefault(); e.currentTarget.dataset.over = '1'; },
        ondragleave: (e) => delete e.currentTarget.dataset.over,
        ondrop: (e) => {
          e.preventDefault();
          const type = dockDrag.type || e.dataTransfer.getData('text/plain');
          dockDrag.end();
          if (!MODULES[type] || type === 'chart') return;
          try {
            commit(t(MODULES[type].en, MODULES[type].ko) + ' → ' + edgeLabel(edge), L.dock(global.WATStore.scene.layout, type, edge));
          } catch (err) { global.WATApp && global.WATApp.toast(err.message); }
        }
      }, el('span', edgeLabel(edge)))));
  }

  function moduleWrap(node, mod) {
    const spec = MODULES[node.module];
    const isChart = node.module === 'chart';
    const bar = el('header.mod-bar', {
      data: { draggable: isChart ? '0' : '1' },
      onpointerdown: (e) => {
        if (isChart || e.target.closest('button')) return;
        e.preventDefault();
        startPointerDrag(e, node.module);
      }
    },
      el('span.mod-grip', { html: icons.grip, 'aria-hidden': 'true' }),
      el('b', spec.en), el('i', '#' + node.id),
      isChart ? null : el('button', {
        type: 'button', title: t('Remove ' + spec.en, spec.ko + ' 떼기'), 'aria-label': t('Remove ' + spec.en, spec.ko + ' 떼기'), html: icons.close,
        onclick: () => commit(t('Remove ' + spec.en, spec.ko + ' 떼기'), L.undock(global.WATStore.scene.layout, node.module))
      }));
    const wrap = el('section.mod', { data: { mod: node.module, id: node.id }, 'aria-label': t(spec.en, spec.ko) }, bar, el('div.mod-body', mod.el));
    wrap.style.viewTransitionName = 'm-' + node.id.replace(/[^a-z0-9_-]/gi, '');
    return wrap;
  }

  function splitter(parent, index) {
    const bar = el('div.splitter', { data: { dir: parent.dir }, role: 'separator', 'aria-orientation': parent.dir === 'row' ? 'vertical' : 'horizontal' });
    bar.addEventListener('pointerdown', (e) => {
      if (hooks.layer() !== 1) return;
      e.preventDefault();
      const store = global.WATStore;
      const row = parent.dir === 'row';
      const box = bar.parentElement;
      const kids = Array.from(box.children).filter((c) => !c.classList.contains('splitter'));
      const hit = L.find(store.scene.layout, (n) => n.id === parent.id);
      if (!hit) return;
      const nodes = hit.node.children;
      const px = kids.map((k) => (row ? k.getBoundingClientRect().width : k.getBoundingClientRect().height));
      const fixed = nodes.map((n) => n.size != null);
      const barH = !row ? 20 : 0;
      nodes.forEach((n, i) => { if (fixed[i] && n.type === 'module') px[i] -= barH; });
      const lay = () => kids.forEach((k, i) => (k.style.flex = fixed[i] ? '0 0 ' + Math.round(px[i] + (nodes[i].type === 'module' ? barH : 0)) + 'px' : px[i] + ' 1 0'));
      const a = index - 1;
      const b = index;
      const start = row ? e.clientX : e.clientY;
      const a0 = px[a];
      const b0 = px[b];
      let moved = false;
      lay();
      bar.setPointerCapture(e.pointerId);
      bar.dataset.drag = '1';
      const move = (ev) => {
        let d = (row ? ev.clientX : ev.clientY) - start;
        d = clamp(d, -(a0 - 28), b0 - 28);
        if (Math.abs(d) > 1) moved = true;
        /* a fixed-size neighbour keeps its side; the flexible one absorbs */
        if (fixed[a] || !fixed[b]) px[a] = a0 + d;
        if (fixed[b] || !fixed[a]) px[b] = b0 - d;
        lay();
        hooks.onLayout();
      };
      const up = () => {
        bar.removeEventListener('pointermove', move);
        delete bar.dataset.drag;
        if (!moved) return;
        store.pushUndo('패널 크기');
        nodes.forEach((n, i) => {
          if (fixed[i]) { n.size = clamp(Math.round(px[i]), 20, 1200); delete n.flex; }
          else { n.flex = clamp(+(px[i] / 100).toFixed(2), 0.1, 20); delete n.size; }
        });
        store.emit('layout-resize');
      };
      bar.addEventListener('pointermove', move);
      bar.addEventListener('pointerup', up, { once: true });
      bar.addEventListener('pointercancel', up, { once: true });
    });
    return bar;
  }

  /* a fixed height grows by the Layer 1 title bar so the module body keeps its size */
  const flexOf = (node, parentDir) => (node.size == null ? (node.flex || 1) + ' 1 0'
    : '0 0 ' + (parentDir === 'col' && node.type === 'module' ? 'calc(' + node.size + 'px + var(--bar-h, 0px))' : node.size + 'px'));

  L.instances = instances;
  L.mount = function (stage, opts) {
    hooks = Object.assign(hooks, opts || {});
    host = el('div.layout');
    zones = buildZones();
    stage.append(host, zones);
  };
  L.render = function (scene, force) {
    if (!host) return false;
    const key = JSON.stringify(scene.layout);
    if (!force && key === lastKey) return false;
    lastKey = key;
    const used = new Set();
    const build = (node, parentDir) => {
      let box;
      if (node.type === 'split') {
        box = el('div.split', { data: { dir: node.dir, id: node.id } });
        node.children.forEach((c, i) => {
          if (i) box.append(splitter(node, i));
          box.append(build(c, node.dir));
        });
      } else {
        let inst = instances.get(node.module);
        if (!inst) {
          const mod = hooks.create(node.module, node);
          inst = { type: node.module, mod, wrap: null };
          instances.set(node.module, inst);
        }
        /* the wrapper carries the node id, so rebuild it when the id changes */
        if (!inst.wrap || inst.wrap.dataset.id !== node.id) inst.wrap = moduleWrap(node, inst.mod);
        inst.node = node;
        used.add(node.module);
        box = inst.wrap;
      }
      box.style.flex = flexOf(node, parentDir);
      return box;
    };
    fill(host, build(scene.layout));
    host.dataset.preset = scene.preset || 'zen';
    for (const [id, inst] of instances) {
      if (used.has(id)) continue;
      if (inst.mod.destroy) inst.mod.destroy();
      if (!inst.mod.keep) instances.delete(id);
    }
    hooks.onLayout();
    return true;
  };
  L.update = function (reason) {
    instances.forEach((inst) => {
      if (!inst.wrap || !inst.wrap.isConnected) return;
      try { inst.mod.update && inst.mod.update(reason, inst.node); } catch (e) { console.error('[module ' + inst.type + ']', e); }
    });
  };

  global.WATLayout = L;
})(window);
