/* ==========================================================================
   We Are All Traders — Deterministic PNG Card (16:9 / 9:16 / 1:1),
   WebM Replay Recorder & Blind 60s X-Shareable Result Card Exporter
   ========================================================================== */
(function (global) {
  'use strict';

  const CARD_SIZES = {
    '16:9': { w: 1920, h: 1080, tag: '16x9-youtube' },
    '9:16': { w: 1080, h: 1920, tag: '9x16-shorts' },
    '1:1':  { w: 1200, h: 1200, tag: '1x1-social' }
  };

  const VIDEO_SIZES = {
    '16:9': { w: 1280, h: 720, tag: '16x9' },
    '9:16': { w: 720,  h: 1280, tag: '9x16' },
    '1:1':  { w: 960,  h: 960, tag: '1x1' }
  };

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  // The motion card: title, caption and colophon are painted on the canvas so a saved
  // frame is complete. The chart inside is the same renderer as the live canvas.
  function renderEditorialFrame(ctx, w, h, opts) {
    const o = opts || {};
    const store = global.WATStore;
    const chart = store.getActiveChart();
    const bars = store.getActiveBars();
    const scene = store.scene;
    const ui = scene.ui || store.defaultUi();
    const pal = store.THEME_PALETTES[scene.theme] || store.THEME_PALETTES['pirate-night'];
    const F = store.fontsFor(scene.theme);
    const isDark = !store.THEMES[scene.theme] || store.THEMES[scene.theme].mode !== 'paper';
    const blind = o.forceBlind != null ? o.forceBlind : store.isBlind();
    const bg = scene.style.plotBg || pal.plotBg;
    const ink = pal.ink;
    const mute = pal.mute;
    const accent = isDark ? (ui.accent || pal.amber) : pal.amber;
    const u = Math.min(w, h) / 100;
    const tall = h > w;
    const x = 5 * u;

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const n = bars.length;
    const lastIdx = Math.max(0, Math.min(n - 1, o.forceReplayBar != null ? Math.floor(o.forceReplayBar) : (store.cutoff().active ? store.cutoff().idx : n - 1)));
    const cur = bars[lastIdx];
    const weekly = store.workspace.tf !== 'daily';
    const caseNo = chart.sourceId === 'local' ? 'MY CHART' : '사례 ' + String(chart.chartId).replace(/\D/g, '');

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '700 ' + 2.5 * u + 'px ' + F.mono;
    ctx.fillStyle = accent;
    const brand = 'WE ARE ALL TRADERS';
    ctx.fillText(brand, x, (tall ? 9 : 7.5) * u);
    ctx.fillStyle = mute;
    ctx.fillText('  ·  ' + (blind ? 'BLIND' : caseNo), x + ctx.measureText(brand).width, (tall ? 9 : 7.5) * u);
    ctx.fillStyle = accent;
    ctx.fillRect(x, (tall ? 12 : 10) * u, 6 * u, Math.max(1.5, 0.45 * u));

    const headline = blind ? 'BLIND CASE · ????'
      : ((o.headline && String(o.headline).trim()) || (scene.card && scene.card.title) || chart.title || chart.chartId);
    let ts = (tall ? 9.2 : 7.2) * u;
    ctx.font = '800 ' + ts + 'px ' + F.display;
    const maxW = w - 10 * u;
    if (ctx.measureText(headline).width > maxW) {
      ts *= Math.max(0.5, maxW / ctx.measureText(headline).width);
      ctx.font = '800 ' + ts + 'px ' + F.display;
    }
    ctx.fillStyle = ink;
    ctx.fillText(headline, x, (tall ? 20.5 : 16.5) * u);

    ctx.font = '500 ' + 2.7 * u + 'px ' + F.mono;
    ctx.fillStyle = mute;
    const sub = o.subline || (blind
      ? (weekly ? '주봉' : '일봉') + ' · BAR #' + lastIdx
      : (chart.sourceId === 'local' ? '내 차트' : chart.chartId) + ' · ' + (weekly ? '주봉' : '일봉') + ' · ' + (cur ? cur.date : '') + ' · ' + (chart.sourceId === 'local' ? '로컬 데이터' : '합성 데이터'));
    ctx.fillText(String(sub).slice(0, 90), x, (tall ? 26 : 21) * u);

    if (Array.isArray(o.pills) && o.pills.length) {
      let pxp = x;
      const py = (tall ? 29 : 23.2) * u;
      ctx.font = '700 ' + 2.3 * u + 'px ' + F.mono;
      o.pills.slice(0, 4).forEach((t) => {
        const pw = ctx.measureText(t).width + 2.4 * u;
        ctx.strokeStyle = accent;
        ctx.lineWidth = Math.max(1, 0.18 * u);
        ctx.strokeRect(pxp, py, pw, 4.2 * u);
        ctx.fillStyle = accent;
        ctx.fillText(t, pxp + 1.2 * u, py + 2.95 * u);
        pxp += pw + 1.2 * u;
      });
    }

    const padT = (tall ? 34 : 28) * u;
    const padB = (tall ? 31 : 18) * u;
    const chartX = x;
    const chartW = w - x - 3 * u;
    const chartH = h - padT - padB;
    const scale = Math.max(1, (tall ? w : h) / 560);
    ctx.save();
    ctx.beginPath();
    ctx.rect(chartX, padT, chartW, chartH);
    ctx.clip();
    ctx.translate(chartX, padT);
    ctx.scale(scale, scale);
    global.WATChart.renderToContext(ctx, chartW / scale, chartH / scale, {
      card: true,
      interactive: false,
      forceReplayBar: o.forceReplayBar != null ? o.forceReplayBar : (store.cutoff().active ? store.workspace.replayBar : null),
      forceBlind: o.forceBlind != null ? o.forceBlind : undefined,
      viewStart: 0,
      viewEnd: n - 1
    });
    ctx.restore();

    /* caption track: bar-bound, same clock as the replay cursor */
    const captionsOn = !scene.card || scene.card.captions !== false;
    if (captionsOn && !blind) {
      const pos = o.forceReplayBar != null ? o.forceReplayBar : (store.cutoff().active ? store.workspace.replayBar : n - 1);
      const caps = store.getMotionAnnotations().filter((a) => a.type === 'caption');
      const cap = caps.find((c) => pos >= store.annBar(c, c.startBar) && pos <= store.annBar(c, c.endBar) + 0.999);
      if (cap && cap.label) {
        const s0 = store.annBar(cap, cap.startBar);
        const e0 = store.annBar(cap, cap.endBar) + 1;
        const a = Math.max(0, Math.min(1, (pos - s0) / 1.2 + 0.25, (e0 - pos) / 1.2 + 0.25));
        ctx.globalAlpha = a;
        const size = (tall ? 5.6 : 4.4) * u;
        ctx.font = '700 ' + size + 'px ' + F.display;
        ctx.fillStyle = ink;
        const words = String(cap.label).split(' ');
        const lines = [];
        let line = '';
        for (const word of words) {
          if (ctx.measureText(line + ' ' + word).width > w - 10 * u && line) { lines.push(line); line = word; }
          else line = line ? line + ' ' + word : word;
        }
        lines.push(line);
        const y0 = h - (tall ? 21 : 9.5) * u;
        lines.slice(0, 3).forEach((ln, k) => ctx.fillText(ln, x, y0 + k * size * 1.28));
        ctx.globalAlpha = 1;
      }
    }

    ctx.font = '500 ' + 2.2 * u + 'px ' + F.mono;
    ctx.fillStyle = mute;
    ctx.textAlign = 'left';
    ctx.fillText('wearealltraders.org', x, h - 3.6 * u);
    ctx.textAlign = 'right';
    ctx.fillText(chart.sourceId === 'local' ? 'NO LOGIN · 교육용 · 투자 권유 아님' : 'NO LOGIN · CC0 합성 · 교육용 · 투자 권유 아님', w - 5 * u, h - 3.6 * u);
    ctx.textAlign = 'left';
    if (o.progress != null) {
      ctx.fillStyle = accent;
      ctx.fillRect(0, h - Math.max(2, 0.6 * u), w * Math.max(0, Math.min(1, o.progress)), Math.max(2, 0.6 * u));
    }
  }

  const Exporter = {
    selectedRatio: '16:9',
    isRecording: false,
    lastExport: null, // { name, type, bytes, at } of the most recent local download
    CARD_SIZES,
    VIDEO_SIZES,
    renderFrame: renderEditorialFrame,

    exportPng(ratioKey, headline, extraOpts) {
      const spec = CARD_SIZES[ratioKey || this.selectedRatio] || CARD_SIZES['16:9'];
      const off = document.createElement('canvas');
      off.width = spec.w;
      off.height = spec.h;
      const ctx = off.getContext('2d');
      renderEditorialFrame(ctx, spec.w, spec.h, Object.assign({ headline }, extraOpts || {}));

      return new Promise((resolve, reject) => {
        off.toBlob((blob) => {
          if (!blob) return reject(new Error('PNG 생성에 실패했어요.'));
          const cid = global.WATStore.workspace.chartId;
          const fname = (extraOpts && extraOpts.filename) || (cid + '-' + spec.tag + '.png');
          this.lastExport = { name: fname, type: blob.type, bytes: blob.size, at: Date.now() };
          triggerDownload(blob, fname);
          resolve(fname);
        }, 'image/png');
      });
    },

    exportBlindResultCard(result) {
      return this.exportPng('1:1', '오늘의 블라인드 60초 · ' + result.score + '점', {
        subline: result.verdict + '  ·  ' + result.detail,
        pills: [
          '판단: ' + result.choiceLabel,
          '피벗 대비 ' + result.distPct + '%',
          '이후 10봉 ' + (result.afterPct >= 0 ? '+' : '') + result.afterPct + '%'
        ],
        forceBlind: false,
        filename: 'WAT-blind60-' + result.chartId + '-' + result.score + 'pt.png'
      });
    },

    exportWebm(ratioKey, durationSec, headline, onProgress) {
      if (this.isRecording) return Promise.reject(new Error('이미 동영상을 녹화 중이에요.'));
      if (typeof MediaRecorder === 'undefined') {
        return Promise.reject(new Error('이 브라우저는 MediaRecorder WebM 녹화를 지원하지 않아요.'));
      }

      const spec = VIDEO_SIZES[ratioKey || '16:9'] || VIDEO_SIZES['16:9'];
      const off = document.createElement('canvas');
      off.width = spec.w;
      off.height = spec.h;
      const ctx = off.getContext('2d');
      if (!off.captureStream) {
        return Promise.reject(new Error('이 브라우저는 canvas.captureStream을 지원하지 않아요.'));
      }

      const mimeCandidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
      const mimeType = mimeCandidates.find(m => MediaRecorder.isTypeSupported(m)) || '';

      const bars = global.WATStore.getActiveBars();
      const startBar = Math.max(12, Math.floor(bars.length * 0.42));
      const endBar = bars.length - 1;
      const durMs = Math.max(3000, Math.min(20000, (Number(durationSec) || 8) * 1000));

      this.isRecording = true;

      return new Promise((resolve, reject) => {
        const stream = off.captureStream(30);
        const chunks = [];
        let recorder;
        try {
          recorder = mimeType
            ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4500000 })
            : new MediaRecorder(stream);
        } catch (e) {
          this.isRecording = false;
          return reject(e);
        }

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onerror = (ev) => {
          this.isRecording = false;
          reject(new Error('녹화 오류: ' + (ev.error ? ev.error.message : '알 수 없는 오류')));
        };
        recorder.onstop = () => {
          this.isRecording = false;
          const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
          const cid = global.WATStore.workspace.chartId;
          const fname = cid + '-replay-' + spec.tag + '.webm';
          this.lastExport = { name: fname, type: blob.type, bytes: blob.size, at: Date.now() };
          triggerDownload(blob, fname);
          resolve(fname);
        };

        renderEditorialFrame(ctx, spec.w, spec.h, { headline, forceReplayBar: startBar, forceBlind: false, progress: 0 });
        recorder.start(250);

        const t0 = performance.now();
        const holdEndMs = 900;
        const totalMs = durMs + holdEndMs;

        const step = (now) => {
          const elapsed = now - t0;
          const moveFrac = Math.min(1, elapsed / durMs);
          const curBarFloat = startBar + (endBar - startBar) * moveFrac;
          renderEditorialFrame(ctx, spec.w, spec.h, { headline, forceReplayBar: curBarFloat, forceBlind: false, progress: Math.min(1, elapsed / durMs) });

          if (onProgress) {
            onProgress(Math.min(100, Math.round((elapsed / totalMs) * 100)), Math.floor(curBarFloat), endBar);
          }

          if (elapsed < totalMs) requestAnimationFrame(step);
          else {
            try { recorder.stop(); } catch (_) {}
          }
        };
        requestAnimationFrame(step);
      });
    }
  };

  global.WATExporter = Exporter;
})(window);
