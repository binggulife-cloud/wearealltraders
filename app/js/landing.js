/* ==========================================================================
   We Are All Traders — cover page engine (app/index.html only)
   Pure canvas + CSSOM. No dependencies, no external requests, no inline styles.
   Loaded synchronously in <head> right after i18n.js so the language and the
   motion preference are known before the first paint; everything that needs
   the DOM waits for DOMContentLoaded, and the chart scenes wait for the
   SYN-001 catalog (data/catalog.js, loaded async).
   ========================================================================== */
(function () {
  'use strict';

  const win = window;
  const doc = document;
  const root = doc.documentElement;
  const I18N = win.WATI18n || null;
  const T = (en, ko) => (I18N ? I18N.t(en, ko) : en);
  const mqReduce = win.matchMedia ? win.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  const st = { motion: !mqReduce.matches, paused: false };
  root.dataset.lang = I18N ? I18N.lang : 'en';
  root.lang = root.dataset.lang;
  root.classList.toggle('motion', st.motion);

  /* ---------- small maths ---------- */
  const clamp = (v, a, b) => Math.min(b == null ? 1 : b, Math.max(a == null ? 0 : a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const seg = (v, a, b) => clamp((v - a) / (b - a));
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const mixRect = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) });
  const sub = (S, f) => ({ x: S.x + S.w * f[0], y: S.y + S.h * f[1], w: S.w * f[2], h: S.h * f[3] });
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- palette ---------- */
  const RGB = { amber: '243,168,51', emerald: '0,186,124', blue: '29,155,240', ink: '245,245,247', bone: '232,227,215', red: '240,80,60', cold: '112,124,255' };
  const rgba = (k, a) => 'rgba(' + RGB[k] + ',' + clamp(a).toFixed(3) + ')';
  const SANS = '-apple-system, BlinkMacSystemFont, "Helvetica Neue", "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", "Segoe UI", Roboto, sans-serif';
  const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, "Apple SD Gothic Neo", "Malgun Gothic", monospace';

  /* ---------- SYN-001 weekly data ---------- */
  let bars = [];
  let pivot = 74.1;
  let sma20 = [];
  let sma50 = [];
  let volMult = '4.6';
  function sma(n) {
    const out = new Array(bars.length).fill(null);
    let sum = 0;
    for (let i = 0; i < bars.length; i++) {
      sum += bars[i].c;
      if (i >= n) sum -= bars[i - n].c;
      if (i >= n - 1) out[i] = sum / n;
    }
    return out;
  }
  function prepare() {
    const list = Array.isArray(win.WAT_DEMOS) ? win.WAT_DEMOS : [];
    const demo = list.find((d) => d && d.chartId === 'SYN-001');
    if (!demo || !demo.series || !Array.isArray(demo.series.weekly) || demo.series.weekly.length < 150) return false;
    bars = demo.series.weekly;
    const tag = (demo.annotations || []).find((a) => a && typeof a.price === 'number');
    if (tag) pivot = tag.price;
    sma20 = sma(20);
    sma50 = sma(50);
    let quiet = 0;
    for (let i = 113; i <= 120; i++) quiet += bars[i].v;
    quiet /= 8;
    const loud = Math.max(bars[122].v, bars[123].v, bars[124].v);
    if (quiet > 0) volMult = (loud / quiet).toFixed(1);
    return true;
  }

  /* ---------- canvas helpers ---------- */
  const fits = new WeakMap();
  function fit(canvas, force) {
    let f = fits.get(canvas);
    if (f && !force) return f;
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(win.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    f = { ctx: ctx, w: w, h: h };
    fits.set(canvas, f);
    return f;
  }
  function rr(ctx, x, y, w, h, r) {
    const q = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x, y, w, h, q); return; }
    ctx.moveTo(x + q, y);
    ctx.arcTo(x + w, y, x + w, y + h, q);
    ctx.arcTo(x + w, y + h, x, y + h, q);
    ctx.arcTo(x, y + h, x, y, q);
    ctx.arcTo(x, y, x + w, y, q);
    ctx.closePath();
  }
  function glow(ctx, x, y, r, key, a) {
    if (a <= 0.003 || r <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(key, a));
    g.addColorStop(0.45, rgba(key, a * 0.34));
    g.addColorStop(1, rgba(key, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function label(ctx, s, x, y, size, color, o) {
    o = o || {};
    ctx.font = (o.weight || 500) + ' ' + Math.max(8, size).toFixed(1) + 'px ' + (o.mono ? MONO : SANS);
    ctx.fillStyle = color;
    ctx.textAlign = o.align || 'left';
    ctx.textBaseline = o.base || 'middle';
    if (o.max) ctx.fillText(s, x, y, Math.max(1, o.max)); else ctx.fillText(s, x, y);
  }
  function pillTag(ctx, s, x, y, size, bg, fg, align) {
    ctx.font = '700 ' + size.toFixed(1) + 'px ' + MONO;
    const tw = ctx.measureText(s).width;
    const pw = tw + size * 1.2;
    const ph = size * 1.9;
    const px = align === 'right' ? x - pw : x;
    rr(ctx, px, y - ph / 2, pw, ph, ph / 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(s, px + size * 0.6, y + 0.5);
    return pw;
  }

  /* ---------- chart primitives ---------- */
  function mkScale(r, from, to, o) {
    o = o || {};
    const bw = r.w / (to - from);
    const volH = r.h * (o.vol == null ? 0.16 : o.vol);
    const ph = r.h - volH - (volH ? r.h * 0.05 : 0);
    let lo = Infinity;
    let hi = -Infinity;
    let vmax = 1;
    for (let i = from; i < Math.min(to, bars.length); i++) {
      const b = bars[i];
      if (b.l < lo) lo = b.l;
      if (b.h > hi) hi = b.h;
      if (b.v > vmax) vmax = b.v;
    }
    const f = o.log ? Math.log : (v) => v;
    const a = f(lo);
    const b2 = f(hi);
    const pad = (b2 - a) * 0.07;
    const A = a - pad;
    const B = b2 + pad;
    return {
      from: from, to: to, bw: bw, ph: ph, base: r.y + r.h,
      x: (i) => r.x + (i - from + 0.5) * bw,
      y: (p) => r.y + ph * (1 - (f(p) - A) / (B - A)),
      vy: (v) => volH * 0.96 * (v / vmax)
    };
  }
  function drawCandles(ctx, sc, reveal, o) {
    const end = Math.min(sc.to, bars.length, Math.ceil(reveal));
    const bodyW = Math.max(1, Math.min(sc.bw * 0.62, 16));
    const wick = sc.bw < 3.2 ? 1 : Math.max(1, Math.min(1.6, sc.bw * 0.14));
    const base = ctx.globalAlpha;
    for (let i = sc.from; i < end; i++) {
      const b = bars[i];
      const k = i + 1 > reveal ? easeOut(reveal - i) : 1;
      const c = b.o + (b.c - b.o) * k;
      const top = Math.max(b.o, c);
      const bot = Math.min(b.o, c);
      const hh = top + (b.h - Math.max(b.o, b.c)) * k;
      const ll = bot - (Math.min(b.o, b.c) - b.l) * k;
      const up = b.c >= b.o;
      const a = (o.alpha ? o.alpha(i) : 1) * (k < 1 ? 0.45 + 0.55 * k : 1);
      if (a <= 0.004) continue;
      const x = sc.x(i);
      const hot = o.hot ? o.hot(i) : null;
      ctx.globalAlpha = base * a;
      ctx.fillStyle = hot || (up ? o.up : o.down);
      const yH = sc.y(hh);
      const yT = sc.y(top);
      ctx.fillRect(x - wick / 2, yH, wick, Math.max(1, sc.y(ll) - yH));
      ctx.fillRect(x - bodyW / 2, yT, bodyW, Math.max(1, sc.y(bot) - yT));
      if (o.vol !== false) {
        const vh = sc.vy(b.v) * k;
        const volHot = o.volHot ? o.volHot(i) : null;
        ctx.globalAlpha = base * a * (volHot ? 0.95 : (o.volAlpha == null ? 0.38 : o.volAlpha));
        ctx.fillStyle = volHot || (up ? o.up : o.down);
        ctx.fillRect(x - bodyW / 2, sc.base - vh, bodyW, vh);
      }
    }
    ctx.globalAlpha = base;
  }
  function drawSeries(ctx, sc, get, a, b, color, lw) {
    ctx.beginPath();
    let on = false;
    const end = Math.min(bars.length, Math.floor(b));
    for (let i = a; i < end; i++) {
      const v = get(i);
      if (v == null) continue;
      if (on) ctx.lineTo(sc.x(i), sc.y(v)); else { ctx.moveTo(sc.x(i), sc.y(v)); on = true; }
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  /* ======================================================================
     ACT 1 · hero — the tape draws itself one bar at a time
     ====================================================================== */
  const el = {};
  const ptr = { x: 0.8, y: 0.24, sx: 0.8, sy: 0.24 };
  const scr = { hero: 0, story: 0, storyT: 0 };
  const HERO = { intro: 2.6, per: 0.36, hold: 7, fade: 1.4, start: 112, still: 131 };
  let heroClock = 0;

  function heroState(t, from) {
    const N = bars.length;
    const A = Math.max(HERO.start, from + 6);
    if (!st.motion) return { n: HERO.still, tail: 1, A: A };
    if (t < HERO.intro) return { n: from + (A - from) * easeOut(t / HERO.intro), tail: 1, A: A };
    const run = (N - A) * HERO.per;
    const v = (t - HERO.intro) % (run + HERO.hold + HERO.fade);
    if (v < run) return { n: A + v / HERO.per, tail: 1, A: A };
    if (v < run + HERO.hold) return { n: N, tail: 1, A: A };
    return { n: N, tail: 1 - (v - run - HERO.hold) / HERO.fade, A: A };
  }

  function drawHero() {
    const cv = fit(el.hero);
    const ctx = cv.ctx;
    const w = cv.w;
    const h = cv.h;
    ctx.clearRect(0, 0, w, h);
    const t = heroClock / 1000;
    if (st.motion) { ptr.sx += (ptr.x - ptr.sx) * 0.05; ptr.sy += (ptr.y - ptr.sy) * 0.05; }
    const px = ptr.sx - 0.5;
    const py = ptr.sy - 0.5;
    const sp = scr.hero;
    const fade = clamp(1 - sp * 0.9);
    const big = Math.max(w, h);

    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, w * (0.13 + 0.02 * Math.sin(t * 0.23)) - px * 46, h * (0.92 - sp * 0.3), big * 0.5, 'emerald', 0.2 * fade);
    glow(ctx, ptr.sx * w, ptr.sy * h - sp * h * 0.2, big * 0.4, 'blue', 0.2 * fade);
    ctx.globalCompositeOperation = 'source-over';
    if (!bars.length) return;

    const to = bars.length + 8;
    const from = Math.max(0, to - Math.floor(w / 3.6));
    // the tape lives in the band between the buttons and the trust bar
    let top = el.heroCopy.offsetTop + el.cta.offsetTop + el.cta.offsetHeight + 14;
    let bottom = el.trust.offsetTop - 20;
    if (bottom - top < 110) { top = h * 0.56; bottom = h * 0.92; }
    const R = { x: -px * 18, y: top - sp * h * 0.1 - py * 10, w: w, h: bottom - top };
    const sc = mkScale(R, from, to, { log: true, vol: 0.14 });
    const hs = heroState(t, from);
    const n = hs.n;
    const head = clamp(Math.ceil(n) - 1, from, bars.length - 1);
    const hx = sc.x(head);
    const hb = bars[head];
    const k = head + 1 > n ? easeOut(n - head) : 1;
    const hy = sc.y(hb.o + (hb.c - hb.o) * k);
    const breath = st.motion ? 0.86 + 0.14 * Math.sin(t * 1.5) : 1;

    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, hx, hy, big * 0.36, 'amber', 0.3 * fade * breath * (head >= hs.A ? hs.tail * 0.6 + 0.4 : 1));
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = fade;

    // the mountain under the closes
    const tailA = (i) => (i >= hs.A ? hs.tail : 1);
    const area = ctx.createLinearGradient(0, R.y, 0, R.y + R.h);
    area.addColorStop(0, rgba('amber', 0.16));
    area.addColorStop(1, rgba('amber', 0));
    ctx.beginPath();
    ctx.moveTo(sc.x(from), sc.base);
    const stop = hs.tail < 1 ? Math.round(lerp(hs.A, head, hs.tail)) : head;
    for (let i = from; i <= stop; i++) ctx.lineTo(sc.x(i), sc.y(bars[i].c));
    ctx.lineTo(sc.x(stop), sc.base);
    ctx.closePath();
    ctx.fillStyle = area;
    ctx.fill();

    drawCandles(ctx, sc, n, {
      up: rgba('ink', 1), down: 'rgba(150,153,164,1)', volAlpha: 0.3,
      alpha: (i) => (0.34 + 0.66 * clamp(1 - (n - i) / 60)) * tailA(i),
      hot: (i) => (n - i < 1.2 && st.motion ? '#FFD591' : null)
    });

    // 10-week line, warming up towards the head
    const lg = ctx.createLinearGradient(sc.x(from), 0, hx, 0);
    lg.addColorStop(0, rgba('amber', 0.04));
    lg.addColorStop(1, rgba('amber', 0.75));
    drawSeries(ctx, sc, (i) => bars[i].maShort, from, Math.min(stop + 1, Math.ceil(n)), lg, 1.4);

    // gold pivot lights up once the base is behind us
    const pv = seg(n, 120.5, 123.5) * (stop >= 121 ? 1 : 0) * (hs.tail < 1 ? hs.tail : 1);
    if (pv > 0 && from <= 112) {
      const y = Math.round(sc.y(pivot)) + 0.5;
      const x0 = sc.x(112);
      const x1 = Math.min(sc.x(Math.min(n + 3, 136)), w);
      ctx.save();
      ctx.globalAlpha = fade * pv;
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = rgba('amber', 0.85);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
      ctx.stroke();
      ctx.setLineDash([]);
      label(ctx, 'PIVOT ' + pivot.toFixed(2), x0, y - 10, 10, rgba('amber', 0.9), { mono: true, weight: 600 });
      ctx.restore();
    }

    // the live head: a dot and its price
    ctx.globalAlpha = fade * (head >= hs.A ? hs.tail : 1);
    ctx.fillStyle = '#FFE2AE';
    ctx.beginPath();
    ctx.arc(hx, hy, 2.6, 0, Math.PI * 2);
    ctx.fill();
    const price = (hb.o + (hb.c - hb.o) * k).toFixed(2);
    const right = hx + 12 + 60 < w;
    label(ctx, price, hx + (right ? 12 : -12), hy - 1, 11, rgba('ink', 0.86), { mono: true, weight: 600, align: right ? 'left' : 'right' });
    ctx.globalAlpha = 1;
  }

  /* ======================================================================
     ACT 2 · story — one canvas, four chapters, scrubbed by scroll
     ====================================================================== */
  const NOISE = [
    { id: 'ad', r: [0.03, 0.15, 0.27, 0.25], nx: 6, ny: 5, at: 0.08 },
    { id: 'banner', r: [0.1, -0.035, 0.8, 0.125], nx: 16, ny: 3, at: 0.19 },
    { id: 'cookie', r: [0.05, 0.815, 0.9, 0.16], nx: 18, ny: 3, at: 0.31 },
    { id: 'login', r: [0.6, 0.17, 0.38, 0.56], nx: 7, ny: 10, at: 0.43 },
    { id: 'pay', r: [0.2, 0.2, 0.52, 0.6], nx: 10, ny: 11, at: 0.56 }
  ];
  NOISE.forEach(function (card, ci) {
    const rand = rng(977 + ci * 131);
    card.frags = [];
    for (let gy = 0; gy < card.ny; gy++) {
      for (let gx = 0; gx < card.nx; gx++) {
        const dx = (gx + 0.5) / card.nx - 0.5;
        const dy = (gy + 0.5) / card.ny - 0.5;
        card.frags.push({
          gx: gx, gy: gy,
          a: Math.atan2(dy, dx) + (rand() - 0.5) * 1.5,
          d: 0.35 + rand() * 0.9,
          r: (rand() - 0.5) * 3.4,
          dl: clamp(Math.hypot(dx, dy) * 0.9 + rand() * 0.45)
        });
      }
    }
  });

  function noiseContent(ctx, id, r, u) {
    const fs = clamp(r.h * 0.12, 9, 13) * (id === 'banner' || id === 'cookie' ? 1 : 1);
    const cold = rgba('cold', 0.95);
    const bone = 'rgba(255,255,255,0.09)';
    const btn = function (x, y, w2, h2, fill, text) {
      rr(ctx, x, y, w2, h2, h2 / 2);
      ctx.fillStyle = fill;
      ctx.fill();
      if (text) label(ctx, text, x + w2 / 2, y + h2 / 2 + 0.5, Math.min(11 * u, h2 * 0.48), '#fff', { align: 'center', weight: 700, max: w2 - 10 });
    };
    if (id === 'ad') {
      label(ctx, 'AD', r.x + 10, r.y + 13, 9, 'rgba(255,255,255,0.5)', { mono: true, weight: 700 });
      rr(ctx, r.x + 10, r.y + 24, r.w - 20, r.h - 52, 6);
      ctx.fillStyle = bone;
      ctx.fill();
      btn(r.x + 10, r.y + r.h - 22, r.w * 0.5, 12, 'rgba(255,255,255,0.14)');
    } else if (id === 'banner') {
      const bh = Math.min(r.h * 0.56, 26);
      const bw = Math.min(r.w * 0.28, 120);
      label(ctx, 'PRO  −40%  ·  ' + T('today only', '오늘만 할인'), r.x + 16, r.y + r.h / 2 + 0.5, Math.min(13 * u, r.h * 0.34), '#fff', { weight: 700, max: r.w - bw - 44 });
      btn(r.x + r.w - bw - 12, r.y + (r.h - bh) / 2, bw, bh, cold, T('Upgrade', '업그레이드'));
    } else if (id === 'cookie') {
      const bh = Math.min(r.h * 0.46, 26);
      const bw = Math.min(r.w * 0.2, 96);
      label(ctx, T('Accept tracking cookies to continue', '계속하려면 추적 쿠키에 동의해 주세요'), r.x + 16, r.y + r.h / 2 + 0.5, Math.min(12 * u, r.h * 0.26), 'rgba(255,255,255,0.86)', { weight: 600, max: r.w - bw * 2 - 54 });
      btn(r.x + r.w - bw * 2 - 20, r.y + (r.h - bh) / 2, bw, bh, 'rgba(255,255,255,0.12)');
      btn(r.x + r.w - bw - 12, r.y + (r.h - bh) / 2, bw, bh, cold, T('Accept', '동의'));
    } else if (id === 'login') {
      const p = r.w * 0.11;
      const fh = Math.min(r.h * 0.13, 30);
      label(ctx, T('Sign in to continue', '계속하려면 로그인'), r.x + p, r.y + r.h * 0.15, Math.min(13 * u, r.w * 0.1), '#fff', { weight: 700, max: r.w - p * 2 });
      for (let i = 0; i < 2; i++) {
        rr(ctx, r.x + p, r.y + r.h * (0.27 + i * 0.19), r.w - p * 2, fh, 7);
        ctx.fillStyle = bone;
        ctx.fill();
      }
      btn(r.x + p, r.y + r.h * 0.68, r.w - p * 2, fh, cold, T('Sign in', '로그인'));
      btn(r.x + p, r.y + r.h * 0.88, r.w * 0.44, 6, 'rgba(255,255,255,0.12)');
    } else if (id === 'pay') {
      const cx = r.x + r.w / 2;
      const lr = Math.min(r.w, r.h) * 0.085;
      const ly = r.y + r.h * 0.19;
      ctx.beginPath();
      ctx.arc(cx, ly, lr * 1.7, 0, Math.PI * 2);
      ctx.fillStyle = rgba('cold', 0.2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = Math.max(1.4, lr * 0.2);
      ctx.beginPath();
      ctx.arc(cx, ly - lr * 0.2, lr * 0.5, Math.PI, 0);
      ctx.stroke();
      rr(ctx, cx - lr * 0.8, ly - lr * 0.2, lr * 1.6, lr * 1.15, 3);
      ctx.fillStyle = '#fff';
      ctx.fill();
      label(ctx, T('This chart is for paid plans', '이 차트는 유료 플랜 전용입니다'), cx, r.y + r.h * 0.42, Math.min(15 * u, r.w * 0.075), '#fff', { align: 'center', weight: 700, max: r.w - 28 });
      label(ctx, T('$49 / month · billed yearly', '월 $49 · 연간 결제'), cx, r.y + r.h * 0.54, Math.min(11.5 * u, r.w * 0.055), 'rgba(255,255,255,0.6)', { align: 'center', mono: true, max: r.w - 28 });
      const bh = Math.min(r.h * 0.13, 38);
      btn(r.x + r.w * 0.14, r.y + r.h * 0.67, r.w * 0.72, bh, cold, T('Upgrade now', '지금 업그레이드'));
      btn(cx - r.w * 0.16, r.y + r.h * 0.88, r.w * 0.32, 6, 'rgba(255,255,255,0.14)');
    }
    return fs;
  }

  function drawNoiseCard(ctx, card, r, u, k) {
    if (k >= 1) return;
    const fill = '#15171D';
    const rad = Math.min(14, r.h * 0.22);
    if (k <= 0) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 34;
      ctx.shadowOffsetY = 12;
      rr(ctx, r.x, r.y, r.w, r.h, rad);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.restore();
      rr(ctx, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, rad);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
      noiseContent(ctx, card.id, r, u);
      return;
    }
    const cw = r.w / card.nx;
    const ch = r.h / card.ny;
    for (let j = 0; j < card.frags.length; j++) {
      const f = card.frags[j];
      const uf = clamp(k * 1.5 - f.dl * 0.5);
      if (uf >= 1) continue;
      const e = easeOut(uf);
      const s = 1 - 0.5 * uf;
      ctx.save();
      ctx.translate(
        r.x + (f.gx + 0.5) * cw + Math.cos(f.a) * f.d * e * r.w * 0.36,
        r.y + (f.gy + 0.5) * ch + Math.sin(f.a) * f.d * e * r.h * 0.3 + uf * uf * r.h * 0.85
      );
      ctx.rotate(f.r * e);
      ctx.globalAlpha = 1 - Math.pow(uf, 1.4);
      ctx.fillStyle = fill;
      ctx.fillRect(-cw * s / 2 - 0.4, -ch * s / 2 - 0.4, cw * s + 0.8, ch * s + 0.8);
      if (uf > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.13)';
        ctx.lineWidth = 0.75;
        ctx.strokeRect(-cw * s / 2, -ch * s / 2, cw * s, ch * s);
      }
      ctx.restore();
    }
    const ca = 1 - k * 4.5;
    if (ca > 0) {
      ctx.save();
      ctx.globalAlpha = ca;
      noiseContent(ctx, card.id, r, u);
      ctx.restore();
    }
  }

  function bez(p0, p1, t) {
    // horizontal-tangent cubic between two anchors
    const mx = (p0.x + p1.x) / 2;
    const a = 1 - t;
    return {
      x: a * a * a * p0.x + 3 * a * a * t * mx + 3 * a * t * t * mx + t * t * t * p1.x,
      y: a * a * a * p0.y + 3 * a * a * t * p0.y + 3 * a * t * t * p1.y + t * t * t * p1.y
    };
  }
  function flow(ctx, p0, p1, prog, colA, colB, t, seed, live) {
    if (prog <= 0) return;
    const g = ctx.createLinearGradient(p0.x, p0.y, p1.x, p1.y);
    g.addColorStop(0, colA);
    g.addColorStop(1, colB);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    const steps = 26;
    for (let i = 1; i <= steps; i++) {
      const q = bez(p0, p1, (i / steps) * prog);
      ctx.lineTo(q.x, q.y);
    }
    ctx.strokeStyle = g;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.stroke();
    for (let j = 0; j < 2; j++) {
      const f = live ? (t * 0.22 + seed * 0.37 + j * 0.5) % 1 : 0.3 + j * 0.42;
      if (f > prog) continue;
      const q = bez(p0, p1, f);
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, q.x, q.y, 11, 'amber', 0.55 * ctx.globalAlpha);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#FFE7BD';
      ctx.beginPath();
      ctx.arc(q.x, q.y, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  function nodeBox(ctx, r, lit, key) {
    rr(ctx, r.x, r.y, r.w, r.h, Math.min(18, r.h * 0.2));
    ctx.fillStyle = 'rgba(12,14,18,0.94)';
    ctx.fill();
    ctx.strokeStyle = lit > 0 ? rgba(key, 0.25 + 0.6 * lit) : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function renderStory(ctx, w, h, p, t, still) {
    ctx.clearRect(0, 0, w, h);
    const c = clamp(p) * 4;
    const S = still ? { x: w * 0.06, y: h * 0.09, w: w * 0.88, h: h * 0.82 }
      : w >= 900 ? { x: w * 0.455, y: h * 0.17, w: Math.min(w * 0.49, 920), h: h * 0.66 }
        : { x: 18, y: 78, w: w - 36, h: clamp((storyTextTop || h * 0.62) - 78 - 26, 220, Math.max(470, (w - 36) * 0.78)) };
    const narrow = S.w < 560;
    const u = clamp(S.w / 660, 0.8, 1.12);
    const live = !still && st.motion && !st.paused;
    const big = Math.max(S.w, S.h);

    // which acts are on stage
    const a3 = seg(c, 2.16, 2.42) * (1 - seg(c, 2.98, 3.12));
    const a4 = seg(c, 3.06, 3.3);
    const t3 = clamp(c - 2);
    const t4 = clamp(c - 3);

    // the chart panel lives through all four chapters and only changes shape
    const node = sub(S, narrow ? [0, 0, 0.52, 0.33] : [0, 0.05, 0.33, 0.38]);
    const tile = sub(S, narrow ? [0, 0, 1, 0.42] : [0, 0, 0.62, 0.62]);
    const P = c < 2 ? S : c < 3 ? mixRect(S, node, easeIO(seg(c, 2.02, 2.34))) : mixRect(node, tile, easeIO(seg(c, 3.0, 3.26)));
    const full = clamp((P.w / S.w - 0.55) / 0.45);
    const from = 70;
    const to = 141;
    const reveal = c < 1 ? 112 : c < 2 ? lerp(112, 133, seg(c, 1.08, 1.9)) : lerp(133, 140, seg(c, 3.25, 4));
    const bright = c < 1 ? lerp(0.2, 1, easeIO(seg(c, 0.34, 0.92))) : 1;
    const curtain = seg(c, 0.9, 1.08) * (1 - seg(c, 2.0, 2.16));
    const lab = c < 2 ? 1 : 1 - seg(c, 2.0, 2.14);
    const burst = bars.length ? seg(reveal, 122, 125) : 0;

    // ambient light
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, S.x + S.w * 0.3, S.y + S.h * 0.2, big * 0.8, 'cold', 0.09 * (1 - seg(c, 0.4, 1.05)));
    glow(ctx, S.x + S.w * 0.74, S.y + S.h * 0.42, big * 0.72, 'amber', 0.1 * seg(c, 0.55, 1.3) * (1 - seg(c, 2.0, 2.4)));
    glow(ctx, S.x + S.w * 0.86, S.y + S.h * 0.24, big * 0.62, 'emerald', 0.13 * a3 * seg(t3, 0.55, 0.9));
    glow(ctx, S.x + S.w * 0.3, S.y + S.h * 0.3, big * 0.7, 'amber', 0.07 * a4);
    glow(ctx, S.x + S.w * 0.85, S.y + S.h * 0.8, big * 0.6, 'blue', 0.09 * a4);
    if (!still) glow(ctx, ptr.sx * w, ptr.sy * h, big * 0.34, 'ink', 0.035);
    ctx.globalCompositeOperation = 'source-over';

    /* ---- chapter 3 wiring is drawn under the nodes ---- */
    const chipW = narrow ? S.w * 0.44 : Math.min(S.w * 0.29, 212);
    const chipH = clamp(30 * u, 26, 36);
    const chipX = narrow ? S.x + S.w - chipW : S.x + S.w * 0.575 - chipW / 2;
    const chipY = (i) => (narrow ? S.y + i * (chipH + 8) : S.y + S.h * (0.06 + i * 0.15));
    const drive = sub(S, narrow ? [0.56, 0.47, 0.44, 0.25] : [0.8, 0.06, 0.2, 0.36]);
    const server = sub(S, narrow ? [0, 0.56, 0.5, 0.27] : [0.36, 0.69, 0.36, 0.27]);
    const FILES = ['scene.wat.json', 'indicators.wat.json', 'workspace.wat.json'];
    if (a3 > 0) {
      ctx.save();
      ctx.globalAlpha = a3;
      for (let i = 0; i < 3; i++) {
        const cy = chipY(i) + chipH / 2;
        const p0 = { x: P.x + P.w, y: narrow ? cy : P.y + P.h * (0.26 + i * 0.22) };
        flow(ctx, p0, { x: chipX, y: cy }, seg(t3, 0.16 + i * 0.04, 0.42 + i * 0.04), rgba('amber', 0.2), rgba('amber', 0.9), t, i, live);
        if (!narrow) {
          const p1 = { x: drive.x, y: drive.y + drive.h * (0.3 + i * 0.2) };
          flow(ctx, { x: chipX + chipW, y: cy }, p1, seg(t3, 0.5 + i * 0.04, 0.76 + i * 0.04), rgba('amber', 0.9), rgba('emerald', 0.95), t, i + 3, live);
        }
      }
      if (narrow) {
        const x = chipX + chipW / 2;
        const y0 = chipY(2) + chipH;
        const k = seg(t3, 0.52, 0.78);
        if (k > 0) {
          const g = ctx.createLinearGradient(0, y0, 0, drive.y);
          g.addColorStop(0, rgba('amber', 0.9));
          g.addColorStop(1, rgba('emerald', 0.95));
          ctx.strokeStyle = g;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x, y0);
          ctx.lineTo(x, lerp(y0, drive.y, k));
          ctx.stroke();
        }
      }
      // the line that does not exist: browser → our server
      const sA = seg(t3, 0.36, 0.6);
      if (sA > 0) {
        const p0 = { x: P.x + P.w * 0.5, y: P.y + P.h + 34 * u };
        const p1 = narrow ? { x: server.x + server.w * 0.5, y: server.y } : { x: server.x, y: server.y + server.h * 0.5 };
        ctx.globalAlpha = a3 * sA;
        ctx.setLineDash([3, 6]);
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (narrow) {
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p0.x, lerp(p0.y, p1.y, 0.3));
          ctx.moveTo(p0.x, lerp(p0.y, p1.y, 0.7));
          ctx.lineTo(p1.x, p1.y);
        } else {
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p0.x, lerp(p0.y, p1.y, 0.38));
          ctx.moveTo(p0.x, lerp(p0.y, p1.y, 0.78));
          ctx.lineTo(p0.x, p1.y);
          ctx.lineTo(p1.x, p1.y);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        const xx = p0.x;
        const xy = narrow ? lerp(p0.y, p1.y, 0.5) : lerp(p0.y, p1.y, 0.58);
        ctx.strokeStyle = rgba('red', 0.9);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(xx - 5, xy - 5);
        ctx.lineTo(xx + 5, xy + 5);
        ctx.moveTo(xx + 5, xy - 5);
        ctx.lineTo(xx - 5, xy + 5);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* ---- the chart panel ---- */
    const rad = Math.min(20, P.h * 0.08);
    const hh = Math.min(32 * u, P.h * 0.15);
    const pad = Math.min(16 * u, P.w * 0.045);
    rr(ctx, P.x, P.y, P.w, P.h, rad);
    ctx.fillStyle = 'rgba(9,11,14,0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.1 + 0.12 * a3 * seg(t3, 0, 0.2)).toFixed(3) + ')';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (bars.length) {
      const CR = { x: P.x + pad, y: P.y + hh + 2, w: P.w - pad * 2, h: P.h - hh - 2 - pad };
      const sc = mkScale(CR, from, to, { vol: 0.2 });
      ctx.save();
      rr(ctx, P.x + 1, P.y + 1, P.w - 2, P.h - 2, rad);
      ctx.clip();

      ctx.fillStyle = 'rgba(255,255,255,0.045)';
      for (let i = 1; i <= 3; i++) ctx.fillRect(CR.x, Math.round(CR.y + sc.ph * i / 4), CR.w, 1);

      ctx.globalAlpha = bright;
      drawCandles(ctx, sc, reveal, {
        up: '#E8E3D7', down: '#F0503C', volAlpha: 0.34,
        hot: (i) => (c >= 1 && c < 2.1 && reveal - i < 1 ? '#FFD591' : null),
        volHot: (i) => (burst > 0 && i >= 122 && i <= 124 ? rgba('amber', 1) : null)
      });
      ctx.globalAlpha = 1;

      // chapter 4: "candles · 20 50 MA" lands on the chart
      const ma = seg(t4, 0.36, 0.64) * a4;
      if (ma > 0) {
        const endI = from + (reveal - from) * ma;
        drawSeries(ctx, sc, (i) => sma20[i], from, endI, rgba('amber', 0.95), 1.6);
        drawSeries(ctx, sc, (i) => sma50[i], from, endI, rgba('blue', 0.95), 1.6);
      }

      // gold pivot
      const pv = seg(reveal, 119.6, 121.6);
      if (pv > 0) {
        const y = Math.round(sc.y(pivot)) + 0.5;
        ctx.save();
        ctx.globalAlpha = pv * (0.45 + 0.55 * lab);
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = rgba('amber', 0.95);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sc.x(112), y);
        ctx.lineTo(CR.x + CR.w, y);
        ctx.stroke();
        ctx.setLineDash([]);
        if (lab > 0 && full > 0.5) {
          ctx.globalAlpha = pv * lab;
          pillTag(ctx, 'PIVOT ' + pivot.toFixed(2), CR.x + CR.w, y - 14 * u, 9.5 * u, rgba('amber', 1), '#0A0A0B', 'right');
        }
        ctx.restore();
      }

      // base contraction bracket
      const bc = seg(reveal, 115, 118.5) * lab * (c >= 1 ? 1 : 0);
      if (bc > 0 && full > 0.5) {
        let lo = Infinity;
        let hi = -Infinity;
        for (let i = 113; i <= 120; i++) { lo = Math.min(lo, bars[i].l); hi = Math.max(hi, bars[i].h); }
        const x0 = sc.x(113) - sc.bw * 0.6;
        const x1 = sc.x(120) + sc.bw * 0.6;
        const y0 = sc.y(hi) - 6;
        const y1 = sc.y(lo) + 6;
        ctx.save();
        ctx.globalAlpha = bc;
        rr(ctx, x0, y0, x1 - x0, y1 - y0, 6);
        ctx.fillStyle = rgba('emerald', 0.07);
        ctx.fill();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = rgba('emerald', 0.9);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.setLineDash([]);
        label(ctx, T('Base contraction', '베이스 수축'), (x0 + x1) / 2, y1 + 13 * u, 11 * u, rgba('emerald', 1), { align: 'center', weight: 600 });
        ctx.restore();
      }

      // breakout on volume
      if (burst > 0 && c < 2.2) {
        const bx = sc.x(124);
        const by = sc.y(bars[124].c);
        ctx.globalCompositeOperation = 'lighter';
        glow(ctx, bx, by, big * 0.3, 'amber', 0.26 * burst * lab);
        ctx.globalCompositeOperation = 'source-over';
        const ring = seg(reveal, 124, 128);
        if (ring > 0 && ring < 1) {
          ctx.strokeStyle = rgba('amber', 0.7 * (1 - ring));
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(bx, by, 8 + ring * big * 0.12, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (full > 0.5) {
          ctx.save();
          ctx.globalAlpha = burst * lab;
          label(ctx, T('Breakout', '돌파') + ' ↗', sc.x(124) - sc.bw * 1.2, sc.y(bars[124].h) - 4 * u, 12 * u, rgba('amber', 1), { weight: 700, align: 'right' });
          label(ctx, T('Volume ×', '거래량 ×') + volMult, sc.x(121) - sc.bw * 0.4, sc.base - sc.vy(bars[123].v) * 0.72, 10.5 * u, rgba('amber', 1), { mono: true, weight: 700, align: 'right' });
          ctx.restore();
        }
      }

      // replay curtain over the bars that have not opened yet
      if (curtain > 0) {
        const cx0 = CR.x + (reveal - from + 0.5) * sc.bw;
        const cx1 = P.x + P.w;
        ctx.save();
        ctx.globalAlpha = curtain;
        ctx.beginPath();
        ctx.rect(cx0, P.y + hh, cx1 - cx0, P.h - hh);
        ctx.clip();
        const vg = ctx.createLinearGradient(cx0, 0, cx1, 0);
        vg.addColorStop(0, 'rgba(255,255,255,0.07)');
        vg.addColorStop(1, 'rgba(255,255,255,0.02)');
        ctx.fillStyle = vg;
        ctx.fillRect(cx0, P.y + hh, cx1 - cx0, P.h - hh);
        ctx.strokeStyle = 'rgba(255,255,255,0.055)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = cx0 - P.h; x < cx1; x += 10) {
          ctx.moveTo(x, P.y + P.h);
          ctx.lineTo(x + P.h, P.y);
        }
        ctx.stroke();
        const eg = ctx.createLinearGradient(cx0, 0, cx0 + 44, 0);
        eg.addColorStop(0, rgba('amber', 0.2 * (live ? 0.75 + 0.25 * Math.sin(t * 2.4) : 1)));
        eg.addColorStop(1, rgba('amber', 0));
        ctx.fillStyle = eg;
        ctx.fillRect(cx0, P.y + hh, 44, P.h - hh);
        ctx.fillStyle = rgba('amber', 0.95);
        ctx.fillRect(cx0, P.y + hh, 1.4, P.h - hh);
        if (cx1 - cx0 > 70) label(ctx, T('next bar ?', '다음 봉 ?'), cx0 + 10, CR.y + 12 * u, 10.5 * u, rgba('ink', 0.72), { mono: true, weight: 600, max: cx1 - cx0 - 16 });
        ctx.restore();
      }
      ctx.restore();

      // panel header
      const hy = P.y + hh / 2 + 1;
      const dots = c < 1.1 ? 1 - seg(c, 0.9, 1.1) : 0;
      let tx = P.x + pad;
      if (dots > 0) {
        ctx.globalAlpha = dots;
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = 'rgba(255,255,255,0.2)';
          ctx.beginPath();
          ctx.arc(tx + 4 + i * 13 * u, hy, 3.4 * u, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        tx += 46 * u * dots;
      }
      if (hh > 15) {
        label(ctx, 'SYN-001 · W', tx, hy, Math.min(10.5 * u, hh * 0.42), rgba('ink', 0.72), { mono: true, weight: 600, max: P.w * 0.5 });
        if (c >= 0.95 && full > 0.5) {
          const idx = clamp(Math.ceil(reveal) - 1, 0, bars.length - 1);
          ctx.globalAlpha = seg(c, 0.95, 1.1) * lab + a4 * seg(t4, 0.2, 0.4);
          label(ctx, (c < 2.2 ? 'REPLAY ▸ ' : '') + bars[idx].date + '  ' + (idx + 1) + '/' + bars.length, P.x + P.w - pad, hy, 10 * u, rgba('amber', 0.95), { mono: true, weight: 600, align: 'right', max: P.w * 0.6 });
          ctx.globalAlpha = 1;
        }
      }
    }

    /* ---- chapter 1 · the noise in front of the chart ---- */
    if (c < 1.02) {
      for (let i = 0; i < NOISE.length; i++) {
        const card = NOISE[i];
        const k = seg(c, card.at, card.at + 0.3);
        const r = sub(S, card.r);
        if (live && k <= 0) r.y += Math.sin(t * 0.9 + i * 1.7) * 2.5;
        drawNoiseCard(ctx, card, r, u, k);
      }
    }

    /* ---- chapter 3 · your browser → three JSON files → your Drive ---- */
    if (a3 > 0) {
      ctx.save();
      ctx.globalAlpha = a3 * seg(t3, 0.18, 0.34);
      label(ctx, T('My browser', '내 브라우저'), P.x + 2, P.y + P.h + 16 * u, 13 * u, rgba('ink', 0.95), { weight: 700, max: P.w });
      label(ctx, 'IndexedDB', P.x + 2, P.y + P.h + 33 * u, 10.5 * u, rgba('amber', 0.95), { mono: true, weight: 600 });

      for (let i = 0; i < 3; i++) {
        const k = easeOut(seg(t3, 0.3 + i * 0.05, 0.46 + i * 0.05));
        if (k <= 0) continue;
        const y = chipY(i) + (1 - k) * 10;
        ctx.globalAlpha = a3 * k;
        ctx.globalCompositeOperation = 'lighter';
        glow(ctx, chipX + chipW / 2, y + chipH / 2, chipW * 0.7, 'amber', 0.1 * k);
        ctx.globalCompositeOperation = 'source-over';
        rr(ctx, chipX, y, chipW, chipH, chipH / 2);
        ctx.fillStyle = 'rgba(20,17,10,0.96)';
        ctx.fill();
        ctx.strokeStyle = rgba('amber', 0.75);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = rgba('amber', 1);
        ctx.fillRect(chipX + chipH * 0.42, y + chipH * 0.3, chipH * 0.26, chipH * 0.4);
        label(ctx, FILES[i], chipX + chipH * 0.9, y + chipH / 2 + 0.5, Math.min(11 * u, chipH * 0.38), rgba('ink', 0.95), { mono: true, weight: 600, max: chipW - chipH * 1.2 });
      }

      const dl = seg(t3, 0.7, 0.92);
      ctx.globalAlpha = a3 * seg(t3, 0.3, 0.5);
      nodeBox(ctx, drive, dl, 'emerald');
      const dcx = drive.x + drive.w / 2;
      const ic = Math.min(drive.w, drive.h) * 0.2;
      const icy = drive.y + drive.h * 0.32;
      ctx.strokeStyle = dl > 0 ? rgba('emerald', 0.5 + 0.5 * dl) : 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1.6;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(dcx - ic, icy - ic * 0.55);
      ctx.lineTo(dcx - ic * 0.2, icy - ic * 0.55);
      ctx.lineTo(dcx + ic * 0.05, icy - ic * 0.25);
      ctx.lineTo(dcx + ic, icy - ic * 0.25);
      ctx.lineTo(dcx + ic, icy + ic * 0.65);
      ctx.lineTo(dcx - ic, icy + ic * 0.65);
      ctx.closePath();
      ctx.stroke();
      label(ctx, T('My Google Drive', '내 Google Drive'), dcx, drive.y + drive.h * 0.63, 12.5 * u, rgba('ink', 0.95), { weight: 700, align: 'center', max: drive.w - 14 });
      label(ctx, 'drive.file', dcx, drive.y + drive.h * 0.82, 10.5 * u, dl > 0 ? rgba('emerald', 1) : rgba('ink', 0.5), { mono: true, weight: 600, align: 'center', max: drive.w - 14 });

      // our server: unplugged, dark, empty
      const sA = seg(t3, 0.42, 0.66);
      if (sA > 0) {
        ctx.globalAlpha = a3 * sA;
        rr(ctx, server.x, server.y, server.w, server.h, Math.min(18, server.h * 0.2));
        ctx.fillStyle = 'rgba(255,255,255,0.012)';
        ctx.fill();
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = 'rgba(255,255,255,0.2)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.setLineDash([]);
        const sx = server.x + server.w * 0.1;
        for (let i = 0; i < 3; i++) {
          const ry = server.y + server.h * (0.2 + i * 0.12);
          rr(ctx, sx, ry, server.w * 0.22, server.h * 0.075, 2);
          ctx.fillStyle = 'rgba(255,255,255,0.1)';
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          ctx.beginPath();
          ctx.arc(sx + server.w * 0.27, ry + server.h * 0.037, 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
        label(ctx, T('Our server', '우리 서버'), server.x + server.w * 0.44, server.y + server.h * 0.3, 12.5 * u, rgba('ink', 0.62), { weight: 700, max: server.w * 0.5 });
        label(ctx, '0 BYTES · 0 LOGS', server.x + server.w * 0.1, server.y + server.h * 0.74, Math.min(15 * u, server.w * 0.085), rgba('ink', 0.92), { mono: true, weight: 700, max: server.w * 0.8 });
      }
      ctx.restore();
    }

    /* ---- chapter 4 · the chart comes apart into a workbench you assemble ---- */
    if (a4 > 0) {
      const gap = 0.02;
      const L = narrow
        ? { cmd: [0, 0.44, 1, 0.17], volA: [0, 0.63, 0.38, 0.37], volB: [0.62, 0.63, 0.38, 0.37], csvA: [0.4, 0.63, 0.6, 0.37], csvB: [0, 0.63, 0.6, 0.37] }
        : { cmd: [0.62 + gap, 0, 0.38 - gap, 0.62], volA: [0, 0.62 + gap * 1.4, 0.3, 0.38 - gap * 1.4], volB: [0.7, 0.62 + gap * 1.4, 0.3, 0.38 - gap * 1.4], csvA: [0.3 + gap, 0.62 + gap * 1.4, 0.7 - gap, 0.38 - gap * 1.4], csvB: [0, 0.62 + gap * 1.4, 0.7 - gap, 0.38 - gap * 1.4] };
      const enter = function (r, d, dx, dy) {
        const k = easeOut(seg(t4, d, d + 0.24));
        return { r: { x: r.x + dx * (1 - k) * 46, y: r.y + dy * (1 - k) * 46, w: r.w, h: r.h }, k: k };
      };
      const tileBox = function (r, a, hot) {
        rr(ctx, r.x, r.y, r.w, r.h, Math.min(18, r.h * 0.16));
        ctx.fillStyle = 'rgba(12,14,18,0.94)';
        ctx.fill();
        ctx.strokeStyle = hot ? rgba('amber', 0.9) : 'rgba(255,255,255,0.13)';
        ctx.lineWidth = hot ? 1.5 : 1;
        ctx.stroke();
      };
      ctx.save();

      // console tile: say it, and the chart changes
      const cm = enter(sub(S, L.cmd), 0.04, 1, 0);
      if (cm.k > 0) {
        const r = cm.r;
        ctx.globalAlpha = a4 * cm.k;
        tileBox(r);
        const p2 = Math.min(18 * u, r.w * 0.07);
        const fs = Math.min(13 * u, r.w * 0.055);
        const say = '"' + T('candles · 20 50 MA', '캔들 · 20 50 이평') + '"';
        const typed = say.slice(0, Math.round(say.length * seg(t4, 0.1, 0.34)));
        const ly = narrow ? r.y + r.h * 0.34 : r.y + p2 + fs;
        label(ctx, 'wat>', r.x + p2, ly, fs, rgba('amber', 1), { mono: true, weight: 700 });
        ctx.font = '600 ' + fs.toFixed(1) + 'px ' + MONO;
        const px0 = r.x + p2 + ctx.measureText('wat> ').width;
        label(ctx, typed, px0, ly, fs, rgba('ink', 0.96), { mono: true, weight: 600, max: r.w - p2 * 2 - (px0 - r.x - p2) });
        const tw = Math.min(ctx.measureText(typed).width, r.w - p2 * 2 - (px0 - r.x - p2));
        if (!live || Math.sin(t * 6) > -0.2) { ctx.fillStyle = rgba('amber', 0.95); ctx.fillRect(px0 + tw + 2, ly - fs * 0.6, fs * 0.5, fs * 1.15); }
        const rows = [
          [T('candlestick chart', '캔들 차트'), 'ink', 0.38],
          ['MA 20', 'amber', 0.44],
          ['MA 50', 'blue', 0.5]
        ];
        for (let i = 0; i < rows.length; i++) {
          const k = seg(t4, rows[i][2], rows[i][2] + 0.08);
          if (k <= 0) continue;
          ctx.globalAlpha = a4 * cm.k * k;
          if (narrow) {
            const x = r.x + p2 + i * (r.w - p2 * 2) / 3;
            ctx.fillStyle = rgba(rows[i][1], 1);
            ctx.fillRect(x, r.y + r.h * 0.72 - 1, 12, 2.5);
            label(ctx, rows[i][0], x + 18, r.y + r.h * 0.72, fs * 0.86, rgba('ink', 0.8), { mono: true, max: (r.w - p2 * 2) / 3 - 24 });
          } else {
            const y = ly + fs * 2.6 + i * fs * 2.1;
            label(ctx, '✓', r.x + p2, y, fs, rgba('emerald', 1), { mono: true, weight: 700 });
            ctx.fillStyle = rgba(rows[i][1], 1);
            ctx.fillRect(r.x + p2 + fs * 1.5, y - 1, fs * 1.3, 2.5);
            label(ctx, rows[i][0], r.x + p2 + fs * 3.4, y, fs * 0.95, rgba('ink', 0.84), { mono: true, max: r.w - p2 * 2 - fs * 3.4 });
          }
        }
        const kj = seg(t4, 0.58, 0.72);
        if (!narrow && kj > 0) {
          const jy = ly + fs * 2.6 + 3 * fs * 2.1 + fs * 0.6;
          const jl = ['scene.wat.json', '{ "series": "candles",', '  "ma": [20, 50] }'];
          ctx.globalAlpha = a4 * cm.k * kj;
          rr(ctx, r.x + p2, jy, r.w - p2 * 2, fs * 6.6, 10);
          ctx.fillStyle = 'rgba(255,255,255,0.045)';
          ctx.fill();
          for (let i = 0; i < jl.length; i++) {
            label(ctx, jl[i], r.x + p2 * 1.7, jy + fs * 1.5 + i * fs * 1.75, fs * 0.88, i ? rgba('ink', 0.78) : rgba('amber', 0.9), { mono: true, weight: i ? 500 : 700, max: r.w - p2 * 3.4 });
          }
        }
        if (!narrow) {
          ctx.globalAlpha = a4 * cm.k * seg(t4, 0.56, 0.66);
          label(ctx, T('buttons · words · AI', '버튼으로 · 말로 · AI로'), r.x + p2, r.y + r.h - p2 - 2, fs * 0.86, rgba('ink', 0.5), { mono: true, max: r.w - p2 * 2 });
        }
      }

      // CSV drop tile slides over to make room
      const sw = easeIO(seg(t4, 0.52, 0.74));
      const csvIn = enter(mixRect(sub(S, L.csvA), sub(S, L.csvB), easeIO(seg(t4, 0.56, 0.78))), 0.14, 0, 1);
      if (csvIn.k > 0) {
        const r = csvIn.r;
        const done = seg(t4, 0.9, 0.98);
        ctx.globalAlpha = a4 * csvIn.k;
        tileBox(r);
        const p2 = Math.min(14 * u, r.w * 0.05);
        rr(ctx, r.x + p2, r.y + p2, r.w - p2 * 2, r.h - p2 * 2, 10);
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = done > 0 ? rgba('emerald', 0.4 + 0.5 * done) : 'rgba(255,255,255,0.2)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.setLineDash([]);
        const names = ['TradingView', 'Yahoo', 'Stooq', 'KRX'];
        const cols = narrow ? 2 : 4;
        const cw = (r.w - p2 * 4) / cols;
        const chh = Math.min(30 * u, (r.h - p2 * 4) / (narrow ? 3.4 : 2.6));
        for (let i = 0; i < names.length; i++) {
          const k = seg(t4, 0.68 + i * 0.05, 0.8 + i * 0.05);
          if (k <= 0) continue;
          const e = easeOut(k);
          const x = r.x + p2 * 2 + (i % cols) * cw;
          const y = (narrow ? r.y + p2 * 2 : r.y + r.h / 2 - chh * 0.9) + Math.floor(i / cols) * (chh + 6) - (1 - e) * 34;
          ctx.globalAlpha = a4 * csvIn.k * k;
          rr(ctx, x, y, cw - 6, chh, chh / 2);
          ctx.fillStyle = 'rgba(255,255,255,0.07)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.16)';
          ctx.stroke();
          label(ctx, names[i], x + (cw - 6) / 2, y + chh / 2 + 0.5, Math.min(11 * u, chh * 0.44), rgba('ink', 0.95), { weight: 600, align: 'center', max: cw - 18 });
        }
        ctx.globalAlpha = a4 * csvIn.k;
        label(ctx, done > 0.5 ? '✓ CSV · 100% LOCAL' : T('drop any CSV here', 'CSV를 여기에 드롭'), r.x + r.w / 2, r.y + r.h - p2 * 2 - 2, 10.5 * u, done > 0.5 ? rgba('emerald', 1) : rgba('ink', 0.55), { mono: true, weight: 600, align: 'center', max: r.w - p2 * 4 });
      }

      // volume module: unlocked, lifted, dragged to a new slot
      const vIn = enter(mixRect(sub(S, L.volA), sub(S, L.volB), sw), 0.1, -1, 0);
      if (vIn.k > 0) {
        const lift = Math.sin(Math.PI * sw);
        const held = seg(t4, 0.46, 0.52) * (1 - seg(t4, 0.74, 0.8));
        const r = { x: vIn.r.x - vIn.r.w * 0.02 * held, y: vIn.r.y - 16 * lift - vIn.r.h * 0.02 * held, w: vIn.r.w * (1 + 0.04 * held), h: vIn.r.h * (1 + 0.04 * held) };
        ctx.globalAlpha = a4 * vIn.k;
        if (held > 0) {
          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,0.7)';
          ctx.shadowBlur = 40 * held;
          ctx.shadowOffsetY = 18 * held;
          tileBox(r, 1, true);
          ctx.restore();
        }
        tileBox(r, 1, held > 0.5);
        const p2 = Math.min(12 * u, r.w * 0.08);
        label(ctx, 'VOL', r.x + p2, r.y + p2 + 5, 9.5 * u, rgba('ink', 0.6), { mono: true, weight: 700 });
        if (bars.length) {
          const n = 22;
          const bw = (r.w - p2 * 2) / n;
          let vmax = 1;
          for (let i = 0; i < n; i++) vmax = Math.max(vmax, bars[108 + i].v);
          for (let i = 0; i < n; i++) {
            const b = bars[108 + i];
            const vh = (r.h - p2 * 2 - 18) * (b.v / vmax);
            ctx.fillStyle = i >= 14 && i <= 16 ? rgba('amber', 0.95) : b.c >= b.o ? 'rgba(232,227,215,0.5)' : 'rgba(240,80,60,0.6)';
            ctx.fillRect(r.x + p2 + i * bw + bw * 0.18, r.y + r.h - p2 - vh, bw * 0.64, vh);
          }
        }
        if (held > 0) {
          ctx.globalAlpha = a4 * held;
          const bx = r.x + r.w / 2;
          const by = r.y - 15 * u;
          const tag = '🔓 ' + T('drag to assemble', '드래그 조립');
          ctx.font = '700 ' + (11 * u).toFixed(1) + 'px ' + SANS;
          const tw = ctx.measureText(tag).width + 20;
          const tx = clamp(bx - tw / 2, S.x, S.x + S.w - tw);
          rr(ctx, tx, by - 12 * u, tw, 24 * u, 12 * u);
          ctx.fillStyle = rgba('amber', 1);
          ctx.fill();
          label(ctx, tag, tx + tw / 2, by + 0.5, 11 * u, '#0A0A0B', { weight: 700, align: 'center' });
          // pointer
          const cx = r.x + r.w * 0.62;
          const cy = r.y + r.h * 0.56;
          ctx.fillStyle = '#fff';
          ctx.strokeStyle = '#000';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx, cy + 17);
          ctx.lineTo(cx + 4.6, cy + 12.6);
          ctx.lineTo(cx + 8, cy + 19.5);
          ctx.lineTo(cx + 10.6, cy + 18.2);
          ctx.lineTo(cx + 7.4, cy + 11.6);
          ctx.lineTo(cx + 12.6, cy + 11.6);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  let storyTextTop = 0;
  function measureStory() {
    storyTextTop = 0;
    if (!st.motion || !el.chapters) return;
    let top = Infinity;
    el.chapters.forEach(function (ch) { top = Math.min(top, ch.offsetTop); });
    if (isFinite(top) && top > 0) storyTextTop = top;
  }
  const STILL_AT = [0.52 / 4, 1.93 / 4, 2.93 / 4, 3.98 / 4];
  function drawStory() {
    const cv = fit(el.story);
    renderStory(cv.ctx, cv.w, cv.h, scr.story, clock / 1000, false);
  }
  function drawStills() {
    el.stills.forEach(function (canvas, i) {
      const cv = fit(canvas, true);
      if (cv.w < 8) return;
      renderStory(cv.ctx, cv.w, cv.h, STILL_AT[i], 0, true);
    });
  }

  /* ======================================================================
     ACT 5 · finale — a gold breakout over a dark horizon, and its reflection
     ====================================================================== */
  function drawFinale() {
    const cv = fit(el.finale);
    const ctx = cv.ctx;
    const w = cv.w;
    const h = cv.h;
    ctx.clearRect(0, 0, w, h);
    const t = clock / 1000;
    const y0 = Math.round(h * 0.76) + 0.5;
    const big = Math.max(w, h);
    const a = 96;
    const b = 176;
    const X = (i) => w * (-0.02 + 1.04 * (i - a) / (b - a));

    ctx.globalCompositeOperation = 'lighter';
    const bxo = bars.length ? X(124) : w * 0.36;
    glow(ctx, bxo, y0, big * 0.42, 'amber', 0.2);
    glow(ctx, w * 0.9, y0 - h * 0.3, big * 0.4, 'blue', 0.07);
    glow(ctx, w * 0.06, y0, big * 0.3, 'emerald', 0.07);
    ctx.globalCompositeOperation = 'source-over';

    if (bars.length) {
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = a; i < b; i++) { lo = Math.min(lo, bars[i].c); hi = Math.max(hi, bars[i].c); }
      // stay under the button while passing the copy, then climb once clear of it
      const clear = el.finaleCopy.offsetTop + el.finalePill.offsetTop + el.finalePill.offsetHeight + 26;
      const topY = w < 760 ? clear : h * 0.1;
      const span = Math.max(60, y0 - 10 - topY);
      let plateau = lo;
      for (let i = 126; i <= 148; i++) plateau = Math.max(plateau, bars[i].c);
      const N = (v) => Math.log(v / lo) / Math.log(hi / lo);
      const room = clamp((y0 - 10 - clear) / span, 0.05, 1);
      const gamma = clamp(Math.log(room) / Math.log(N(plateau)), 1, 3.6);
      const Y = (v) => y0 - 10 - span * Math.pow(N(v), gamma);
      const pts = [];
      for (let i = a; i < b; i++) pts.push({ x: X(i), y: Y(bars[i].c) });
      const trace = function (flip, wob) {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const y = flip ? y0 + (y0 - pts[i].y) * 0.42 : pts[i].y;
          const x = pts[i].x + (flip ? Math.sin(t * 1.1 + i * 0.5) * wob : 0);
          if (!i) { ctx.moveTo(x, y); continue; }
          const py = flip ? y0 + (y0 - pts[i - 1].y) * 0.42 : pts[i - 1].y;
          const pxx = pts[i - 1].x + (flip ? Math.sin(t * 1.1 + (i - 1) * 0.5) * wob : 0);
          ctx.quadraticCurveTo(pxx, py, (pxx + x) / 2, (py + y) / 2);
        }
      };
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      // glow under the curve
      const ag = ctx.createLinearGradient(0, y0 - span, 0, y0);
      ag.addColorStop(0, rgba('amber', 0.13));
      ag.addColorStop(1, rgba('amber', 0));
      trace(false, 0);
      ctx.lineTo(pts[pts.length - 1].x, y0);
      ctx.lineTo(pts[0].x, y0);
      ctx.closePath();
      ctx.fillStyle = ag;
      ctx.fill();
      // the curve
      const sg = ctx.createLinearGradient(0, 0, w, 0);
      sg.addColorStop(0, rgba('amber', 0.15));
      sg.addColorStop(0.36, rgba('amber', 0.95));
      sg.addColorStop(1, '#FFE2AE');
      trace(false, 0);
      ctx.strokeStyle = sg;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      // reflection
      const rg = ctx.createLinearGradient(0, y0, 0, y0 + span * 0.42);
      rg.addColorStop(0, rgba('amber', 0.34));
      rg.addColorStop(1, rgba('amber', 0));
      trace(true, st.motion && !st.paused ? 2.2 : 0);
      ctx.strokeStyle = rg;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      // a light that keeps travelling up the curve
      const f = st.motion ? (t * 0.06) % 1 : 0.62;
      const fi = f * (pts.length - 1);
      const i0 = Math.floor(fi);
      const q = pts[Math.min(pts.length - 1, i0 + 1)];
      const q0 = pts[i0];
      const lx = lerp(q0.x, q.x, fi - i0);
      const ly = lerp(q0.y, q.y, fi - i0);
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, lx, ly, 70, 'amber', 0.5);
      glow(ctx, lx, y0 + (y0 - ly) * 0.42, 50, 'amber', 0.16);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#FFF1D6';
      ctx.beginPath();
      ctx.arc(lx, ly, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // horizon
    const hg = ctx.createLinearGradient(0, 0, w, 0);
    hg.addColorStop(0, 'rgba(255,255,255,0)');
    hg.addColorStop(0.5, 'rgba(255,255,255,0.3)');
    hg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, y0 - 0.5, w, 1);
  }

  /* ======================================================================
     ACT 4 · skin previews (real SYN-001 bars in each skin's own palette)
     ====================================================================== */
  function drawSkins() {
    el.skins.forEach(function (card) {
      const canvas = card.querySelector('canvas');
      if (!canvas) return;
      const cv = fit(canvas, true);
      const ctx = cv.ctx;
      const w = cv.w;
      const h = cv.h;
      ctx.clearRect(0, 0, w, h);
      if (!bars.length || w < 8) return;
      const cs = win.getComputedStyle(card);
      const v = (name) => cs.getPropertyValue(name).trim();
      const R = { x: w * 0.05, y: h * 0.2, w: w * 0.9, h: h * 0.72 };
      const sc = mkScale(R, 98, 136, { vol: 0.2 });
      ctx.fillStyle = v('--s-grid');
      for (let i = 0; i <= 3; i++) ctx.fillRect(0, Math.round(R.y + sc.ph * i / 3), w, 1);
      drawCandles(ctx, sc, 134, { up: v('--s-up'), down: v('--s-down'), volAlpha: 0.42 });
      drawSeries(ctx, sc, (i) => bars[i].maShort, 98, 134, v('--s-ma'), 1.3);
      const y = Math.round(sc.y(pivot)) + 0.5;
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = v('--s-accent');
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sc.x(112), y);
      ctx.lineTo(w, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.72;
      label(ctx, 'SYN-001 · W', w * 0.05, h * 0.1, Math.max(9, w * 0.034), v('--s-ink'), { mono: true, weight: 600 });
      ctx.globalAlpha = 1;
    });
  }

  /* ======================================================================
     ACT 3 · manifesto — words light up as they cross the reading line
     ====================================================================== */
  let mfWords = [];
  let mfKeys = [];
  let mfLit = 0;
  function buildManifesto() {
    const ko = root.dataset.lang === 'ko';
    mfWords = [];
    el.mfLines.forEach(function (line) {
      const src = (ko ? line.dataset.mfKo : line.dataset.mfEn) || line.textContent;
      line.textContent = '';
      src.split('*').forEach(function (part, idx) {
        part.split(/(\s+)/).forEach(function (tok) {
          if (!tok) return;
          if (/^\s+$/.test(tok)) { line.appendChild(doc.createTextNode(' ')); return; }
          const s = doc.createElement('span');
          s.className = idx % 2 ? 'w a' : 'w';
          s.textContent = tok;
          line.appendChild(s);
          mfWords.push(s);
        });
      });
    });
    mfLit = 0;
    measureManifesto();
  }
  function measureManifesto() {
    const sy = win.scrollY;
    const vw = Math.max(1, root.clientWidth);
    mfKeys = mfWords.map(function (s) {
      const r = s.getBoundingClientRect();
      return r.top + sy + r.height * 0.5 + (r.left / vw) * r.height * 0.9;
    });
    lightManifesto(true);
  }
  function lightManifesto(reset) {
    if (reset) { mfWords.forEach((s) => s.classList.remove('on')); mfLit = 0; }
    if (!st.motion) return;
    const line = win.scrollY + win.innerHeight * 0.74;
    while (mfLit < mfWords.length && mfKeys[mfLit] < line) mfWords[mfLit++].classList.add('on');
    while (mfLit > 0 && mfKeys[mfLit - 1] >= line) mfWords[--mfLit].classList.remove('on');
  }

  /* ======================================================================
     count-up numbers, pointer light on the bento, scroll reveal
     ====================================================================== */
  function fmtCount(node, v) {
    const d = +node.dataset.decimals || 0;
    return (node.dataset.prefix || '') + v.toFixed(d) + (node.dataset.suffix || '');
  }
  function countUp(node) {
    const target = parseFloat(node.dataset.count);
    const final = fmtCount(node, target);
    if (!st.motion || st.paused || node.dataset.done) { node.textContent = final; return; }
    node.dataset.done = '1';
    const t0 = performance.now();
    const dur = target === 0 ? 900 : 1500;
    const d = +node.dataset.decimals || 0;
    const top = d ? 9.99 : node.dataset.suffix === '%' ? 99 : 9;
    (function step(now) {
      const k = clamp((now - t0) / dur);
      if (k >= 1 || !st.motion) { node.textContent = final; return; }
      // zeros roll like a counter being reset; real figures count up
      node.textContent = fmtCount(node, target === 0 ? Math.random() * top * (1 - k) : target * easeOut(k));
      win.requestAnimationFrame(step);
    })(t0);
  }

  /* ======================================================================
     scroll + frame loop
     ====================================================================== */
  const vis = { hero: true, story: false, finale: false };
  const dirty = { hero: true, story: true, finale: true };
  let clock = 0;
  let last = 0;
  let raf = 0;
  let scrollDirty = true;

  function playing() { return st.motion && !st.paused && !doc.hidden; }
  function request() { if (!raf) raf = win.requestAnimationFrame(frame); }
  function invalidate() { dirty.hero = dirty.story = dirty.finale = true; request(); }

  function updateScroll() {
    const y = win.scrollY;
    const vh = win.innerHeight;
    el.nav.classList.toggle('is-scrolled', y > 8);
    scr.hero = clamp(y / Math.max(1, el.heroSec.offsetHeight));
    if (st.motion) {
      el.heroCopy.style.opacity = clamp(1 - scr.hero * 1.7).toFixed(3);
      el.heroCopy.style.transform = 'translate3d(0,' + (-scr.hero * 90).toFixed(1) + 'px,0) scale(' + (1 - scr.hero * 0.06).toFixed(4) + ')';
      const r = el.storySec.getBoundingClientRect();
      scr.storyT = clamp(-r.top / Math.max(1, r.height - vh));
      if (st.paused) scr.story = scr.storyT;
      lightManifesto(false);
    }
    dirty.hero = dirty.story = true;
  }

  function placeChapters() {
    const c = scr.story * 4;
    el.chapters.forEach(function (ch, i) {
      const local = c - i;
      const kin = i === 0 ? 1 : seg(local, -0.1, 0.12);
      const kout = i === 3 ? 0 : seg(local, 0.84, 1.0);
      const o = kin * (1 - kout);
      ch.style.setProperty('--o', o.toFixed(3));
      ch.style.setProperty('--y', ((1 - kin) * 34 - kout * 34).toFixed(1) + 'px');
      ch.classList.toggle('is-off', o <= 0.004);
    });
    el.rail.forEach(function (li, i) { li.style.setProperty('--f', clamp(c - i).toFixed(3)); });
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min(100, now - (last || now));
    last = now;
    const play = playing();
    if (play) { clock += dt; if (vis.hero && bars.length) heroClock += dt; }
    if (scrollDirty) { scrollDirty = false; updateScroll(); }
    if (st.motion) {
      if (play) {
        const d = scr.storyT - scr.story;
        if (Math.abs(d) > 0.0004) { scr.story += d * 0.16; dirty.story = true; } else scr.story = scr.storyT;
      }
      if (dirty.story) placeChapters();
      if (vis.story && (play || dirty.story)) drawStory();
    }
    if (vis.hero && (play || dirty.hero)) drawHero();
    if (vis.finale && (play || dirty.finale)) drawFinale();
    dirty.hero = dirty.story = dirty.finale = false;
    if (play && (vis.hero || vis.story || vis.finale)) request(); else last = 0;
  }

  /* ======================================================================
     language + motion mode
     ====================================================================== */
  function applyLang() {
    if (I18N) I18N.applyDom();
    const lang = I18N ? I18N.lang : 'en';
    const ko = lang === 'ko';
    root.dataset.lang = lang;
    root.lang = lang;
    doc.title = ko ? 'We Are All Traders — 우리는 모두 트레이더다' : 'We Are All Traders — Before a chart, we are all traders';
    doc.querySelectorAll('[data-set-lang]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.setLang === lang)); });
    doc.querySelectorAll('[data-lang-link]').forEach(function (a) { a.setAttribute('href', a.dataset.langLink + '?lang=' + lang); });
    syncToggle();
    buildManifesto();
    measureStory();
    root.classList.add('i18n-ready');
    if (!st.motion) drawStills();
    invalidate();
  }
  function syncToggle() {
    el.toggle.hidden = !st.motion;
    el.toggle.classList.toggle('is-paused', st.paused);
    el.toggle.setAttribute('aria-label', st.paused ? T('Play motion', '모션 재생') : T('Pause motion', '모션 일시정지'));
  }
  function applyMode() {
    st.motion = !mqReduce.matches;
    root.classList.toggle('motion', st.motion);
    fits.delete(el.hero);
    fits.delete(el.story);
    fits.delete(el.finale);
    if (!st.motion) {
      st.paused = false;
      el.heroCopy.style.opacity = '';
      el.heroCopy.style.transform = '';
      el.chapters.forEach(function (ch) { ch.style.removeProperty('--o'); ch.style.removeProperty('--y'); ch.classList.remove('is-off'); });
      doc.querySelectorAll('.reveal').forEach((n) => n.classList.add('in'));
      doc.querySelectorAll('[data-count]').forEach(countUp);
      drawStills();
    }
    syncToggle();
    measureManifesto();
    measureStory();
    scrollDirty = true;
    invalidate();
  }

  function init() {
    el.nav = doc.getElementById('nav');
    el.heroSec = doc.getElementById('top');
    el.heroCopy = doc.getElementById('heroCopy');
    el.cta = doc.querySelector('.hero .cta-row');
    el.trust = doc.querySelector('.hero .trust');
    el.hero = doc.getElementById('heroCanvas');
    el.storySec = doc.getElementById('story');
    el.story = doc.getElementById('storyCanvas');
    el.finaleSec = doc.getElementById('finale');
    el.finale = doc.getElementById('finaleCanvas');
    el.finaleCopy = doc.querySelector('.finale-copy');
    el.finalePill = doc.querySelector('.finale .pill');
    el.toggle = doc.getElementById('motionToggle');
    el.bento = doc.getElementById('bento');
    el.chapters = Array.from(doc.querySelectorAll('.chapter'));
    el.stills = Array.from(doc.querySelectorAll('.chapter-still'));
    el.rail = Array.from(doc.querySelectorAll('#storyRail li'));
    el.mfLines = Array.from(doc.querySelectorAll('.mf-line'));
    el.skins = Array.from(doc.querySelectorAll('.skin'));
    el.cards = Array.from(doc.querySelectorAll('.bento .card'));

    applyLang();
    if (I18N) I18N.subscribe(applyLang);
    doc.querySelectorAll('[data-set-lang]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (I18N) I18N.setLang(b.dataset.setLang);
      });
    });

    el.toggle.addEventListener('click', function () {
      st.paused = !st.paused;
      syncToggle();
      scrollDirty = true;
      invalidate();
    });
    if (mqReduce.addEventListener) mqReduce.addEventListener('change', applyMode);

    win.addEventListener('scroll', function () { scrollDirty = true; request(); }, { passive: true });
    let resizeTimer = 0;
    win.addEventListener('resize', function () {
      fits.delete(el.hero);
      fits.delete(el.story);
      fits.delete(el.finale);
      measureStory();
      scrollDirty = true;
      invalidate();
      win.clearTimeout(resizeTimer);
      resizeTimer = win.setTimeout(function () {
        measureManifesto();
        drawSkins();
        if (!st.motion) drawStills();
      }, 140);
    });
    win.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      ptr.x = e.clientX / Math.max(1, win.innerWidth);
      ptr.y = e.clientY / Math.max(1, win.innerHeight);
    }, { passive: true });
    doc.addEventListener('visibilitychange', function () { last = 0; request(); });

    // pointer-follow hairline on the bento cards
    let glowRaf = 0;
    let gx = 0;
    let gy = 0;
    el.bento.addEventListener('pointermove', function (e) {
      gx = e.clientX;
      gy = e.clientY;
      if (glowRaf) return;
      glowRaf = win.requestAnimationFrame(function () {
        glowRaf = 0;
        el.cards.forEach(function (card) {
          const r = card.getBoundingClientRect();
          card.style.setProperty('--mx', (gx - r.left).toFixed(1) + 'px');
          card.style.setProperty('--my', (gy - r.top).toFixed(1) + 'px');
        });
      });
    }, { passive: true });
    el.bento.addEventListener('pointerleave', function () {
      el.cards.forEach(function (card) { card.style.removeProperty('--mx'); card.style.removeProperty('--my'); });
    });

    if ('IntersectionObserver' in win) {
      const stage = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          const key = en.target === el.heroSec ? 'hero' : en.target === el.storySec ? 'story' : 'finale';
          vis[key] = en.isIntersecting;
          dirty[key] = true;
        });
        request();
      }, { rootMargin: '80px 0px' });
      [el.heroSec, el.storySec, el.finaleSec].forEach((n) => stage.observe(n));

      const reveal = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          en.target.classList.add('in');
          en.target.querySelectorAll('[data-count]').forEach(countUp);
          reveal.unobserve(en.target);
        });
      }, { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });
      doc.querySelectorAll('.reveal').forEach((n) => reveal.observe(n));
    } else {
      vis.story = vis.finale = true;
      doc.querySelectorAll('.reveal').forEach((n) => n.classList.add('in'));
    }

    const onData = function () {
      if (bars.length || !prepare()) return;
      drawSkins();
      if (!st.motion) drawStills();
      invalidate();
    };
    onData();
    if (!bars.length) {
      const tag = doc.querySelector('script[src*="data/catalog.js"]');
      if (tag) tag.addEventListener('load', onData);
      win.addEventListener('load', onData);
    }

    applyMode();
  }

  function boot() {
    try {
      init();
    } catch (err) {
      // never leave the page half-hidden: fall back to the plain static cover
      root.classList.remove('motion');
      root.classList.add('i18n-ready');
      console.error('[landing]', err);
    }
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();
})();
