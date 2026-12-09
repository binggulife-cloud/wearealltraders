/* ==========================================================================
   We Are All Traders — Canvas chart renderer (Fable 5.2 visual system)
   One deterministic renderer shared by the live canvas, PNG cards and WebM.
   Quiet ink-black / O'Neil paper chart: HLC bars, MA pair, rebased benchmark,
   RS pane, volume + volume MA, quarterly strip or panel, three annotation
   tiers (author teal · user blue · AI violet dash-dot with an [AI] badge),
   sandboxed indicator output, paper fills, and the replay veil. During replay
   nothing after the cursor bar is read, scaled or drawn.
   ========================================================================== */
(function (global) {
  'use strict';

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const MINUS = '−';
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function computeSMA(bars, period, key) {
    const out = new Array(bars.length).fill(null);
    const p = Math.max(2, Math.round(period));
    const k = key || 'c';
    let sum = 0;
    for (let i = 0; i < bars.length; i++) {
      sum += (bars[i][k] || 0);
      if (i >= p) sum -= (bars[i - p][k] || 0);
      if (i >= p - 1) out[i] = sum / p;
    }
    return out;
  }

  const fmt = {
    price(v) {
      if (v == null || !isFinite(v)) return '—';
      return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    },
    num(v, d) {
      if (v == null || !isFinite(v)) return '—';
      return v.toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
    },
    pct(v, d) {
      if (v == null || !isFinite(v)) return '—';
      const digits = d == null ? 1 : d;
      const r = +v.toFixed(digits);
      const body = Math.abs(r).toFixed(digits) + '%';
      return r > 0 ? '+' + body : r < 0 ? MINUS + body : body;
    },
    vol(v) {
      if (v == null || !isFinite(v)) return '—';
      if (v >= 1e9) return (v / 1e9).toFixed(2) + 'B';
      if (v >= 1e6) return (v / 1e6).toFixed(2) + 'M';
      if (v >= 1e3) return (v / 1e3).toFixed(0) + 'K';
      return String(Math.round(v));
    }
  };

  function hexA(hex, alpha, fallback) {
    if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return fallback;
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
  }

  function niceTicks(lo, hi, log, pixels, gap) {
    const want = Math.max(2, Math.floor(pixels / gap));
    const out = [];
    if (!(hi > lo) || !(lo > 0 || !log)) return out;
    if (log) {
      const steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8];
      const all = [];
      for (let e = Math.floor(Math.log10(lo)) - 1; e <= Math.ceil(Math.log10(hi)); e++) for (const s of steps) all.push(s * Math.pow(10, e));
      const inside = all.filter((v) => v >= lo && v <= hi);
      const skip = Math.max(1, Math.ceil(inside.length / want));
      for (let i = 0; i < inside.length; i += skip) out.push(inside[i]);
      return out;
    }
    const raw = (hi - lo) / want;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || raw;
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(+v.toFixed(6));
    return out;
  }

  const t = (en, ko) => (global.WATI18n ? global.WATI18n.t(en, ko) : en);
  const TOOL_HINT = {
    trend: ['Trendline: drag between two points', '추세선: 끌어서 두 점을 이으세요'],
    callout: ['Callout: click a bar and type a note · Enter', '콜아웃: 봉을 누르고 메모 한 줄 · Enter'],
    arrow: ['Arrow: drag to draw direction', '화살표: 끌어서 방향을 그리세요'],
    zone: ['Box Zone: drag to highlight a range', '박스: 끌어서 구간을 잡으세요'],
    hline: ['Pivot Line: click a price level', '피벗선: 가격을 누르면 수평선이 생겨요'],
    measure: ['Measure: drag for % change, bars & days', '측정자: 끌면 등락률 · 봉 수 · 일수를 잽니다']
  };

  const ChartEngine = {
    fmt,
    canvas: null,
    ctx: null,
    frameEl: null,
    legendEl: null,
    viewStart: 0,
    viewEnd: 79,
    hoverX: null,
    hoverY: null,
    hoverBar: null,
    pinnedCrosshair: null, // { bar, price, y } pinned via touch tap or long-press
    isDragging: false,
    dragStartX: 0,
    dragViewStart: 0,
    dragViewEnd: 0,
    priceScaleZoom: 1,
    axisDrag: null,       // { kind: 'price'|'time', ... }
    dividerDrag: null,    // { kind: 'rs'|'vol'|'fund', startY, startRatio, inner, innerAll, pushedUndo }
    annDrag: null,        // { id, startX, startY, startPrice, orig, moved, pushedUndo }
    _pointers: null,      // Map<pointerId, { x, y, type }> for multi-touch pinch-to-zoom
    _pinch: null,         // { dist, midX, startViewStart, startViewEnd, span }
    _touchMeta: null,     // { id, startX, startY, startTs, moved, longPressed }
    _longPressTimer: 0,
    _lastTap: null,       // { ts, x, y } for touch double-tap Auto-fit
    hoverDivider: null,
    hoverZone: null,
    tool: 'cursor',
    placeMode: null,
    drawDrag: null,       // { type, startX, startY, curX, curY }
    measure: null,        // { a:{bar,price}, b:{bar,price} } session only
    selectedId: null,
    indicatorResults: [], // [{ id, name, lines, bands, highlights, markers, badges }]
    sessionOverlays: [],  // temporary agent overlays from window.WAT.addOverlay
    revealAnim: null,
    _rafId: null,
    _lastLayout: null,
    _hits: [],
    _dividers: [],
    _legendKey: '',
    _hatch: null,

    init(canvasEl) {
      this.canvas = canvasEl;
      this.ctx = canvasEl.getContext('2d');
      this.frameEl = canvasEl.parentElement;
      this.legendEl = document.getElementById('chartLegend');
      this.resetView();
      this.bindEvents();
      this.resize(true); // synchronous first paint
      global.addEventListener('resize', () => this.resize());
      if (global.ResizeObserver) new ResizeObserver(() => this.resize(true)).observe(this.frameEl);
    },

    resize(syncDraw) {
      if (!this.canvas) return;
      const rect = this.frameEl.getBoundingClientRect();
      const w = Math.floor(rect.width);
      const h = Math.floor(rect.height);
      if (w < 40 || h < 40) return;
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      if (this.canvas.width !== w * dpr || this.canvas.height !== h * dpr) {
        this.canvas.width = w * dpr;
        this.canvas.height = h * dpr;
      } else if (syncDraw && this._lastLayout) return;
      if (syncDraw) this.draw();
      else this.requestDraw();
    },

    resetView() {
      const bars = global.WATStore.getActiveBars();
      const total = bars.length;
      if (!total) return;
      if (global.WATStore.workspace.tf === 'daily' && total > 240) {
        this.viewStart = Math.max(0, total - 240);
        this.viewEnd = total - 1;
      } else if (total > 260) {
        this.viewStart = Math.max(0, total - 190);
        this.viewEnd = total - 1;
      } else {
        this.viewStart = 0;
        this.viewEnd = total - 1;
      }
      this.priceScaleZoom = 1;
      this.pinnedCrosshair = null;
      this.hoverX = null;
      this.hoverY = null;
      this.measure = null;
      this.selectedId = null;
      this.requestDraw();
    },

    zoom(factor, anchorRatio) {
      const total = global.WATStore.getActiveBars().length;
      if (!total) return;
      const curSpan = Math.max(12, this.viewEnd - this.viewStart);
      const nextSpan = Math.max(18, Math.min(total - 1, Math.round(curSpan * factor)));
      const ratio = anchorRatio != null ? anchorRatio : 0.7;
      const anchor = this.viewStart + curSpan * ratio;
      let ns = Math.round(anchor - nextSpan * ratio);
      let ne = ns + nextSpan;
      if (ns < 0) { ns = 0; ne = Math.min(total - 1, nextSpan); }
      if (ne > total - 1) { ne = total - 1; ns = Math.max(0, ne - nextSpan); }
      this.viewStart = ns;
      this.viewEnd = ne;
      this.requestDraw();
    },

    pan(shift) {
      const total = global.WATStore.getActiveBars().length;
      const span = Math.max(10, this.viewEnd - this.viewStart);
      let ns = this.viewStart + shift;
      let ne = this.viewEnd + shift;
      if (ns < 0) { ns = 0; ne = Math.min(total - 1, span); }
      if (ne > total - 1) { ne = total - 1; ns = Math.max(0, ne - span); }
      this.viewStart = ns;
      this.viewEnd = ne;
    },

    ensureBarVisible(barIdx) {
      const total = global.WATStore.getActiveBars().length;
      if (!total) return;
      const span = Math.max(20, this.viewEnd - this.viewStart);
      if (barIdx < this.viewStart + 3) {
        this.viewStart = Math.max(0, barIdx - 6);
        this.viewEnd = Math.min(total - 1, this.viewStart + span);
      } else if (barIdx > this.viewEnd - 4) {
        this.viewEnd = Math.min(total - 1, barIdx + 8);
        this.viewStart = Math.max(0, this.viewEnd - span);
      }
    },

    triggerRevealAnimation(fromBar) {
      this.revealAnim = { startTs: performance.now(), duration: 520, fromBar };
      const tick = () => {
        if (!this.revealAnim) return;
        if (performance.now() - this.revealAnim.startTs >= this.revealAnim.duration) {
          this.revealAnim = null;
          this.requestDraw();
          return;
        }
        this.draw();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    },

    setTool(tool) {
      const next = Object.hasOwn(TOOL_HINT, tool) ? tool : 'cursor';
      this.tool = next;
      this.placeMode = next === 'cursor' ? null : next;
      this.drawDrag = null;
      this.measure = null;
      if (this.canvas) this.canvas.dataset.tool = next;
      const banner = document.getElementById('placeBanner');
      if (banner) {
        banner.hidden = next === 'cursor';
        const txt = document.getElementById('placeBannerText');
        const h = TOOL_HINT[next];
        if (txt) txt.textContent = h ? t(h[0], h[1]) : '';
      }
      if (global.WATApp && global.WATApp.onTool) global.WATApp.onTool(next);
      this.requestDraw();
    },

    setPlaceMode(type) {
      this.setTool(type && type !== 'move' ? type : 'cursor');
    },

    /* pixel → data. Never returns a bar beyond the replay cursor. */
    dataAt(x, y) {
      const L = this._lastLayout;
      if (!L) return null;
      const bar = clamp(Math.round(L.xToBar(x)), 0, L.last);
      const price = +L.yToPrice(clamp(y, L.priceTop, L.priceTop + L.priceH)).toFixed(2);
      return { bar, price };
    },

    hitDivider(p, tol) {
      const L = this._lastLayout;
      if (!L || p.x > L.plotW) return null;
      const pad = tol || 6;
      for (const d of this._dividers) {
        if (Math.abs(p.y - d.y) <= pad) return d;
      }
      return null;
    },

    updateHoverZone(p) {
      const c = this.canvas;
      const L = this._lastLayout;
      if (!c || !L || this.tool !== 'cursor') {
        this.hoverDivider = null;
        this.hoverZone = null;
        if (c) delete c.dataset.hoverZone;
        return;
      }
      let zone = null;
      let divKind = null;
      if (p.x > L.plotW && p.y >= L.priceTop && p.y <= L.priceTop + L.priceH) {
        zone = 'price-axis';
      } else if (p.y >= L.timeY && p.x <= L.plotW) {
        zone = 'time-axis';
      } else {
        const d = this.hitDivider(p);
        if (d) {
          zone = 'divider';
          divKind = d.kind;
        } else if (this.hit(p)) {
          zone = 'ann';
        }
      }
      this.hoverDivider = divKind;
      this.hoverZone = zone;
      if (zone) c.dataset.hoverZone = zone;
      else delete c.dataset.hoverZone;
    },

    bindEvents() {
      const c = this.canvas;
      this._pointers = new Map();
      const pos = (e) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      const clearLongPress = () => {
        if (this._longPressTimer) { clearTimeout(this._longPressTimer); this._longPressTimer = 0; }
      };
      const pinCrosshairAt = (p) => {
        const L = this._lastLayout;
        if (!L) return;
        const bar = clamp(Math.round(L.xToBar(clamp(p.x, L.padL, L.plotW))), 0, L.last);
        const y = clamp(p.y, L.priceTop, L.timeY);
        const price = +L.yToPrice(clamp(y, L.priceTop, L.priceTop + L.priceH)).toFixed(2);
        this.pinnedCrosshair = { bar, price, y };
        this.hoverX = L.barToX(bar);
        this.hoverY = y;
      };
      const startPinch = () => {
        const L = this._lastLayout;
        if (!L || this._pointers.size < 2) return;
        clearLongPress();
        this.isDragging = false;
        this.axisDrag = null;
        this.dividerDrag = null;
        this.annDrag = null;
        this.drawDrag = null;
        this._touchMeta = null;
        this.pinnedCrosshair = null;
        this.hoverX = null;
        this.hoverY = null;
        c.classList.remove('dragging');
        const pts = Array.from(this._pointers.values());
        const dist = Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
        const midX = (pts[0].x + pts[1].x) / 2;
        this._pinch = {
          dist,
          midRatio: clamp(midX / Math.max(1, L.plotW), 0.05, 0.95),
          startViewStart: this.viewStart,
          startViewEnd: this.viewEnd,
          span: Math.max(12, this.viewEnd - this.viewStart)
        };
      };

      c.addEventListener('wheel', (e) => {
        e.preventDefault();
        const L = this._lastLayout;
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && L) {
          this.pan(Math.round(e.deltaX / Math.max(1, L.barStep)));
          this.requestDraw();
          return;
        }
        const rect = c.getBoundingClientRect();
        const ratio = clamp((e.clientX - rect.left) / rect.width, 0.05, 0.95);
        this.zoom(e.deltaY > 0 ? 1.15 : 0.86, ratio);
      }, { passive: false });

      c.addEventListener('pointerdown', (e) => {
        if ((e.pointerType !== 'touch' && e.button !== 0) || !this._lastLayout) return;
        c.focus({ preventScroll: true });
        const p = pos(e);
        const L = this._lastLayout;
        const isTouch = e.pointerType === 'touch';
        if (isTouch) {
          this._pointers.set(e.pointerId, { x: p.x, y: p.y, type: 'touch' });
          if (this._pointers.size >= 2) {
            try { c.setPointerCapture(e.pointerId); } catch (_) {}
            startPinch();
            this.requestDraw();
            return;
          }
        }
        const tool = this.tool;
        const axisPad = isTouch ? 10 : 0;
        if (tool === 'cursor') {
          this.measure = null;
          /* 1. Right Price Axis vertical drag → price scale zoom */
          if (p.x > L.plotW - axisPad && p.y >= L.priceTop && p.y <= L.priceTop + L.priceH) {
            this.axisDrag = { kind: 'price', startX: p.x, startY: p.y, startZoom: this.priceScaleZoom, moved: false, isTouch };
            c.dataset.hoverZone = 'price-axis';
            c.setPointerCapture(e.pointerId);
            this.requestDraw();
            return;
          }
          /* 2. Bottom Time Axis horizontal drag → bar density zoom */
          if (p.y >= L.timeY - axisPad && p.x <= L.plotW) {
            this.axisDrag = {
              kind: 'time',
              startX: p.x,
              startY: p.y,
              startSpan: Math.max(12, this.viewEnd - this.viewStart),
              startEnd: this.viewEnd,
              moved: false,
              isTouch
            };
            c.dataset.hoverZone = 'time-axis';
            c.setPointerCapture(e.pointerId);
            this.requestDraw();
            return;
          }
          /* 3. Internal panel divider drag (Price ↔ RS ↔ Volume ↔ Earnings) */
          const div = this.hitDivider(p, isTouch ? 14 : 6);
          if (div) {
            const panels = global.WATStore.scene.panels || {};
            const startRatio = div.kind === 'rs'
              ? (panels.rsRatio == null ? 12 : panels.rsRatio)
              : div.kind === 'vol'
                ? (panels.volumeRatio || 15)
                : (panels.fundamentalsRatio == null ? 11 : panels.fundamentalsRatio);
            this.dividerDrag = {
              kind: div.kind,
              startY: p.y,
              startRatio,
              inner: div.inner,
              innerAll: div.innerAll,
              pushedUndo: false
            };
            this.hoverDivider = div.kind;
            c.dataset.hoverZone = 'divider';
            c.setPointerCapture(e.pointerId);
            this.requestDraw();
            return;
          }
          /* 4. Direct drag-move of existing drawings / annotations */
          const hitId = this.hit(p);
          this.selectedId = hitId;
          if (hitId) {
            const store = global.WATStore;
            const ann = store.getMotionAnnotations().find((a) => a.id === hitId);
            if (ann) {
              const startData = this.dataAt(p.x, p.y);
              this.annDrag = {
                id: hitId,
                startX: p.x,
                startY: p.y,
                startPrice: startData ? startData.price : 1,
                orig: JSON.parse(JSON.stringify(ann)),
                moved: false,
                pushedUndo: false
              };
              c.dataset.hoverZone = 'ann';
              c.setPointerCapture(e.pointerId);
              this.requestDraw();
              return;
            }
          }
          /* 5. Main chart body pan (+ touch tap/long-press crosshair pin) */
          if (isTouch) {
            clearLongPress();
            this._touchMeta = { id: e.pointerId, startX: p.x, startY: p.y, startTs: performance.now(), moved: false, longPressed: false };
            this._longPressTimer = setTimeout(() => {
              this._longPressTimer = 0;
              if (this._touchMeta && this._touchMeta.id === e.pointerId && !this._touchMeta.moved && !this._pinch) {
                this._touchMeta.longPressed = true;
                this.isDragging = false;
                c.classList.remove('dragging');
                pinCrosshairAt(p);
                this.requestDraw();
              }
            }, 380);
          } else {
            this.pinnedCrosshair = null;
          }
          this.isDragging = true;
          this.dragStartX = e.clientX;
          this.dragViewStart = this.viewStart;
          this.dragViewEnd = this.viewEnd;
          c.classList.add('dragging');
          c.setPointerCapture(e.pointerId);
        } else if (tool === 'hline') {
          const a = this.dataAt(p.x, p.y);
          if (a) this.addDrawing('hline', a, a);
          this.setTool('cursor');
        } else if (tool === 'callout') {
          const a = this.dataAt(p.x, p.y);
          if (a) this.askCallout(p, a);
        } else {
          this.drawDrag = { type: tool, startX: p.x, startY: p.y, curX: p.x, curY: p.y };
          c.setPointerCapture(e.pointerId);
        }
        this.requestDraw();
      });

      c.addEventListener('pointermove', (e) => {
        const p = pos(e);
        const L = this._lastLayout;
        const isTouch = e.pointerType === 'touch';
        if (isTouch && this._pointers.has(e.pointerId)) {
          this._pointers.set(e.pointerId, { x: p.x, y: p.y, type: 'touch' });
        }
        /* Two-finger pinch-to-zoom on X axis */
        if (this._pinch && this._pointers.size >= 2 && L) {
          const total = global.WATStore.getActiveBars().length;
          if (total > 12) {
            const pts = Array.from(this._pointers.values());
            const curDist = Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
            const scale = this._pinch.dist / curDist;
            const nextSpan = clamp(Math.round(this._pinch.span * scale), 16, total - 1);
            const anchor = this._pinch.startViewStart + this._pinch.span * this._pinch.midRatio;
            let ns = Math.round(anchor - nextSpan * this._pinch.midRatio);
            let ne = ns + nextSpan;
            if (ns < 0) { ns = 0; ne = Math.min(total - 1, nextSpan); }
            if (ne > total - 1) { ne = total - 1; ns = Math.max(0, ne - nextSpan); }
            this.viewStart = ns;
            this.viewEnd = ne;
            this.requestDraw();
          }
          return;
        }
        if (isTouch && this._touchMeta && this._touchMeta.id === e.pointerId) {
          if (this._touchMeta.longPressed) {
            pinCrosshairAt(p);
            this.requestDraw();
            return;
          }
          if (Math.hypot(p.x - this._touchMeta.startX, p.y - this._touchMeta.startY) > 8) {
            this._touchMeta.moved = true;
            clearLongPress();
            this.pinnedCrosshair = null;
          }
        }
        if (!isTouch) {
          this.hoverX = p.x;
          this.hoverY = p.y;
          this.pinnedCrosshair = null;
        } else if (!this.pinnedCrosshair) {
          this.hoverX = null;
          this.hoverY = null;
        }
        if (this.axisDrag && L) {
          if (Math.hypot(p.x - this.axisDrag.startX, p.y - this.axisDrag.startY) > 6) this.axisDrag.moved = true;
          if (this.axisDrag.kind === 'price') {
            const dy = p.y - this.axisDrag.startY;
            this.priceScaleZoom = clamp(this.axisDrag.startZoom * Math.exp(-dy * 0.008), 0.25, 4.0);
          } else if (this.axisDrag.kind === 'time') {
            const total = global.WATStore.getActiveBars().length;
            if (total > 12) {
              const dx = p.x - this.axisDrag.startX;
              const nextSpan = clamp(Math.round(this.axisDrag.startSpan * Math.exp(-dx * 0.006)), 18, total - 1);
              this.viewEnd = clamp(this.axisDrag.startEnd, nextSpan, total - 1);
              this.viewStart = Math.max(0, this.viewEnd - nextSpan);
            }
          }
          this.requestDraw();
          return;
        }
        if (this.dividerDrag && L) {
          const d = this.dividerDrag;
          const dy = p.y - d.startY;
          if (Math.abs(dy) >= 2) {
            const store = global.WATStore;
            if (!d.pushedUndo) {
              store.pushUndo(t('Resize chart panel', '차트 패널 높이 조절'));
              d.pushedUndo = true;
            }
            const base = d.kind === 'fund' ? Math.max(120, d.innerAll) : Math.max(120, d.inner);
            const deltaPct = (-dy / base) * 100;
            if (d.kind === 'rs') {
              store.scene.panels.rsRatio = Math.round(clamp(d.startRatio + deltaPct, 4, 30));
            } else if (d.kind === 'vol') {
              store.scene.panels.volumeRatio = Math.round(clamp(d.startRatio + deltaPct, 8, 34));
            } else if (d.kind === 'fund') {
              if (store.scene.ui.fund === 'strip') store.scene.ui.fund = 'panel';
              store.scene.panels.fundamentalsRatio = Math.round(clamp(d.startRatio + deltaPct, 4, 28));
            }
          }
          this.requestDraw();
          return;
        }
        if (this.annDrag && L) {
          const ad = this.annDrag;
          if (Math.hypot(p.x - ad.startX, p.y - ad.startY) > 3) {
            const store = global.WATStore;
            const list = store.getMotionAnnotations();
            const ann = list.find((a) => a.id === ad.id);
            if (ann) {
              if (!ad.pushedUndo) {
                store.pushUndo(t('Move annotation', '주석 위치 이동'));
                ad.pushedUndo = true;
              }
              ad.moved = true;
              const dBar = Math.round(L.xToBar(p.x) - L.xToBar(ad.startX));
              const curPrice = L.yToPrice(clamp(p.y, L.priceTop, L.priceTop + L.priceH));
              const useLog = store.scene.scale !== 'linear';
              const scaleP = (v) => {
                if (v == null || !isFinite(v)) return v;
                const next = useLog ? v * (curPrice / Math.max(1e-6, ad.startPrice)) : v + (curPrice - ad.startPrice);
                return +Math.max(0.01, next).toFixed(2);
              };
              const maxB = Math.max(0, L.last);
              const shiftB = (v) => (v == null ? v : clamp(Math.round(v + dBar), 0, maxB));
              const o = ad.orig;
              if (ann.type === 'hline') {
                ann.price = scaleP(o.price);
              } else if (ann.type === 'trend' || (ann.type === 'arrow' && o.tailBar != null)) {
                ann.tailBar = shiftB(o.tailBar);
                ann.barIndex = shiftB(o.barIndex);
                ann.peakBar = Math.max(ann.tailBar, ann.barIndex);
                ann.tailPrice = scaleP(o.tailPrice);
                ann.price = scaleP(o.price);
              } else if (ann.type === 'zone') {
                ann.startBar = shiftB(o.startBar);
                ann.endBar = shiftB(o.endBar);
                ann.peakBar = ann.endBar;
                ann.barIndex = ann.endBar;
                ann.priceTop = scaleP(o.priceTop);
                ann.priceBottom = scaleP(o.priceBottom);
                ann.price = ann.priceTop;
              } else {
                ann.barIndex = shiftB(o.barIndex != null ? o.barIndex : o.peakBar);
                ann.peakBar = ann.barIndex;
                ann.startBar = Math.max(0, ann.barIndex - 2);
                ann.price = scaleP(o.price);
              }
            }
          }
          this.requestDraw();
          return;
        }
        if (this.drawDrag) {
          this.drawDrag.curX = p.x;
          this.drawDrag.curY = p.y;
        } else if (this.isDragging && L) {
          const dx = e.clientX - this.dragStartX;
          const shift = Math.round(-dx / Math.max(0.5, L.barStep));
          this.viewStart = this.dragViewStart;
          this.viewEnd = this.dragViewEnd;
          this.pan(shift);
        } else if (!isTouch) {
          this.updateHoverZone(p);
        }
        this.requestDraw();
      });

      const endPointer = (e) => {
        clearLongPress();
        const isTouch = e && e.pointerType === 'touch';
        const p = e ? pos(e) : null;
        if (e && this._pointers.has(e.pointerId)) this._pointers.delete(e.pointerId);
        if (this._pinch) {
          if (this._pointers.size < 2) this._pinch = null;
          this.requestDraw();
          return;
        }
        if (this.axisDrag) {
          const ad = this.axisDrag;
          this.axisDrag = null;
          if (ad.isTouch && !ad.moved && p) {
            const now = performance.now();
            if (this._lastTap && (now - this._lastTap.ts) < 340 && Math.hypot(p.x - this._lastTap.x, p.y - this._lastTap.y) < 34) {
              this._lastTap = null;
              if (ad.kind === 'price') this.priceScaleZoom = 1;
              else this.resetView();
            } else {
              this._lastTap = { ts: now, x: p.x, y: p.y };
            }
          }
          this.requestDraw();
          return;
        }
        if (this.dividerDrag) {
          const pushed = this.dividerDrag.pushedUndo;
          this.dividerDrag = null;
          if (pushed) global.WATStore.emit('panels');
          this.requestDraw();
          return;
        }
        if (this.annDrag) {
          const moved = this.annDrag.moved;
          this.annDrag = null;
          if (moved) global.WATStore.emit('motion-annotations');
          this.requestDraw();
          return;
        }
        if (this.drawDrag) {
          const d = this.drawDrag;
          this.drawDrag = null;
          const a = this.dataAt(d.startX, d.startY);
          const b = this.dataAt(d.curX, d.curY);
          const dragged = Math.hypot(d.curX - d.startX, d.curY - d.startY) > 6;
          if (a && b && dragged) {
            if (d.type === 'measure') this.measure = { a, b };
            else {
              this.addDrawing(d.type, a, b);
              this.setTool('cursor');
            }
          }
          this.requestDraw();
          return;
        }
        const meta = (isTouch && this._touchMeta && e && this._touchMeta.id === e.pointerId) ? this._touchMeta : null;
        if (meta) this._touchMeta = null;
        if (this.isDragging) {
          this.isDragging = false;
          c.classList.remove('dragging');
        }
        if (meta && !meta.moved && !meta.longPressed && p && this._lastLayout) {
          const now = performance.now();
          const L = this._lastLayout;
          if (this._lastTap && (now - this._lastTap.ts) < 340 && Math.hypot(p.x - this._lastTap.x, p.y - this._lastTap.y) < 34) {
            this._lastTap = null;
            this.pinnedCrosshair = null;
            this.hoverX = null;
            this.hoverY = null;
            if (p.x > L.plotW - 10 && p.y <= L.priceTop + L.priceH) this.priceScaleZoom = 1;
            else this.resetView();
          } else {
            this._lastTap = { ts: now, x: p.x, y: p.y };
            if (p.x <= L.plotW && p.y <= L.timeY) {
              if (this.pinnedCrosshair && Math.abs(L.barToX(this.pinnedCrosshair.bar) - p.x) < Math.max(18, L.barStep * 1.5)) {
                this.pinnedCrosshair = null;
                this.hoverX = null;
                this.hoverY = null;
              } else {
                pinCrosshairAt(p);
              }
            }
          }
          this.requestDraw();
        }
      };
      c.addEventListener('pointerup', endPointer);
      c.addEventListener('pointercancel', (e) => {
        clearLongPress();
        if (e && this._pointers.has(e.pointerId)) this._pointers.delete(e.pointerId);
        if (this._pointers.size < 2) this._pinch = null;
        this._touchMeta = null;
        this.axisDrag = null;
        this.dividerDrag = null;
        this.annDrag = null;
        this.drawDrag = null;
        this.isDragging = false;
        c.classList.remove('dragging');
        this.requestDraw();
      });
      c.addEventListener('pointerleave', (e) => {
        if (e && e.pointerType === 'touch') return;
        if (!this.pinnedCrosshair) {
          this.hoverX = null;
          this.hoverY = null;
          this.hoverBar = null;
        }
        this.hoverDivider = null;
        this.hoverZone = null;
        delete c.dataset.hoverZone;
        this.requestDraw();
      });
      c.addEventListener('dblclick', (e) => {
        const p = pos(e);
        const L = this._lastLayout;
        if (L && p.x > L.plotW && p.y <= L.priceTop + L.priceH) {
          this.priceScaleZoom = 1;
          this.requestDraw();
          return;
        }
        this.resetView();
      });
      c.addEventListener('keydown', (e) => {
        if ((e.key === 'Delete' || e.key === 'Backspace') && this.selectedId) {
          e.preventDefault();
          this.removeAnnotation(this.selectedId);
        }
      });
    },

    hit(p) {
      const seg = (a, b) => {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = dx * dx + dy * dy || 1;
        const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len, 0, 1);
        return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
      };
      for (const h of this._hits.slice().reverse()) {
        let dist = 99;
        if (h.kind === 'hl') dist = Math.abs(p.y - h.y);
        else if (h.kind === 'box') dist = p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h ? 0 : 99;
        else if (h.kind === 'rect') dist = Math.min(seg({ x: h.x, y: h.y }, { x: h.x + h.w, y: h.y }), seg({ x: h.x + h.w, y: h.y }, { x: h.x + h.w, y: h.y + h.h }), seg({ x: h.x + h.w, y: h.y + h.h }, { x: h.x, y: h.y + h.h }), seg({ x: h.x, y: h.y + h.h }, { x: h.x, y: h.y }));
        else dist = seg(h.a, h.b);
        if (dist < 6) return h.id;
      }
      return null;
    },

    removeAnnotation(id) {
      const store = global.WATStore;
      const cid = store.workspace.chartId;
      const list = store.getMotionAnnotations(cid);
      if (!list.some((a) => a.id === id)) return;
      store.pushUndo('드로잉 삭제');
      store.scene.motionAnnotations[cid] = list.filter((a) => a.id !== id);
      this.selectedId = null;
      store.emit('motion-annotations');
    },

    addDrawing(type, a, b, text) {
      const store = global.WATStore;
      const bars = store.getActiveBars();
      const n = bars.length;
      const lo = Math.min(a.bar, b.bar);
      const hi = Math.max(a.bar, b.bar);
      const ann = {
        id: 'ann-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        type, tier: 'user', _rawBar: true, tf: store.workspace.tf,
        label: String(text || '').slice(0, 50), sub: ''
      };
      if (type === 'callout') {
        Object.assign(ann, { startBar: Math.max(0, a.bar - 2), endBar: n - 1, peakBar: a.bar, barIndex: a.bar, price: a.price });
      } else if (type === 'arrow' || type === 'trend') {
        Object.assign(ann, {
          tailBar: a.bar, tailPrice: a.price, barIndex: b.bar, price: b.price, peakBar: hi,
          startBar: hi, endBar: n - 1
        });
      } else if (type === 'zone') {
        Object.assign(ann, {
          startBar: lo, endBar: Math.max(hi, lo + 1), peakBar: hi, barIndex: hi, hold: true,
          priceTop: Math.max(a.price, b.price), priceBottom: Math.min(a.price, b.price), price: Math.max(a.price, b.price)
        });
      } else if (type === 'hline') {
        Object.assign(ann, { startBar: a.bar, endBar: n - 1, peakBar: a.bar, barIndex: a.bar, price: a.price });
      } else return null;
      store.pushUndo('드로잉 추가');
      store.getMotionAnnotations().push(ann);
      store.emit('motion-annotations');
      return ann;
    },

    askCallout(p, at) {
      const frame = this.frameEl;
      const old = frame.querySelector('.callout-input');
      if (old) old.remove();
      const input = document.createElement('input');
      input.className = 'callout-input';
      input.type = 'text';
      input.maxLength = 48;
      input.placeholder = t('Short note · Enter', '메모 한 줄 · Enter');
      input.setAttribute('aria-label', t('Callout note', '콜아웃 메모'));
      input.style.left = clamp(p.x + 18, 4, Math.max(4, frame.clientWidth - 230)) + 'px';
      input.style.top = clamp(p.y - 40, 4, Math.max(4, frame.clientHeight - 34)) + 'px';
      let done = false;
      const commit = (save) => {
        if (done) return;
        done = true;
        const text = input.value.trim();
        input.remove();
        if (save && text) this.addDrawing('callout', at, at, text);
        this.setTool('cursor');
      };
      input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.isComposing) commit(true);
        if (e.key === 'Escape') commit(false);
      });
      input.addEventListener('blur', () => commit(true));
      frame.append(input);
      requestAnimationFrame(() => input.focus());
    },

    requestDraw() {
      if (this._rafId) return;
      this._rafId = requestAnimationFrame(() => {
        this._rafId = null;
        this.draw();
      });
    },

    draw() {
      if (!this.canvas || !this.ctx) return;
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const w = this.canvas.width / dpr;
      const h = this.canvas.height / dpr;
      this.ctx.save();
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this._lastLayout = this.renderToContext(this.ctx, w, h, {
        interactive: true,
        hoverX: this.hoverX,
        hoverY: this.hoverY
      });
      this.ctx.restore();
      this.updateLegend();
    },

    /* DOM legend: crisp and selectable. Reads only the bar under the cursor or the last known bar. */
    updateLegend() {
      const host = this.legendEl;
      const L = this._lastLayout;
      if (!host || !global.WATDom) return;
      if (!L) { host.replaceChildren(); return; }
      const store = global.WATStore;
      const scene = store.scene;
      const ws = store.workspace;
      const chart = store.getActiveChart();
      const bars = store.getActiveBars();
      const i = L.readout;
      const ov = scene.overlays;
      const blind = store.isBlind();
      const hide = store.blind60Active();
      const plate = scene.ui && scene.ui.frame === 'plate';
      const key = [i, chart.chartId, ws.tf, blind, hide, plate, ov.maShort, ov.maLong, ov.sp500, ov.rs, L.shortPeriod, L.longPeriod, bars.length].join('|');
      if (key === this._legendKey) return;
      this._legendKey = key;
      const el = global.WATDom.el;
      const k = bars[i];
      if (!k) { host.replaceChildren(); return; }
      const prev = bars[i - 1] || k;
      const chg = (k.c / prev.c - 1) * 100;
      const weekly = ws.tf !== 'daily';
      const kv = (name, v) => el('span.kv', el('i', { text: name }), el('b', { text: v }));
      const sw = (cls, name, v) => el('span.kv.sw-' + cls, el('u'), el('i', { text: name }), el('b', { text: v }));
      const row2 = [];
      if (ov.maShort && L.maShort[i] != null) row2.push(sw('fast', 'MA' + L.shortPeriod, fmt.price(L.maShort[i])));
      if (ov.maLong && !hide && L.maLong[i] != null) row2.push(sw('slow', 'MA' + L.longPeriod, fmt.price(L.maLong[i])));
      if (ov.sp500 && !hide && k.benchmark != null) row2.push(sw('bench', 'S&P500', fmt.num(k.benchmark, 0)));
      if (ov.rs && !hide && k.rs != null) row2.push(sw('rs', 'RS', k.rs.toFixed(0)));
      if (k.v != null) row2.push(kv('VOL', fmt.vol(k.v)));
      const sym = blind ? 'BLIND' : (chart.sourceId === 'local' ? chart.title : chart.chartId);
      host.replaceChildren(
        el('div.lg-row',
          plate && !blind ? null : el('span.lg-sym', el('b', { text: sym }), el('i', { text: (weekly ? '1W' : '1D') + ' · ' + (blind ? '????' : (chart.exchange || 'LOCAL')) })),
          kv('O', k.o != null ? fmt.price(k.o) : '—'), kv('H', fmt.price(k.h)), kv('L', fmt.price(k.l)), kv('C', fmt.price(k.c)),
          el('b.chg.' + (chg >= 0 ? 'pos' : 'neg'), { text: fmt.pct(chg, 2) }),
          el('span.lg-date', { text: blind ? 'BAR #' + i : k.date })),
        el('div.lg-row.lg-sub', row2));
    },

    renderToContext(ctx, width, height, opts) {
      const o = opts || {};
      const store = global.WATStore;
      const scene = store.scene;
      const ws = store.workspace;
      const chart = store.getActiveChart();
      const bars = store.getActiveBars();
      const pal = store.THEME_PALETTES[scene.theme] || store.THEME_PALETTES['pirate-night'];
      const st = scene.style || {};
      const ov = scene.overlays || {};
      const ui = scene.ui || store.defaultUi();
      const isDark = !store.THEMES[scene.theme] || store.THEMES[scene.theme].mode !== 'paper';
      const card = Boolean(o.card);
      const P = {
        plot: st.plotBg || pal.plotBg, grid: pal.gridMinor, grid2: pal.gridMajor,
        axis: pal.axisMuted, axis2: pal.axis,
        up: st.barUp || pal.barUp, down: st.barDown || pal.barDown,
        volMa: pal.volMa, maFast: st.maShortColor || pal.maShort, maSlow: st.maLongColor || pal.maLong,
        rs: st.rsColor || pal.rs, bench: st.sp500Color || pal.sp500, pivot: st.pivotColor || pal.pivot,
        user: pal.noteUser, ai: pal.noteAi, buy: pal.tradeBuy, sell: pal.tradeSell,
        veil: pal.maskBg, hatch: pal.maskHatch, cross: pal.crosshair, tagBg: pal.tooltipBg, tagFg: pal.tooltipText,
        amber: pal.amber, ink: pal.ink, mute: pal.mute
      };
      P.volUp = hexA(P.up, pal.volUpAlpha || (isDark ? 0.26 : 0.4), pal.volUp);
      P.volDown = hexA(P.down, pal.volDownAlpha || (isDark ? 0.5 : 0.55), pal.volDown);
      const F = store.fontsFor(scene.theme);
      const fMono = F.mono;
      const fUi = F[ui.font] || F.grotesk;
      const plate = ui.frame === 'plate' && !card;
      const fCall = plate ? F.serif : fUi;

      ctx.fillStyle = P.plot;
      ctx.fillRect(0, 0, width, height);
      if (!chart || !bars.length) return null;
      const n = bars.length;
      const weekly = ws.tf !== 'daily';

      /* ---- what is knowable right now ---- */
      const hide = store.blind60Active() && o.forceBlind !== false; // 60s blind: no hints at all
      const replayActive = o.forceReplayBar != null ? true : Boolean(ws.replayActive || store.blind60Active());
      const replayFloat = o.forceReplayBar != null ? o.forceReplayBar : ws.replayBar;
      const last = replayActive ? clamp(Math.floor(replayFloat), Math.min(5, n - 1), n - 1) : n - 1;
      const blind = o.forceBlind != null ? o.forceBlind : store.isBlind();
      const curDate = bars[last].date;
      const known = (date) => !replayActive || !date || date <= curDate;

      /* ---- geometry ---- */
      const vStart = clamp(o.viewStart != null ? o.viewStart : this.viewStart, 0, n - 1);
      const vEnd = clamp(o.viewEnd != null ? o.viewEnd : this.viewEnd, vStart, n - 1);
      const count = Math.max(10, vEnd - vStart + 1);
      const rpad = card ? 1.5 : Math.max(2, count * 0.035);
      const axisW = card ? 54 : clamp(Math.round(ui.axisWidth || 64), 48, 96);
      const timeH = card ? 20 : 24;
      const plotX = 0;
      const plotW = Math.max(60, width - axisW);
      const barStep = plotW / (count + rpad + 0.5);
      const X = (i) => plotX + (i - vStart + 1) * barStep;
      const xToBar = (x) => (x - plotX) / barStep + vStart - 1;

      const funds = Array.isArray(chart.fundamentals) ? chart.fundamentals : [];
      const panels = scene.panels || {};
      const fundRatio = panels.fundamentalsRatio == null ? 11 : panels.fundamentalsRatio;
      const fundMode = card || hide || !funds.length || fundRatio <= 0 || (ui.fund !== 'strip' && ui.fund !== 'panel') ? 'off' : ui.fund;
      const innerAll = height - timeH;
      const fundH = fundMode === 'strip' ? 36 : fundMode === 'panel' ? Math.max(76, Math.round(innerAll * clamp(fundRatio, 0, 28) / 100)) : 0;
      const inner = innerAll - fundH;
      const volH = Math.round(inner * clamp(panels.volumeRatio || 15, 8, 34) / 100);
      const rsRatio = panels.rsRatio == null ? 12 : panels.rsRatio;
      const rsOn = Boolean(ov.rs) && !card && !hide && rsRatio > 0 && bars[last].rs != null;
      const rsH = rsOn ? Math.round(inner * clamp(rsRatio, 4, 30) / 100) : 0;
      const priceTop = 0;
      const priceH = Math.max(40, inner - volH - rsH);
      const rsTop = priceTop + priceH;
      const volTop = rsTop + rsH;
      const fundTop = volTop + volH;
      const timeY = fundTop + fundH;
      const ax = plotX + plotW;

      const i0 = vStart;
      const i1 = Math.min(vEnd, last);
      let lo = Infinity;
      let hi = -Infinity;
      let vmax = 0;
      let rlo = Infinity;
      let rhi = -Infinity;
      for (let i = i0; i <= i1; i++) {
        const k = bars[i];
        if (k.l < lo) lo = k.l;
        if (k.h > hi) hi = k.h;
        if ((k.v || 0) > vmax) vmax = k.v;
        if (k.rs != null) { if (k.rs < rlo) rlo = k.rs; if (k.rs > rhi) rhi = k.rs; }
      }
      if (!isFinite(lo) || !isFinite(hi)) { lo = 1; hi = 2; }
      const useLog = scene.scale !== 'linear';
      const f = useLog ? (v) => Math.log(Math.max(1e-6, v)) : (v) => v;
      const span = f(hi) - f(lo) || Math.abs(f(hi)) * 0.02 || 1;
      const headroom = card ? 0.08 : Math.max(0.09, (width < 560 ? 108 : 72) / Math.max(120, priceH));
      const rawTop = f(hi) + span * headroom;
      const rawBot = f(lo) - span * 0.07;
      const pZoom = o.interactive ? clamp(this.priceScaleZoom || 1, 0.25, 4.0) : 1;
      const mid = (rawTop + rawBot) / 2;
      const half = ((rawTop - rawBot) / 2) / pZoom;
      const top = mid + half;
      const bot = mid - half;
      const Y = (p) => priceTop + ((top - f(p)) / (top - bot)) * priceH;
      const yToPrice = (y) => { const t = top - ((y - priceTop) / priceH) * (top - bot); return useLog ? Math.exp(t) : t; };
      const lowP = yToPrice(priceTop + priceH);
      const highP = yToPrice(priceTop);
      const rspan = rhi - rlo || 1;
      const YR = (r) => rsTop + 5 + (1 - (r - rlo) / rspan) * (rsH - 10);
      const YV = (v) => volTop + volH - ((v || 0) / (vmax || 1)) * (volH - 6);

      const shortPeriod = weekly ? (st.maShortPeriod || 10) : Math.round((st.maShortPeriod || 10) * 5);
      const longPeriod = weekly ? (st.maLongPeriod || 40) : Math.round((st.maLongPeriod || 40) * 5);
      const maShort = computeSMA(bars, shortPeriod);
      const maLong = computeSMA(bars, longPeriod);
      const volMa = computeSMA(bars, weekly ? 10 : 50, 'v');

      /* ---- pen helpers ---- */
      const px = (v) => Math.round(v) + 0.5;
      const mono = (size, w) => { ctx.font = (w || 500) + ' ' + size + 'px ' + fMono; };
      const uiFont = (size, w) => { ctx.font = (w || 500) + ' ' + size + 'px ' + fUi; };
      const line = (pts, color, lw, dash) => {
        ctx.beginPath();
        let pen = false;
        for (const pt of pts) {
          if (pt[1] == null || !isFinite(pt[1])) { pen = false; continue; }
          if (pen) ctx.lineTo(pt[0], pt[1]); else ctx.moveTo(pt[0], pt[1]);
          pen = true;
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = lw;
        ctx.setLineDash(dash || []);
        ctx.stroke();
        ctx.setLineDash([]);
      };
      const halo = (text, x, y, color) => {
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = P.plot;
        ctx.strokeText(text, x, y);
        ctx.fillStyle = color;
        ctx.fillText(text, x, y);
      };
      const series = (arr, yf) => { const pts = []; for (let i = i0; i <= i1; i++) pts.push([X(i), arr[i] == null ? null : yf(arr[i])]); return pts; };
      const diamond = (x, y, r) => { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); };
      const arrowHead = (fromX, fromY, toX, toY, color, lw, size) => {
        const ang = Math.atan2(toY - fromY, toX - fromX);
        const s = size || 8;
        line([[toX - s * Math.cos(ang - 0.42), toY - s * Math.sin(ang - 0.42)], [toX, toY], [toX - s * Math.cos(ang + 0.42), toY - s * Math.sin(ang + 0.42)]], color, lw);
      };

      /* ---- watermark ---- */
      if (ui.watermark && !card && !plate && !blind) {
        const mark = chart.sourceId === 'local' ? String(chart.symbol || chart.title || '').slice(0, 10) : chart.chartId;
        if (mark && mark.length <= 10) {
          ctx.save();
          ctx.textAlign = 'center';
          ctx.fillStyle = P.ink;
          ctx.globalAlpha = isDark ? 0.04 : 0.05;
          const size = clamp(plotW / 9, 48, 132);
          ctx.font = '800 ' + size + 'px ' + F.display;
          ctx.fillText(mark, plotX + plotW / 2, priceTop + priceH / 2 + size * 0.2);
          ctx.restore();
        }
      }

      /* ---- grid ---- */
      const tks = [];
      const minGap = card ? 64 : 58;
      if (blind) {
        const step = Math.max(5, Math.round(count / 8 / 5) * 5);
        for (let i = Math.ceil(vStart / step) * step; i <= vEnd; i += step) if (i > 0) tks.push({ i, year: false, label: 'B' + i });
      } else {
        for (let i = Math.max(1, vStart); i <= vEnd; i++) {
          const a = bars[i - 1].date;
          const b = bars[i].date;
          if (a.slice(0, 7) === b.slice(0, 7)) continue;
          const year = a.slice(0, 4) !== b.slice(0, 4);
          const mo = +b.slice(5, 7);
          const quarter = (mo - 1) % 3 === 0;
          if (!year && weekly && !quarter) continue;
          if (!year && !weekly && barStep * 21 < 44 && !quarter) continue;
          tks.push({ i, year, label: year ? b.slice(0, 4) : MONTHS[mo - 1] });
        }
      }
      const ptks = niceTicks(lowP, highP, useLog, priceH, card ? 46 : 38);
      if (ov.grid && ui.grid !== 'off') {
        const dots = ui.grid === 'dots';
        ctx.lineWidth = 1;
        for (const t of tks) {
          ctx.strokeStyle = t.year ? P.grid2 : P.grid;
          ctx.setLineDash(dots && !t.year ? [1, 5] : []);
          ctx.beginPath();
          ctx.moveTo(px(X(t.i) - barStep / 2), 0);
          ctx.lineTo(px(X(t.i) - barStep / 2), timeY);
          ctx.stroke();
        }
        ctx.strokeStyle = P.grid;
        ctx.setLineDash(dots ? [1, 5] : []);
        for (const p of ptks) {
          ctx.beginPath();
          ctx.moveTo(plotX, px(Y(p)));
          ctx.lineTo(ax, px(Y(p)));
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }

      /* ================= price pane ================= */
      ctx.save();
      ctx.beginPath();
      ctx.rect(plotX, priceTop, plotW, priceH);
      ctx.clip();

      const mapColor = (col, fallback) => {
        if (!col) return fallback;
        const c = String(col).toUpperCase();
        if (c === '#106C5D' || c === '#0D7A5F') return P.pivot;
        if (c === '#D97706') return P.amber;
        if (c === '#1D4ED8') return P.rs;
        if (c === '#6D28D9' || c === '#C084FC') return P.ai;
        return col;
      };

      /* sandbox indicator highlights & bands sit under everything */
      if (!hide) {
        for (const res of this.indicatorResults) {
          for (const h of res.highlights || []) {
            const sRaw = h.startBar != null ? h.startBar : h.from;
            const eRaw = h.endBar != null ? h.endBar : (h.to != null ? h.to : sRaw);
            if (sRaw == null || sRaw > last) continue;
            const s = Math.max(i0, sRaw);
            const e = Math.min(i1, eRaw);
            if (e < s) continue;
            ctx.save();
            ctx.fillStyle = h.color || hexA(P.amber, 0.12, 'rgba(217,119,6,0.12)');
            if (h.opacity != null) ctx.globalAlpha = clamp(+h.opacity || 0, 0, 1);
            ctx.fillRect(X(s) - barStep / 2, priceTop, X(e) - X(s) + barStep, priceH);
            ctx.restore();
          }
          for (const band of res.bands || []) {
            ctx.save();
            ctx.beginPath();
            let started = false;
            for (let i = i0; i <= i1; i++) {
              const u = band.upper && band.upper[i];
              if (u == null) continue;
              if (!started) { ctx.moveTo(X(i), Y(u)); started = true; } else ctx.lineTo(X(i), Y(u));
            }
            for (let i = i1; i >= i0; i--) {
              const l = band.lower && band.lower[i];
              if (l == null) continue;
              ctx.lineTo(X(i), Y(l));
            }
            ctx.closePath();
            ctx.fillStyle = band.color || hexA(P.pivot, 0.1, 'rgba(16,108,93,0.1)');
            if (band.opacity != null) ctx.globalAlpha = clamp(+band.opacity || 0, 0, 1);
            if (started) ctx.fill();
            ctx.restore();
          }
        }
      }

      /* motion annotations, resolved once */
      const call = card ? 11 : plate ? 12 : 10.5;
      const layers = ui.layers || {};
      const annsAll = ov.motionAnnotations ? store.getMotionAnnotations() : [];
      const resolved = [];
      for (const ann of annsAll) {
        if (ann.type === 'caption') continue;
        const tier = ann.tier === 'ai' ? 'ai' : ann.tier === 'user' ? 'user' : 'author';
        if (blind && tier !== 'user') continue;
        if (layers[tier] === false) continue;
        const sB = store.annBar(ann, ann.startBar != null ? ann.startBar : (ann.barIndex || 0));
        const eB = store.annBar(ann, ann.endBar != null ? ann.endBar : sB + 12);
        const pB = store.annBar(ann, ann.peakBar != null ? ann.peakBar : (ann.barIndex != null ? ann.barIndex : sB + 2));
        let alpha = 1;
        let enter = 1;
        let pulse = 0;
        if (replayActive) {
          const life = ann.hold ? n - 1 : eB; /* a held box keeps its extent but never exits */
          if (replayFloat < (ann.hold ? eB : sB) || replayFloat > life + 1.5) continue;
          enter = easeOut((replayFloat - (ann.hold ? eB : sB)) / 2.2);
          const exit = replayFloat > life - 1.5 && life < n - 1 ? Math.max(0, 1 - (replayFloat - (life - 1.5)) / 3) : 1;
          alpha = Math.min(enter, exit);
          const dist = Math.abs(replayFloat - pB);
          pulse = dist < 2.2 ? Math.cos((dist / 2.2) * (Math.PI / 2)) : 0;
        }
        resolved.push({ ann, tier, sB, eB, pB, alpha, enter, pulse });
      }
      const authorFull = ui.callouts === 'full';
      const authorNotes = resolved.filter((r) => r.tier === 'author');
      const freeNotes = resolved.filter((r) => r.tier !== 'author');
      let noteNo = 0;
      authorNotes.forEach((r) => { if (['zone', 'callout', 'arrow'].includes(r.ann.type)) r.no = ++noteNo; });

      /* author base band sits under the bars */
      if (authorFull && ui.callouts !== 'off' && !hide) {
        for (const r of authorNotes) {
          if (r.ann.type !== 'zone') continue;
          const a = Math.max(i0, r.sB);
          const b = Math.min(i1, r.eB);
          if (b < a) continue;
          const x0 = X(a) - barStep / 2;
          const x1 = x0 + (X(b) + barStep / 2 - x0) * r.enter;
          const y0 = Y(r.ann.priceTop || hi);
          const y1 = Y(r.ann.priceBottom || lo);
          ctx.save();
          ctx.globalAlpha = r.alpha * (0.085 + r.pulse * 0.05);
          ctx.fillStyle = P.pivot;
          ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
          ctx.globalAlpha = r.alpha * 0.7;
          ctx.strokeStyle = P.pivot;
          ctx.lineWidth = 1 + r.pulse * 0.6;
          ctx.setLineDash([3, 3]);
          ctx.strokeRect(px(x0), px(y0), x1 - x0, y1 - y0);
          ctx.restore();
          r.box = { x0, y0, x1, y1 };
        }
      }

      /* benchmark, rebased to the first visible close */
      if (ov.sp500 && !hide && i1 > i0 && bars[i0].benchmark) {
        const k = bars[i0].c / bars[i0].benchmark;
        line(series(bars.map((b) => (b.benchmark ? b.benchmark * k : null)), Y), P.bench, 1.2, [7, 4]);
      }
      if (ov.maLong && !hide) line(series(maLong, Y), P.maSlow, st.maLongWidth || 1.6);
      if (ov.maShort) line(series(maShort, Y), P.maFast, st.maShortWidth || 1.35);
      if (!hide) {
        for (const res of this.indicatorResults) {
          for (const ln of res.lines || []) {
            if (Array.isArray(ln.values)) line(series(ln.values, Y), mapColor(ln.color, P.ai), clamp(+ln.width || 1.3, 0.5, 4), Array.isArray(ln.dash) ? ln.dash : null);
          }
        }
      }

      /* price bars: up and down are also told apart by shape */
      const lw = barStep > 9 ? 1.8 : barStep > 5 ? 1.5 : barStep > 2.4 ? 1.15 : 1;
      const style = scene.barStyle || 'ohlc';
      if (style === 'line') {
        const pts = series(bars.map((b) => b.c), Y);
        line(pts, P.up, 1.6);
        if (pts.length > 1) {
          ctx.beginPath();
          ctx.moveTo(pts[0][0], pts[0][1]);
          for (const pt of pts) ctx.lineTo(pt[0], pt[1]);
          ctx.lineTo(pts[pts.length - 1][0], priceTop + priceH);
          ctx.lineTo(pts[0][0], priceTop + priceH);
          ctx.closePath();
          ctx.globalAlpha = 0.06;
          ctx.fillStyle = P.up;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      } else {
        const body = Math.max(1, Math.min(barStep * 0.68, 13));
        for (const pass of ['up', 'down']) {
          ctx.beginPath();
          ctx.fillStyle = pass === 'up' ? P.up : P.down;
          for (let i = i0; i <= i1; i++) {
            const k = bars[i];
            const prev = bars[i - 1] || k;
            const hlc = style === 'ohlc' || k.o == null;
            const up = hlc ? k.c >= prev.c : k.c >= k.o;
            if ((pass === 'up') !== up) continue;
            const x = Math.round(X(i)) + (lw % 2 >= 1 ? 0.5 : 0);
            if (hlc) {
              const tick = Math.max(2, Math.min(barStep * 0.42, 6));
              ctx.moveTo(x, Y(k.h));
              ctx.lineTo(x, Y(k.l));
              if (k.o != null && barStep > 4.5) {
                ctx.moveTo(x - tick * 0.8, Math.round(Y(k.o)) + 0.5);
                ctx.lineTo(x, Math.round(Y(k.o)) + 0.5);
              }
              ctx.moveTo(x, Math.round(Y(k.c)) + 0.5);
              ctx.lineTo(x + tick, Math.round(Y(k.c)) + 0.5);
            } else {
              const yo = Y(k.o);
              const yc = Y(k.c);
              const topY = Math.min(yo, yc);
              const hh = Math.max(1, Math.abs(yc - yo));
              if (style === 'hollow' && up && body >= 3) {
                ctx.moveTo(x, Y(k.h)); ctx.lineTo(x, topY);
                ctx.moveTo(x, topY + hh); ctx.lineTo(x, Y(k.l));
                ctx.rect(Math.round(x - body / 2) + 0.5, Math.round(topY) + 0.5, Math.round(body) - 1, Math.max(1, Math.round(hh) - 1));
              } else {
                ctx.moveTo(x, Y(k.h)); ctx.lineTo(x, Y(k.l));
                ctx.fillRect(Math.round(x - body / 2), Math.round(topY), Math.round(body), Math.round(hh) || 1);
              }
            }
          }
          ctx.strokeStyle = pass === 'up' ? P.up : P.down;
          ctx.lineWidth = style === 'ohlc' ? lw : 1;
          ctx.stroke();
        }
      }

      /* ---- author layer: published tags, pivot line, numbered callouts ---- */
      const story = store.getStory(chart, ws.tf);
      const placed = []; /* label boxes already on the plot: { left, right, y } */
      const reserve = (text, x, y, align) => {
        const w = ctx.measureText(text).width;
        const left = align === 'right' ? x - w : x;
        placed.push({ left: left - 10, right: left + w + 4, y: y - 3 });
      };
      const authorOn = ui.callouts !== 'off' && layers.author !== false && !hide && !blind;
      const pivotTag = (chart.annotations || []).find((a) => a.kind === 'line' && a.price != null);
      let pivotShown = false;
      if (authorOn && ov.pivot && pivotTag && known(pivotTag.knownAt)) {
        const pv = story.pivot;
        const y = px(Y(pivotTag.price));
        const xa = pv && story.base ? X(story.base.i0) - barStep / 2 : plotX;
        const xb = pv ? X(Math.min(pv.i + (weekly ? 22 : 100), n + 4)) : ax;
        const reveal = replayActive && pv ? easeOut((replayFloat - pv.i + 1) / 2.2) : 1;
        line([[xa, y], [xa + (xb - xa) * reveal, y]], P.pivot, 1.5);
        pivotShown = pivotTag.price > lowP && pivotTag.price < highP;
        if (!authorFull && xb - xa > 90) {
          mono(10, 600);
          ctx.textAlign = 'left';
          halo('PIVOT ' + fmt.price(pivotTag.price), Math.max(xa, plotX + 8) + 2, y - 5, P.pivot);
          reserve('PIVOT ' + fmt.price(pivotTag.price), Math.max(xa, plotX + 8) + 2, y - 5, 'left');
        }
      }
      if (authorOn && !authorFull && ov.motionAnnotations) {
        const ct = story.contraction;
        if (ct && known(ct.knownAt) && ct.i0 >= i0 && ct.i0 <= i1) {
          const x = X(ct.i0);
          let floor = bars[ct.i0].l;
          for (let j = Math.max(i0, ct.i0 - 3); j <= Math.min(i1, ct.i0 + 8); j++) if (bars[j].l < floor) floor = bars[j].l;
          const y = Math.min(priceTop + priceH - 8, Y(floor) + 30);
          ctx.fillStyle = P.pivot;
          diamond(x, y - 1, 4.5);
          ctx.fill();
          uiFont(11, 600);
          const flip = x + 90 > X(i1) + barStep / 2 && replayActive;
          ctx.textAlign = flip ? 'right' : 'left';
          const ctLabel = t(ct.tagEn || ct.tag, ct.tag);
          halo(ctLabel, x + (flip ? -8 : 8), y + 3, P.pivot);
          reserve(ctLabel, x + (flip ? -8 : 8), y + 3, flip ? 'right' : 'left');
        }
        const cx = story.climax;
        if (cx && known(cx.knownAt) && cx.i >= i0 && cx.i <= i1) {
          const x = X(cx.i);
          const y = Y(bars[cx.i].h);
          ctx.fillStyle = P.pivot;
          diamond(x, y - 9, 4.5);
          ctx.fill();
          uiFont(11, 600);
          ctx.textAlign = 'right';
          const cxLabel = t(cx.tagEn || cx.tag, cx.tag);
          halo(cxLabel, x - 8, y - 6, P.pivot);
          reserve(cxLabel, x - 8, y - 6, 'right');
        }
      }
      const badge = (num, x, y, color) => {
        const r = call * 0.72;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.font = '700 ' + call * 0.82 + 'px ' + fMono;
        ctx.textAlign = 'center';
        ctx.fillStyle = P.plot;
        ctx.fillText(String(num), x, y + call * 0.29);
      };
      const labelRects = [];
      const overlaps = (r) => labelRects.some((q) => r.x < q.x + q.w + 6 && r.x + r.w > q.x - 6 && r.y < q.y + q.h + 4 && r.y + r.h > q.y - 4);
      if (authorFull && authorOn && ov.motionAnnotations) {
        const anchorY = (r) => (r.ann.type === 'zone' ? Infinity : Y((bars[clamp(r.pB, i0, i1)] || bars[i1]).h));
        for (const r of authorNotes.slice().sort((p, q) => anchorY(p) - anchorY(q))) {
          const a = r.ann;
          const lines = [String(a.label || '').slice(0, 40)].concat(a.sub ? [String(a.sub).slice(0, 40)] : []).filter(Boolean);
          if (!lines.length) continue;
          ctx.save();
          if (a.type === 'zone') {
            if (!r.box || r.enter < 0.5) { ctx.restore(); continue; }
            ctx.globalAlpha = r.alpha * clamp((r.enter - 0.5) * 2, 0, 1);
            const bx = Math.max(plotX + 6, r.box.x0) + call * 0.9;
            const by = Math.min(priceTop + priceH - call * (lines.length + 0.6), Math.max(r.box.y0, r.box.y1) + call * 1.5);
            badge(r.no, bx, by - call * 0.3, P.pivot);
            ctx.textAlign = 'left';
            lines.forEach((t, k) => {
              ctx.font = (k === 0 ? '700 ' : '500 ') + call + 'px ' + fCall;
              halo(t, bx + call * 1.1, by + k * call * 1.32, k === 0 ? P.pivot : P.axis2);
            });
            ctx.font = '700 ' + call + 'px ' + fCall;
            labelRects.push({ x: bx - call, y: by - call, w: ctx.measureText(lines[0]).width + call * 2.4, h: call * 1.4 * lines.length });
          } else if (a.type === 'callout' || a.type === 'arrow') {
            const ti = clamp(r.pB, i0, i1);
            const tb = bars[ti];
            if (!tb || r.pB > last) { ctx.restore(); continue; }
            const axp = X(ti) - 2;
            const ayp = Y(tb.h) - 5;
            ctx.font = '700 ' + call + 'px ' + fCall;
            const tw = Math.max(...lines.map((t) => ctx.measureText(t).width));
            const room = plotX + tw + call * 2.6;
            const lx = Math.min(axp - 8, Math.max(room, axp - Math.max(64, plotW * 0.1)));
            let ly = Math.max(priceTop + call * 3 + 40, ayp - Math.max(54, priceH * 0.2));
            let guard = 0;
            const rectAt = (yy) => ({ x: lx - call * 1.9 - tw, y: yy - call, w: tw + call * 2.6, h: call * 1.4 * lines.length });
            while (overlaps(rectAt(ly)) && guard++ < 6) ly += call * 2.9;
            if (ly > ayp - 12 && !overlaps(rectAt(Math.max(priceTop + call * 3 + 40, ayp - 12)))) ly = Math.max(priceTop + call * 3 + 40, ayp - 12);
            labelRects.push(rectAt(ly));
            const p = r.enter;
            ctx.globalAlpha = r.alpha * Math.min(1, p * 1.4);
            const ex = lx + (axp - lx) * p;
            const ey = ly + (ayp - ly) * p;
            line([[lx, ly], [ex, ey]], P.pivot, 1.2 + r.pulse * 0.6);
            if (p > 0.96) arrowHead(lx, ly, axp, ayp, P.pivot, 1.2 + r.pulse * 0.6, 7);
            badge(r.no, lx - call * 0.8, ly, P.pivot);
            ctx.textAlign = 'right';
            lines.forEach((t, k) => {
              ctx.font = (k === 0 ? '700 ' : '500 ') + call + 'px ' + fCall;
              halo(t, lx - call * 1.9, ly + call * 0.34 + k * call * 1.32, k === 0 ? P.pivot : P.axis2);
            });
          }
          ctx.restore();
        }
      }

      /* sandbox indicator markers & badges. Dense labels step aside or drop to the glyph alone. */
      if (!hide) {
        for (const r of labelRects) placed.push({ left: r.x, right: r.x + r.w, y: r.y + r.h / 2, tall: r.h });
        for (const res of this.indicatorResults) {
          for (const m of res.markers || []) {
            const bi = m.bar != null ? m.bar : m.index;
            if (bi == null || bi < i0 || bi > i1 || !bars[bi]) continue;
            const x = X(bi);
            const below = m.position === 'below';
            const y = Y(m.price != null ? m.price : (below ? bars[bi].l : bars[bi].h)) + (below ? 9 : -9);
            const col = mapColor(m.color, P.ai);
            const r = 3.6;
            ctx.beginPath();
            if (m.shape === 'up') { ctx.moveTo(x, y - r); ctx.lineTo(x - r, y + r); ctx.lineTo(x + r, y + r); }
            else if (m.shape === 'down') { ctx.moveTo(x, y + r); ctx.lineTo(x - r, y - r); ctx.lineTo(x + r, y - r); }
            else { ctx.moveTo(x, y - r - 0.5); ctx.lineTo(x + r + 0.5, y); ctx.lineTo(x, y + r + 0.5); ctx.lineTo(x - r - 0.5, y); }
            ctx.closePath();
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = P.plot;
            ctx.stroke();
            ctx.fillStyle = col;
            ctx.fill();
            const lbl = String(m.text || m.label || '').slice(0, 24);
            if (lbl && barStep > 2.2) {
              mono(9, 600);
              ctx.textAlign = 'left';
              const tw = ctx.measureText(lbl).width;
              const tx = clamp(x - tw / 2, plotX + 3, ax - tw - 3);
              const dir = below ? 1 : -1;
              const base = y + (below ? 15 : -8);
              const ty = [base, base + dir * 13].find((cand) => cand >= priceTop + 44 && cand <= priceTop + priceH - 4 &&
                !placed.some((b) => Math.abs(cand - b.y) < Math.max(13, (b.tall || 0) / 2 + 8) && tx < b.right + 8 && tx + tw > b.left - 8));
              if (ty != null && tw <= plotW - 6) {
                placed.push({ left: tx, right: tx + tw, y: ty });
                halo(lbl, tx, ty, col);
              }
            }
          }
          let lastRight = -1;
          let row = 0;
          for (const bg of res.badges || []) {
            if (bg.bar == null || bg.bar < i0 || bg.bar > i1) continue;
            const text = String(bg.text || '').slice(0, 28);
            mono(9.5, 700);
            const tw = ctx.measureText(text).width + 10;
            const bx = clamp(X(bg.bar) - tw / 2, plotX + 4, ax - tw - 4);
            row = bx < lastRight + 6 ? (row + 1) % 3 : 0;
            lastRight = bx + tw;
            const by = priceTop + 44 + row * 17;
            ctx.fillStyle = mapColor(bg.color, P.pivot);
            ctx.fillRect(Math.round(bx), by, Math.round(tw), 14);
            ctx.fillStyle = P.plot;
            ctx.textAlign = 'left';
            ctx.fillText(text, Math.round(bx) + 5, by + 10.5);
          }
        }
      }

      /* ---- user & AI layers (and author drawings that are not story callouts) ---- */
      const hits = [];
      const drawFree = (r) => {
        const a = r.ann;
        const isAi = r.tier === 'ai';
        const color = isAi ? P.ai : r.tier === 'user' ? P.user : P.pivot;
        const dash = isAi ? [6, 3, 2, 3] : null;
        const sel = o.interactive && this.selectedId === a.id;
        const label = (isAi ? '[AI] ' : '') + String(a.label || '').slice(0, 50);
        const bx = (v) => X(clamp(store.annBar(a, v), i0 - 2, i1 + 2));
        ctx.save();
        ctx.globalAlpha = clamp(r.alpha, 0, 1);
        if (a.type === 'zone') {
          const a0 = Math.max(i0, r.sB);
          const b0 = Math.min(i1, r.eB);
          if (b0 >= a0) {
            const x0 = X(a0) - barStep * 0.4;
            const x1 = X(b0) + barStep * 0.4;
            const y0 = Y(a.priceTop || hi);
            const y1 = Y(a.priceBottom || lo);
            ctx.fillStyle = color;
            ctx.globalAlpha = r.alpha * (0.1 + r.pulse * 0.06);
            ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
            ctx.globalAlpha = r.alpha;
            ctx.strokeStyle = color;
            ctx.lineWidth = sel ? 2 : 1.2 + r.pulse * 0.6;
            ctx.setLineDash(dash || []);
            ctx.strokeRect(px(x0), px(y0), x1 - x0, y1 - y0);
            ctx.setLineDash([]);
            if (label.trim()) { uiFont(10.5, 600); ctx.textAlign = 'left'; halo(label, x0 + 6, Math.min(y0, y1) + 14, color); }
            hits.push({ id: a.id, kind: 'rect', x: x0, y: Math.min(y0, y1), w: x1 - x0, h: Math.abs(y1 - y0) });
          }
        } else if (a.type === 'hline') {
          if (a.price > lowP && a.price < highP) {
            const y = px(Y(a.price));
            line([[plotX, y], [ax, y]], color, sel ? 2 : 1.3, dash || [6, 3]);
            mono(10, 600);
            ctx.textAlign = 'right';
            halo((label.trim() || (isAi ? '[AI] 피벗' : '내 피벗')) + ' ' + fmt.price(a.price), ax - 8, y - 5, color);
            hits.push({ id: a.id, kind: 'hl', y });
          }
        } else if (a.type === 'trend' || (a.type === 'arrow' && a.tailBar != null && a.tailPrice != null)) {
          const p1 = { x: bx(a.tailBar), y: Y(a.tailPrice) };
          const p2 = { x: bx(a.barIndex), y: Y(a.price) };
          line([[p1.x, p1.y], [p2.x, p2.y]], color, (sel ? 2.4 : 1.6) + r.pulse * 0.5, dash);
          if (a.type === 'arrow') arrowHead(p1.x, p1.y, p2.x, p2.y, color, sel ? 2.4 : 1.6, 9);
          else for (const q of [p1, p2]) { ctx.beginPath(); ctx.arc(q.x, q.y, sel ? 4 : 3, 0, 7); ctx.fillStyle = P.plot; ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = 1.4; ctx.stroke(); }
          if (label.trim()) { uiFont(11, 600); ctx.textAlign = p1.x > plotX + 120 ? 'right' : 'left'; halo(label, p1.x + (p1.x > plotX + 120 ? -8 : 8), p1.y - 7, color); }
          hits.push({ id: a.id, kind: 'seg', a: p1, b: p2 });
        } else {
          /* callout (and legacy arrows without a tail): dot, leader, small bordered note */
          const ti = clamp(r.pB, i0, i1);
          const tb = bars[ti];
          if (tb) {
            const axp = X(ti);
            const ayp = Y(a.price != null ? a.price : tb.h);
            uiFont(12, 500);
            const sub = a.sub && a.sub !== tb.date ? String(a.sub).slice(0, 34) : '';
            const w = Math.max(ctx.measureText(label).width, sub ? ctx.measureText(sub).width * 0.9 : 0) + 18;
            const h = sub ? 37 : 22;
            let tx = axp + 26;
            if (tx + w > ax - 6) tx = axp - 26 - w;
            tx = clamp(tx, plotX + 4, Math.max(plotX + 4, ax - w - 6));
            const ty = clamp(ayp - 40 - (1 - r.enter) * 8, priceTop + 40, priceTop + priceH - h - 4);
            line([[axp, ayp], [tx < axp ? tx + w : tx, ty + h / 2]], color, 1.2 + r.pulse * 0.5, dash);
            ctx.beginPath();
            ctx.arc(axp, ayp, 3.5 + r.pulse * 2, 0, 7);
            ctx.fillStyle = color;
            ctx.fill();
            ctx.fillStyle = P.plot;
            ctx.fillRect(tx, ty, w, h);
            ctx.strokeStyle = color;
            ctx.lineWidth = sel ? 1.6 : 0.8;
            ctx.setLineDash(dash || []);
            ctx.strokeRect(tx + 0.5, ty + 0.5, w, h - 1);
            ctx.setLineDash([]);
            ctx.fillStyle = color;
            ctx.fillRect(tx, ty, 2.5, h);
            ctx.textAlign = 'left';
            ctx.fillText(label, tx + 10, ty + 15);
            if (sub) { uiFont(10.5, 400); ctx.fillStyle = P.axis; ctx.fillText(sub, tx + 10, ty + 30); }
            hits.push({ id: a.id, kind: 'box', x: tx, y: ty, w, h });
          }
        }
        ctx.restore();
      };
      freeNotes.forEach(drawFree);
      if (authorOn && ov.motionAnnotations) authorNotes.filter((r) => ['trend', 'hline'].includes(r.ann.type)).forEach(drawFree);
      if (o.interactive) this._hits = hits;

      /* session agent overlays (window.WAT.addOverlay) */
      if (!blind) {
        for (const layer of this.sessionOverlays) {
          if (layer.chartId !== ws.chartId) continue;
          for (const m of layer.markers) {
            const idx = bars.findIndex((b) => b.date === m.sessionDate);
            if (idx < i0 || idx > i1) continue;
            const x = X(idx);
            const y = Y(Number(m.price) || bars[idx].h) - 10;
            diamond(x, y, 5);
            ctx.fillStyle = P.plot;
            ctx.fill();
            ctx.strokeStyle = P.ai;
            ctx.lineWidth = 1.4;
            ctx.stroke();
            mono(10, 600);
            ctx.textAlign = 'left';
            halo('[AI] ' + String(m.tag || m.text || '').slice(0, 24), x + 9, y + 4, P.ai);
          }
        }
      }

      /* paper fills & average cost */
      const trades = store.getTrades();
      const summary = store.getPositionSummary(ws.chartId, bars[last].c);
      const shownTrades = trades.map((tr) => ({ tr, i: tr.date ? store.barAt(bars, tr.date) : tr.bar })).filter((e) => e.i >= 0 && e.i <= last);
      if (shownTrades.length === trades.length && summary.qty > 0 && summary.avgPrice > lowP && summary.avgPrice < highP) {
        const y = px(Y(summary.avgPrice));
        line([[plotX, y], [ax, y]], P.buy, 1.1, [3, 3]);
      }
      for (const e of shownTrades) {
        if (e.i < i0) continue;
        const buy = e.tr.side === 'buy';
        const x = X(e.i);
        const y = buy ? Y(bars[e.i].l) + 9 : Y(bars[e.i].h) - 9;
        const s = buy ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(x, y - 1 * s); ctx.lineTo(x - 5.5, y + 8 * s); ctx.lineTo(x + 5.5, y + 8 * s);
        ctx.closePath();
        ctx.lineWidth = 3;
        ctx.strokeStyle = P.plot;
        ctx.stroke();
        ctx.fillStyle = buy ? P.buy : P.sell;
        ctx.fill();
      }

      /* live drafts: drag preview and the measuring tape */
      if (o.interactive && this.drawDrag) {
        const d = this.drawDrag;
        ctx.save();
        ctx.strokeStyle = P.user;
        ctx.lineWidth = 1.6;
        if (d.type === 'zone') {
          ctx.globalAlpha = 0.12;
          ctx.fillStyle = P.user;
          ctx.fillRect(d.startX, d.startY, d.curX - d.startX, d.curY - d.startY);
          ctx.globalAlpha = 1;
          ctx.strokeRect(px(d.startX), px(d.startY), d.curX - d.startX, d.curY - d.startY);
        } else if (d.type !== 'measure') {
          line([[d.startX, d.startY], [d.curX, d.curY]], P.user, 1.6);
          if (d.type === 'arrow') arrowHead(d.startX, d.startY, d.curX, d.curY, P.user, 1.6, 9);
        }
        ctx.restore();
      }
      const ms = o.interactive ? (this.drawDrag && this.drawDrag.type === 'measure'
        ? { a: this.dataAt(this.drawDrag.startX, this.drawDrag.startY), b: this.dataAt(this.drawDrag.curX, this.drawDrag.curY) } : this.measure) : null;
      if (ms && ms.a && ms.b && bars[ms.a.bar] && bars[ms.b.bar]) {
        const pa = { x: X(ms.a.bar), y: Y(ms.a.price) };
        const pb = { x: X(ms.b.bar), y: Y(ms.b.price) };
        const up = ms.b.price >= ms.a.price;
        const color = up ? P.buy : P.sell;
        ctx.globalAlpha = 0.13;
        ctx.fillStyle = color;
        ctx.fillRect(pa.x, pa.y, pb.x - pa.x, pb.y - pa.y);
        ctx.globalAlpha = 1;
        line([[pa.x, pa.y], [pa.x, pb.y], [pb.x, pb.y]], color, 1, [3, 3]);
        const days = Math.round((Date.parse(bars[ms.b.bar].date) - Date.parse(bars[ms.a.bar].date)) / 864e5);
        const text = fmt.pct((ms.b.price / ms.a.price - 1) * 100, 1) + ' · ' + Math.abs(ms.b.bar - ms.a.bar) + '봉' + (blind ? '' : ' · ' + Math.abs(days) + '일');
        mono(11, 700);
        const w = ctx.measureText(text).width + 14;
        const bx = clamp((pa.x + pb.x) / 2 - w / 2, plotX + 2, ax - w - 2);
        const by = Math.max(priceTop + 40, Math.min(pa.y, pb.y) - 24);
        ctx.fillStyle = color;
        ctx.fillRect(bx, by, w, 19);
        ctx.fillStyle = P.plot;
        ctx.textAlign = 'left';
        ctx.fillText(text, bx + 7, by + 13.5);
      }
      ctx.restore(); /* end price clip */

      /* ================= RS pane ================= */
      const paneLabel = (text, y, color) => {
        mono(9.5, 600);
        ctx.textAlign = 'left';
        halo(text, plotX + 8, y + 13, color);
      };
      const rule = (y, toX) => {
        ctx.strokeStyle = P.grid2;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(plotX, px(y));
        ctx.lineTo(toX, px(y));
        ctx.stroke();
      };
      if (rsH > 8) {
        rule(rsTop, width);
        ctx.save();
        ctx.beginPath();
        ctx.rect(plotX, rsTop, plotW, rsH);
        ctx.clip();
        line(series(bars.map((b) => b.rs), YR), P.rs, 1.5);
        ctx.restore();
        if (rsH > 26) paneLabel('RS · ' + (blind ? 'BLIND' : (chart.sourceId === 'local' ? 'CHART' : chart.chartId)) + ' ÷ S&P500', rsTop, P.rs);
      }

      /* ================= volume pane ================= */
      if (volH > 8) {
        rule(volTop, card ? ax : width);
        ctx.save();
        ctx.beginPath();
        ctx.rect(plotX, volTop, plotW, volH);
        ctx.clip();
        const vw = Math.max(1, Math.min(barStep * 0.62, 12));
        const base = volTop + volH;
        for (let i = i0; i <= i1; i++) {
          const k = bars[i];
          if (k.v == null) continue;
          const prev = bars[i - 1] || k;
          const y = YV(k.v);
          ctx.fillStyle = k.c >= prev.c ? P.volUp : P.volDown;
          ctx.fillRect(Math.round(X(i) - vw / 2), y, Math.max(1, Math.round(vw)), base - y);
        }
        if (ov.volMa) line(series(volMa, YV), P.volMa, 1.1);
        ctx.restore();
        if (volH > 30 && !card) paneLabel('VOL', volTop, P.axis);
      }

      /* ================= quarterly results, aligned to the session each report became known ================= */
      if (fundH) {
        const panel = fundMode === 'panel';
        rule(fundTop, width);
        ctx.save();
        ctx.beginPath();
        ctx.rect(plotX, fundTop, plotW, fundH);
        ctx.clip();
        const qs = funds.map((q) => ({ q, i: store.barAt(bars, q.date) })).filter((e) => e.i >= 0 && e.i <= last && known(e.q.date));
        if (qs.length && X(qs[0].i) - plotX > 124) {
          ctx.textAlign = 'left';
          uiFont(10.5, 500);
          ctx.fillStyle = P.axis;
          ctx.fillText(t('Quarterly · YoY', '분기 실적 · 전년 대비'), plotX + 9, fundTop + (panel ? 30 : 15));
          const isEdgar = funds.some((q) => q && q.source === 'sec-edgar-xbrl');
          ctx.fillText(
            isEdgar ? t('SEC EDGAR · Report date', 'SEC EDGAR · 공시일 정렬') : t('Synthetic · Report date', '합성 · 공개일에 정렬'),
            plotX + 9,
            fundTop + (panel ? 45 : 28)
          );
        }
        const maxYoY = Math.max(60, ...funds.map((q) => Math.max(q.epsYoY || 0, q.salesYoY || 0)));
        const tone = (v) => (v == null ? P.axis : v < 0 ? P.down : P.axis2);
        const vis = qs
          .map((e, k) => {
            const anchorX = X(e.i);
            const nextX = k + 1 < qs.length ? X(qs[k + 1].i) : ax;
            return { q: e.q, i: e.i, anchorX, x: anchorX, r: Math.min(ax, nextX) };
          })
          .filter((c) => c.anchorX <= ax + 1 && c.r >= plotX);
        if (vis.length) {
          const avgW = plotW / Math.max(1, vis.length);
          const minCellW = panel
            ? Math.min(50, Math.max(38, Math.floor(avgW * 0.92)))
            : (avgW >= 104 ? 100 : Math.min(68, Math.max(48, Math.floor(avgW * 0.92))));
          vis[vis.length - 1].r = ax;
          for (let k = vis.length - 1; k >= 0; k--) {
            const c = vis[k];
            if (k < vis.length - 1 && c.r > vis[k + 1].x) c.r = vis[k + 1].x;
            if (c.r - c.x < minCellW) {
              const targetX = c.r - minCellW;
              c.x = Math.max(plotX, targetX);
            }
          }
          for (let k = 0; k < vis.length - 1; k++) {
            if (vis[k].r > vis[k + 1].x) vis[k].r = vis[k + 1].x;
          }
        }
        vis.forEach((c) => {
          const x = Math.max(plotX, c.x);
          const r = Math.min(ax, c.r);
          const cw = r - x;
          const q = c.q;
          if (cw < 24) return;
          ctx.strokeStyle = P.grid2;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px(x), fundTop);
          ctx.lineTo(px(x), fundTop + fundH);
          ctx.stroke();
          if (Math.abs(c.anchorX - x) > 3 && c.anchorX >= plotX && c.anchorX <= ax) {
            ctx.strokeStyle = P.axis;
            ctx.beginPath();
            ctx.moveTo(px(c.anchorX), fundTop);
            ctx.lineTo(px(c.anchorX), fundTop + 4);
            ctx.stroke();
          }
          ctx.save();
          ctx.beginPath();
          ctx.rect(x, fundTop, cw, fundH);
          ctx.clip();
          const strong = q.epsYoY != null && q.epsYoY >= 25;
          ctx.textAlign = 'left';
          if (panel) {
            if (cw >= 36) {
              const tight = cw < 66;
              mono(10, 700);
              ctx.fillStyle = P.axis2;
              ctx.fillText(q.quarter, x + 5, fundTop + 15);
              mono(10, 500);
              ctx.fillStyle = P.axis;
              ctx.fillText((tight ? '' : 'EPS ') + Number(q.eps).toFixed(2), x + 5, fundTop + 30);
              ctx.fillText((tight ? '' : 'SLS ') + q.salesM + 'M', x + 5, fundTop + 59);
              ctx.font = '700 ' + (tight ? 11 : 12) + 'px ' + fMono;
              ctx.fillStyle = strong ? P.pivot : tone(q.epsYoY);
              ctx.fillText(fmt.pct(q.epsYoY, 0), x + 5, fundTop + 45);
              mono(10, 600);
              ctx.fillStyle = tone(q.salesYoY);
              if (cw > 96) ctx.fillText(fmt.pct(q.salesYoY, 0), x + 5 + ctx.measureText('SLS ' + q.salesM + 'M ').width, fundTop + 59);
              if (strong) { ctx.fillStyle = P.pivot; ctx.fillRect(x + 1, fundTop + 36, 2, 11); }
              if (fundH >= 104) {
                const area = fundH - 74;
                const bwq = clamp(cw * 0.16, 3, 9);
                const baseY = fundTop + fundH - 4;
                ctx.fillStyle = P.pivot;
                ctx.fillRect(x + 5, baseY - Math.max(2, (Math.max(0, q.epsYoY || 0) / maxYoY) * area), bwq, Math.max(2, (Math.max(0, q.epsYoY || 0) / maxYoY) * area));
                ctx.fillStyle = hexA(P.rs, 0.8, P.rs);
                ctx.fillRect(x + 7 + bwq, baseY - Math.max(2, (Math.max(0, q.salesYoY || 0) / maxYoY) * area), bwq, Math.max(2, (Math.max(0, q.salesYoY || 0) / maxYoY) * area));
              }
            }
          } else {
            if (cw >= 30) {
              const wide = cw >= 96;
              const med = cw >= 62;
              mono(9.5, 500);
              ctx.fillStyle = P.axis;
              if (wide) ctx.fillText(q.quarter, x + 5, fundTop + 14);
              const lx = x + 5 + (wide ? 32 : 0);
              ctx.fillText(med ? 'EPS' : 'E', lx, fundTop + 14);
              ctx.fillText(med ? 'SLS' : 'S', lx, fundTop + 27);
              const vx = lx + (med ? 22 : 10);
              ctx.font = '600 9.5px ' + fMono;
              ctx.fillStyle = strong ? P.pivot : tone(q.epsYoY);
              ctx.fillText(fmt.pct(q.epsYoY, 0), vx, fundTop + 14);
              ctx.fillStyle = tone(q.salesYoY);
              ctx.fillText(fmt.pct(q.salesYoY, 0), vx, fundTop + 27);
            }
          }
          ctx.restore();
        });
        ctx.restore();
      }

      /* ================= replay veil: the future is not hidden, it is absent ================= */
      let curtain = null;
      if (replayActive && i1 < vEnd) curtain = i1;
      else if (o.interactive && this.revealAnim) {
        const prog = easeOut((performance.now() - this.revealAnim.startTs) / this.revealAnim.duration);
        curtain = this.revealAnim.fromBar + (vEnd - this.revealAnim.fromBar) * prog;
      }
      if (curtain != null && curtain < vEnd && !card) {
        const vx = Math.min(ax, X(curtain) + barStep / 2);
        if (ax - vx > 2) {
          if (!this._hatch || this._hatch.color !== P.hatch) {
            const pc = document.createElement('canvas');
            pc.width = pc.height = 10;
            const g = pc.getContext('2d');
            g.strokeStyle = P.hatch;
            g.lineWidth = 1;
            g.beginPath();
            g.moveTo(-1, 11); g.lineTo(11, -1);
            g.stroke();
            this._hatch = { color: P.hatch, canvas: pc };
          }
          ctx.fillStyle = P.veil;
          ctx.fillRect(vx, 0, ax - vx, timeY);
          const pattern = ctx.createPattern(this._hatch.canvas, 'repeat');
          if (pattern) { ctx.fillStyle = pattern; ctx.fillRect(vx, 0, ax - vx, timeY); }
          line([[px(vx), 0], [px(vx), timeY]], P.pivot, 1.5);
          ctx.fillStyle = P.pivot;
          ctx.fillRect(Math.round(vx) - 5, 0, 10, 14);
          if (replayActive && ax - vx > 210) {
            mono(10, 600);
            ctx.textAlign = 'left';
            ctx.fillStyle = P.axis;
            ctx.fillText(hide ? t('60S BLIND · SEAL YOUR CALL', '60초 블라인드 · 판단을 봉인하세요') : t('FUTURE BARS · NOT YET KNOWN', '아직 오지 않은 봉 · NOT YET KNOWN'), vx + 14, 22 + (o.interactive ? 44 : 0));
          }
        }
      }

      if (o.interactive) {
        const divs = [];
        if (rsH > 8) divs.push({ kind: 'rs', y: rsTop, inner, innerAll });
        if (volH > 8) divs.push({ kind: 'vol', y: volTop, inner, innerAll });
        if (fundH > 0) divs.push({ kind: 'fund', y: fundTop, inner, innerAll });
        this._dividers = divs;
        /* highlight hovered or actively dragged panel divider */
        const activeDiv = (this.dividerDrag && this.dividerDrag.kind) || this.hoverDivider;
        if (activeDiv) {
          const hit = divs.find((d) => d.kind === activeDiv);
          if (hit) {
            ctx.save();
            ctx.fillStyle = hexA(P.amber, 0.16, 'rgba(217,119,6,0.16)');
            ctx.fillRect(plotX, hit.y - 3, plotW, 6);
            ctx.strokeStyle = P.amber;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(plotX, px(hit.y));
            ctx.lineTo(ax, px(hit.y));
            ctx.stroke();
            /* subtle center drag pill */
            ctx.fillStyle = P.amber;
            ctx.fillRect(Math.round(plotX + plotW / 2 - 18), Math.round(hit.y - 2), 36, 4);
            ctx.restore();
          }
        }
        /* highlight hovered or dragged price/time axis */
        if (this.hoverZone === 'price-axis' || (this.axisDrag && this.axisDrag.kind === 'price')) {
          ctx.save();
          ctx.fillStyle = hexA(P.amber, 0.09, 'rgba(217,119,6,0.09)');
          ctx.fillRect(ax + 1, priceTop, axisW - 1, priceH);
          ctx.restore();
        } else if (this.hoverZone === 'time-axis' || (this.axisDrag && this.axisDrag.kind === 'time')) {
          ctx.save();
          ctx.fillStyle = hexA(P.amber, 0.09, 'rgba(217,119,6,0.09)');
          ctx.fillRect(plotX, timeY + 1, plotW, timeH - 1);
          ctx.restore();
        }
      }

      /* ================= axes ================= */
      if (!card) {
        ctx.strokeStyle = P.grid2;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px(ax), 0); ctx.lineTo(px(ax), height);
        ctx.moveTo(plotX, px(timeY)); ctx.lineTo(width, px(timeY));
        ctx.stroke();
      }
      mono(10.5, 500);
      ctx.textAlign = 'left';
      ctx.fillStyle = P.axis;
      for (const p of ptks) {
        const y = Y(p);
        if (y < priceTop + 8 || y > priceTop + priceH - 4) continue;
        ctx.fillText(p >= 1000 ? p.toFixed(0) : p.toFixed(2), ax + 8, y + 3.5);
      }
      const placedX = [];
      const labels = tks.filter((t) => t.year).concat(tks.filter((t) => !t.year)).filter((t) => {
        const x = X(t.i) - barStep / 2;
        if (x < plotX || x > ax - 30 || placedX.some((q) => Math.abs(q - x) < minGap)) return false;
        placedX.push(x);
        return true;
      });
      for (const t of labels) {
        const x = X(t.i) - barStep / 2;
        ctx.font = (t.year ? '700 ' : '500 ') + '10.5px ' + fMono;
        ctx.fillStyle = t.year ? P.axis2 : P.axis;
        ctx.fillText(t.label, x + 5, timeY + (card ? 14 : 16));
      }
      const tagBox = (text, y, bg, fg) => {
        mono(10.5, 700);
        ctx.fillStyle = bg;
        ctx.fillRect(ax + 1, Math.round(y - 8.5), axisW - 1, 17);
        ctx.fillStyle = fg;
        ctx.textAlign = 'left';
        ctx.fillText(text, ax + 8, Math.round(y - 8.5) + 12.3);
      };
      if (pivotShown) tagBox(fmt.price(pivotTag.price), Y(pivotTag.price), P.pivot, P.plot);
      if (last >= vStart && last <= vEnd) {
        const k = bars[last];
        const prev = bars[last - 1] || k;
        if (k.c > lowP && k.c < highP) tagBox(fmt.price(k.c), Y(k.c), k.c >= prev.c ? P.up : P.down, P.plot);
      }
      if (rsH > 20 && bars[i1].rs != null) {
        mono(10, 600);
        ctx.fillStyle = P.rs;
        ctx.textAlign = 'left';
        ctx.fillText(bars[i1].rs.toFixed(0), ax + 8, YR(bars[i1].rs) + 4);
      }
      if (volH > 30 && !card) {
        mono(9.5, 500);
        ctx.fillStyle = P.axis;
        ctx.textAlign = 'left';
        ctx.fillText(fmt.vol(vmax), ax + 8, volTop + 13);
      }

      /* ================= crosshair ================= */
      let readout = i1;
      this.hoverBar = null;
      const pin = o.interactive ? this.pinnedCrosshair : null;
      const effHoverX = pin ? X(clamp(pin.bar, i0, i1)) : o.hoverX;
      const effHoverY = pin ? clamp(pin.y, 0, timeY) : o.hoverY;
      if (o.interactive && effHoverX != null && effHoverY != null && effHoverX >= plotX && effHoverX <= ax && effHoverY >= 0 && effHoverY <= timeY) {
        const hiIdx = pin ? clamp(pin.bar, i0, i1) : clamp(Math.round(xToBar(effHoverX)), i0, i1);
        readout = hiIdx;
        this.hoverBar = hiIdx;
        const x = px(X(hiIdx));
        ctx.strokeStyle = pin ? P.amber : P.cross;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(x, 0); ctx.lineTo(x, timeY);
        ctx.moveTo(plotX, px(effHoverY)); ctx.lineTo(ax, px(effHoverY));
        ctx.stroke();
        ctx.setLineDash([]);
        if (effHoverY < priceTop + priceH) tagBox(fmt.price(yToPrice(effHoverY)), effHoverY, pin ? P.amber : P.tagBg, pin ? P.plot : P.tagFg);
        mono(10.5, 700);
        const text = blind ? 'BAR #' + hiIdx : bars[hiIdx].date;
        const tw = ctx.measureText(text).width + 14;
        const tx = clamp(x - tw / 2, plotX, ax - tw);
        ctx.fillStyle = pin ? P.amber : P.tagBg;
        ctx.fillRect(tx, timeY + 1, tw, timeH - 2);
        ctx.fillStyle = pin ? P.plot : P.tagFg;
        ctx.textAlign = 'left';
        ctx.fillText(text, tx + 7, timeY + 16);

        /* Pinned touch OHLCV floating card */
        if (pin && bars[hiIdx]) {
          const bk = bars[hiIdx];
          const bprev = bars[hiIdx - 1] || bk;
          const bchg = (bk.c / bprev.c - 1) * 100;
          const lines = [
            (blind ? 'BAR #' + hiIdx : bk.date) + '  ' + fmt.pct(bchg, 2),
            'O ' + (bk.o != null ? fmt.price(bk.o) : '—') + '  H ' + fmt.price(bk.h),
            'L ' + fmt.price(bk.l) + '  C ' + fmt.price(bk.c),
            'VOL ' + fmt.vol(bk.v)
          ];
          mono(10, 600);
          const cw = Math.max(...lines.map((ln) => ctx.measureText(ln).width)) + 16;
          const ch = lines.length * 14 + 10;
          const boxX = x > plotX + plotW * 0.55 ? clamp(x - cw - 12, plotX + 6, ax - cw - 6) : clamp(x + 12, plotX + 6, ax - cw - 6);
          const boxY = clamp(priceTop + 44, priceTop + 6, Math.max(priceTop + 6, priceTop + priceH - ch - 6));
          ctx.save();
          ctx.fillStyle = P.plot;
          ctx.globalAlpha = 0.94;
          ctx.fillRect(boxX, boxY, cw, ch);
          ctx.globalAlpha = 1;
          ctx.strokeStyle = P.amber;
          ctx.lineWidth = 1;
          ctx.strokeRect(px(boxX), px(boxY), cw, ch);
          ctx.fillStyle = P.amber;
          ctx.fillRect(boxX, boxY, 2.5, ch);
          ctx.textAlign = 'left';
          lines.forEach((ln, idx) => {
            ctx.fillStyle = idx === 0 ? P.amber : P.axis2;
            ctx.fillText(ln, boxX + 8, boxY + 14 + idx * 14);
          });
          ctx.restore();
        }
      }

      return {
        padL: plotX, padR: axisW, plotW, priceTop, priceH, volTop, volH, fundTop, fundH, rsTop, rsH, timeY,
        barStep, last, readout, maShort, maLong, shortPeriod, longPeriod,
        barToX: X, xToBar, priceToY: Y, yToPrice
      };
    }
  };

  global.WATChart = ChartEngine;
})(window);
