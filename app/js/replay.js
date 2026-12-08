/* ==========================================================================
   We Are All Traders — Replay Engine, Paper Trading, Today's Blind (60s),
   and 60-Second Interactive Tour
   ========================================================================== */
(function (global) {
  'use strict';

  const Replay = {
    isPlaying: false,
    _playTimer: null,
    blind60: null,        // { chartId, barIdx, remaining, choice, revealed, timerId, lastResult }
    tourState: null,      // { step, snapshotBefore }

    toggleReplay(forceOn) {
      const store = global.WATStore;
      const bars = store.getActiveBars();
      const next = forceOn != null ? Boolean(forceOn) : !store.workspace.replayActive;
      store.workspace.replayActive = next;
      if (next) {
        const pivotBar = this.findDecisionBar(store.getActiveChart(), bars);
        store.workspace.replayBar = Math.max(15, Math.min(bars.length - 5, pivotBar));
        store.workspace.revealed = false;
        global.WATChart.ensureBarVisible(store.workspace.replayBar);
      } else {
        this.stopPlay();
        store.workspace.blindMode = false;
        store.workspace.revealed = false;
      }
      store.emit('replay-toggle');
    },

    findDecisionBar(chart, bars) {
      const pivotAnn = (chart && chart.annotations || []).find(a => a.kind === 'line' && a.knownAt);
      if (pivotAnn) {
        const idx = bars.findIndex(b => b.date >= pivotAnn.knownAt);
        if (idx > 14 && idx < bars.length - 4) return Math.max(15, idx - 2);
      }
      return Math.floor(bars.length * 0.65);
    },

    stepBar(delta) {
      const store = global.WATStore;
      const bars = store.getActiveBars();
      if (!bars.length) return;
      if (!store.workspace.replayActive) this.toggleReplay(true);
      const next = Math.max(10, Math.min(bars.length - 1, Math.floor(store.workspace.replayBar) + delta));
      store.workspace.replayBar = next;
      global.WATChart.ensureBarVisible(next);
      store.emit('replay-step');
    },

    startPlay() {
      const store = global.WATStore;
      const bars = store.getActiveBars();
      if (!bars.length) return;
      if (!store.workspace.replayActive) this.toggleReplay(true);
      if (store.workspace.replayBar >= bars.length - 1) {
        store.workspace.replayBar = Math.max(12, Math.floor(bars.length * 0.45));
      }
      this.isPlaying = true;
      this.syncPlayButton();
      clearInterval(this._playTimer);
      const intervalMs = Math.max(80, Math.round(620 / (store.workspace.replaySpeed || 1)));
      this._playTimer = setInterval(() => {
        const b = store.getActiveBars();
        if (store.workspace.replayBar >= b.length - 1) {
          this.stopPlay();
          return;
        }
        store.workspace.replayBar += 1;
        global.WATChart.ensureBarVisible(store.workspace.replayBar);
        store.emit('replay-tick');
      }, intervalMs);
    },

    stopPlay() {
      this.isPlaying = false;
      clearInterval(this._playTimer);
      this._playTimer = null;
      this.syncPlayButton();
    },

    togglePlay() {
      if (this.isPlaying) this.stopPlay();
      else this.startPlay();
    },

    syncPlayButton() {
      const btn = document.getElementById('btnPlayPause');
      if (btn) btn.textContent = this.isPlaying ? '❚❚' : '▶';
      if (global.WATApp && global.WATApp.onPlayState) global.WATApp.onPlayState(this.isPlaying);
    },

    toggleBlind() {
      const store = global.WATStore;
      if (!store.workspace.replayActive) this.toggleReplay(true);
      store.workspace.blindMode = !store.workspace.blindMode;
      store.workspace.revealed = false;
      store.emit('blind-toggle');
    },

    revealAnswer() {
      const store = global.WATStore;
      const fromBar = store.workspace.replayBar;
      this.stopPlay();
      store.workspace.revealed = true;
      store.workspace.blindMode = false;
      store.workspace.replayActive = false;
      store.emit('reveal');
      global.WATChart.triggerRevealAnimation(fromBar);
      if (global.WATApp) global.WATApp.toast('미래 차트와 정답 도판을 공개했어요. 복기는 천천히 해보세요.');
    },

    // ---- Paper Trading with Warm Public-Good Copy ----
    trade(action, opts) {
      const options = opts || {};
      const store = global.WATStore;
      const bars = store.getActiveBars();
      if (!bars.length) return;
      const barIdx = store.workspace.replayActive
        ? Math.max(0, Math.min(bars.length - 1, Math.floor(store.workspace.replayBar)))
        : bars.length - 1;
      const b = bars[barIdx];
      const cid = store.workspace.chartId;
      const summary = store.getPositionSummary(cid, b.c);

      if (action === 'buy') {
        store.pushUndo('가상 매수');
        const sized = Number.isFinite(options.qty) && options.qty > 0 ? Math.floor(options.qty) : 0;
        const qty = sized || Math.max(1, Math.round(2500 / b.c));
        const fill = { id: 'tr-' + Date.now(), side: 'buy', bar: barIdx, date: b.date, price: b.c, qty };
        if (Number.isFinite(options.stop) && options.stop > 0) fill.stop = Number(options.stop.toFixed(2));
        store.getTrades(cid).push(fill);
        store.emit('trade');
        if (global.WATApp) global.WATApp.toast('항해일지에 적었어요 — 가상 매수 ' + qty + '주 @ ' + b.c.toFixed(2));
      } else if (action === 'sell50') {
        if (summary.qty <= 0) {
          if (global.WATApp) global.WATApp.toast('보유 중인 가상 포지션이 없어요.');
          return;
        }
        store.pushUndo('가상 분할 매도');
        const sellQty = Math.max(1, Math.floor(summary.qty / 2));
        const isLoss = b.c < summary.avgPrice;
        store.getTrades(cid).push({ id: 'tr-' + Date.now(), side: 'sell', bar: barIdx, date: b.date, price: b.c, qty: sellQty });
        store.emit('trade');
        if (global.WATApp) {
          global.WATApp.toast(isLoss
            ? '손절은 규칙을 지킨 거예요 — 50% 정리 (' + sellQty + '주 @ ' + b.c.toFixed(2) + ')'
            : '항해일지에 적었어요 — 50% 분할 익절 (' + sellQty + '주 @ ' + b.c.toFixed(2) + ')');
        }
      } else if (action === 'close') {
        if (summary.qty <= 0) {
          if (global.WATApp) global.WATApp.toast('정리할 가상 포지션이 없어요.');
          return;
        }
        store.pushUndo('가상 전량 청산');
        const isLoss = b.c < summary.avgPrice;
        store.getTrades(cid).push({ id: 'tr-' + Date.now(), side: 'sell', bar: barIdx, date: b.date, price: b.c, qty: summary.qty });
        store.emit('trade');
        if (global.WATApp) {
          global.WATApp.toast(isLoss
            ? '손절은 규칙을 지킨 거예요. 다음 기회를 위한 현금을 지켰어요.'
            : '항해일지에 적었어요 — 전량 청산 완료! 수익을 지켜냈어요.');
        }
      } else if (action === 'reset') {
        store.pushUndo('가상 매매 초기화');
        store.workspace.tradesByChart[cid] = [];
        store.emit('trade-reset');
        if (global.WATApp) global.WATApp.toast('이 차트의 가상 매매 기록을 비웠어요.');
      }
    },

    // ---- Today's Blind (60s) Challenge (from Grok) ----
    startBlind60(nextChart) {
      this.stopPlay();
      this.endBlind60(true);

      const store = global.WATStore;
      const demos = store.demoCharts;
      let targetId = store.workspace.chartId;
      if (nextChart && demos.length > 1) {
        const curIdx = demos.findIndex(c => c.chartId === targetId);
        targetId = demos[(curIdx + 1) % demos.length].chartId;
      } else if (!store.chartsById[targetId]) {
        targetId = 'SYN-001';
      }

      store.workspace.chartId = targetId;
      store.workspace.tf = 'weekly';
      const chart = store.getActiveChart();
      const bars = store.getActiveBars();
      const decisionBar = this.findDecisionBar(chart, bars);

      store.workspace.replayActive = true;
      store.workspace.replayBar = decisionBar;
      store.workspace.blindMode = true;
      store.workspace.revealed = false;

      this.blind60 = {
        chartId: targetId,
        barIdx: decisionBar,
        remaining: 60,
        choice: null,
        revealed: false,
        timerId: null,
        lastResult: null
      };

      global.WATChart.resetView();
      global.WATChart.ensureBarVisible(decisionBar);
      this.renderBlind60Hud();
      store.emit('blind60-start');

      this.blind60.timerId = setInterval(() => {
        if (!this.blind60 || this.blind60.revealed) return;
        this.blind60.remaining -= 1;
        this.renderBlind60Hud();
        if (this.blind60.remaining <= 0) {
          clearInterval(this.blind60.timerId);
          if (!this.blind60.choice) this.sealBlind60('wait');
          else this.revealBlind60();
        }
      }, 1000);
    },

    sealBlind60(choice) {
      if (!this.blind60 || this.blind60.revealed) return;
      this.blind60.choice = choice;
      clearInterval(this.blind60.timerId);
      this.renderBlind60Hud();
      this.revealBlind60();
    },

    revealBlind60() {
      if (!this.blind60 || this.blind60.revealed) return;
      clearInterval(this.blind60.timerId);
      const b60 = this.blind60;
      b60.revealed = true;

      const store = global.WATStore;
      const chart = store.getActiveChart();
      const bars = store.getActiveBars();
      const curBar = bars[b60.barIdx] || bars[bars.length - 1];
      const futureBar = bars[Math.min(bars.length - 1, b60.barIdx + 10)] || bars[bars.length - 1];
      const pivotAnn = (chart.annotations || []).find(a => a.kind === 'line' && a.price != null);
      const pivotPrice = pivotAnn ? pivotAnn.price : curBar.h;

      const distPct = (((curBar.c - pivotPrice) / pivotPrice) * 100);
      const afterPct = (((futureBar.c - curBar.c) / curBar.c) * 100);

      let score = 70;
      let verdict = '차분한 관찰이었어요';
      let warmCopy = '항해일지에 적었어요. 어떤 선택이든 근거를 남기면 다음 도판이 더 또렷해집니다.';
      const choiceLabels = { entry: '진입', wait: '관망', stop: '손절/회피' };
      const choiceLabel = choiceLabels[b60.choice] || '관망';

      if (b60.choice === 'entry') {
        if (afterPct >= 15 && distPct >= -8 && distPct <= 8) {
          score = Math.min(100, Math.round(86 + Math.min(14, afterPct / 3)));
          verdict = '피벗 돌파 타이밍을 정확히 포착했어요!';
          warmCopy = '항해일지에 적었어요. 베이스 수축 끝자락에서 피벗 기준 진입을 깔끔하게 판단했습니다.';
        } else if (afterPct >= 0) {
          score = 78;
          verdict = '추세 방향을 잘 읽었어요';
          warmCopy = '좋은 방향 판단이었어요. 피벗 가격(' + pivotPrice.toFixed(2) + ')과의 이격을 함께 보면 더 정교해집니다.';
        } else {
          score = 54;
          verdict = '조금 이른 진입이었어요';
          warmCopy = '괜찮아요, 여기는 연습장이에요. 손절 규칙을 미리 정해두면 언제든 다시 항해할 수 있어요.';
        }
      } else if (b60.choice === 'wait') {
        score = Math.abs(afterPct) < 10 ? 85 : (afterPct > 15 ? 68 : 82);
        verdict = afterPct > 15 ? '신중한 관망 — 돌파 확인을 기다렸군요' : '현금을 지킨 침착한 관망이었어요';
        warmCopy = '확신이 설 때까지 기다리는 것도 훌륭한 규칙이에요. 피벗 돌파 봉의 거래량을 함께 복기해 보세요.';
      } else {
        score = afterPct < 0 ? 92 : 66;
        verdict = afterPct < 0 ? '위험 구간을 피한 정확한 방어!' : '보수적인 리스크 관리였어요';
        warmCopy = '손절은 규칙을 지킨 거예요. 리스크를 먼저 생각하는 습관이 긴 항해를 버티게 해줍니다.';
      }

      b60.lastResult = {
        chartId: chart.chartId,
        title: chart.title,
        choice: b60.choice,
        choiceLabel,
        score,
        verdict,
        warmCopy,
        distPct: distPct.toFixed(1),
        afterPct: afterPct.toFixed(1),
        detail: chart.chartId + ' (' + chart.title + ') · 피벗 $' + pivotPrice.toFixed(2) + ' · 이후 10봉 ' + (afterPct >= 0 ? '+' : '') + afterPct.toFixed(1) + '%'
      };

      const fromBar = store.workspace.replayBar;
      store.workspace.revealed = true;
      store.workspace.blindMode = false;
      store.workspace.replayActive = false;
      this.renderBlind60Hud();
      store.emit('blind60-reveal');
      global.WATChart.triggerRevealAnimation(fromBar);

      // Show Result Modal
      const dlg = document.getElementById('blindResultDialog');
      const elScore = document.getElementById('blindResultScore');
      const elVerdict = document.getElementById('blindResultVerdict');
      const elDetail = document.getElementById('blindResultDetail');
      const elWarm = document.getElementById('blindResultWarmCopy');
      if (elScore) elScore.textContent = score + '점';
      if (elVerdict) elVerdict.textContent = verdict;
      if (elDetail) elDetail.textContent = b60.lastResult.detail;
      if (elWarm) elWarm.textContent = warmCopy;
      if (dlg && dlg.showModal) dlg.showModal();
    },

    endBlind60(silent) {
      if (this.blind60 && this.blind60.timerId) clearInterval(this.blind60.timerId);
      this.blind60 = null;
      this.renderBlind60Hud();
      if (!silent) {
        const store = global.WATStore;
        store.workspace.blindMode = false;
        store.workspace.replayActive = false;
        store.emit('blind60-end');
      }
    },

    renderBlind60Hud() {
      const hud = document.getElementById('blind60Hud');
      const btn = document.getElementById('btnBlind60');
      const timerEl = document.getElementById('blind60Timer');
      const revealBtn = document.getElementById('btnBlind60Reveal');
      if (!hud) return;
      const active = Boolean(this.blind60 && !this.blind60.revealed);
      hud.hidden = !active;
      if (btn) btn.setAttribute('aria-pressed', String(active));
      if (active && timerEl) {
        timerEl.textContent = this.blind60.remaining + 's';
      }
      if (revealBtn) revealBtn.hidden = !(this.blind60 && this.blind60.choice && !this.blind60.revealed);
    },

    // ---- 60s Interactive Tour (from Opus) ----
    startTour() {
      const store = global.WATStore;
      this.stopPlay();
      this.tourState = { step: 1, snapshotBefore: store.snapshot() };
      const banner = document.getElementById('tourBanner');
      if (banner) banner.hidden = false;
      this.runTourStep(1);
    },

    runTourStep(step) {
      if (!this.tourState) return;
      this.tourState.step = step;
      const badge = document.getElementById('tourStepBadge');
      const msg = document.getElementById('tourMessage');
      const nextBtn = document.getElementById('btnTourNext');

      if (step === 1) {
        if (badge) badge.textContent = '60초 둘러보기 1/3';
        if (msg) msg.textContent = 'AI 마개조 프리셋(야간 돌파 레이더 + 바이올렛 [AI] 주석)을 적용했어요!';
        if (nextBtn) nextBtn.textContent = '다음: 모션 리플레이 시연 →';
        if (global.WATCustomizer) {
          global.WATCustomizer.applyAiPreset('night-radar');
        }
      } else if (step === 2) {
        if (badge) badge.textContent = '60초 둘러보기 2/3';
        if (msg) msg.textContent = '리플레이를 재생하며 모션 주석이 봉에 맞춰 등장·강조·퇴장하는 모습을 보세요.';
        if (nextBtn) nextBtn.textContent = '다음: 원복 안내 →';
        const store = global.WATStore;
        const bars = store.getActiveBars();
        store.workspace.replayActive = true;
        store.workspace.replayBar = Math.max(15, Math.floor(bars.length * 0.52));
        store.workspace.replaySpeed = 2;
        store.emit('tour-replay');
        this.startPlay();
      } else {
        this.stopPlay();
        if (badge) badge.textContent = '60초 둘러보기 3/3';
        if (msg) msg.textContent = '마음에 안 들면 [원래대로 되돌리기]나 Ctrl/Cmd+Z 한 번이면 언제든 복원돼요!';
        if (nextBtn) nextBtn.textContent = '투어 완료 ✓';
      }
    },

    nextTourStep() {
      if (!this.tourState) return;
      if (this.tourState.step < 3) this.runTourStep(this.tourState.step + 1);
      else this.closeTour();
    },

    revertTour() {
      this.stopPlay();
      if (this.tourState && this.tourState.snapshotBefore) {
        const store = global.WATStore;
        const parsed = JSON.parse(this.tourState.snapshotBefore);
        store.scene = parsed.scene;
        store.indicators = parsed.indicators;
        store.workspace = parsed.workspace;
        store.rebuildChartRegistry();
        store.applyThemeDom();
        store.emit('tour-revert');
        if (global.WATSandbox) global.WATSandbox.recomputeAll();
        if (global.WATApp) global.WATApp.toast('투어 이전 상태로 깔끔하게 되돌렸어요.');
      }
      this.closeTour();
    },

    closeTour() {
      this.stopPlay();
      this.tourState = null;
      const banner = document.getElementById('tourBanner');
      if (banner) banner.hidden = true;
    }
  };

  global.WATReplay = Replay;
})(window);
