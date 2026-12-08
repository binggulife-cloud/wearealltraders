/* ==========================================================================
   We Are All Traders — Lightweight i18n (English default + 1-click EN / KO)
   Zero dependencies, zero external requests. Persists choice in localStorage
   under 'wat-lang-v1' (default: 'en').
   ========================================================================== */
(function (global) {
  'use strict';

  const LANG_KEY = 'wat-lang-v1';
  const listeners = new Set();

  let current = 'en';
  try {
    const params = global.location && global.location.search ? new URLSearchParams(global.location.search) : null;
    const q = params && params.get('lang');
    const saved = global.localStorage && global.localStorage.getItem(LANG_KEY);
    if (q === 'ko' || q === 'en') {
      current = q;
      if (global.localStorage) global.localStorage.setItem(LANG_KEY, q);
    } else if (saved === 'ko' || saved === 'en') {
      current = saved;
    } else {
      const navLang = String((global.navigator && (global.navigator.language || (global.navigator.languages && global.navigator.languages[0]))) || '').toLowerCase();
      if (navLang.startsWith('ko')) current = 'ko';
    }
  } catch (e) { /* private mode: stay on detected default */ }

  function t(en, ko) {
    return current === 'ko' ? (ko != null ? ko : en) : en;
  }

  function applyDom(root) {
    const scope = root || document;
    const isKo = current === 'ko';

    document.documentElement.lang = isKo ? 'ko' : 'en';
    document.documentElement.dataset.lang = current;

    scope.querySelectorAll('[data-i18n-ko]').forEach((el) => {
      if (el.dataset.i18nEn == null) el.dataset.i18nEn = el.textContent;
      el.textContent = isKo ? el.dataset.i18nKo : el.dataset.i18nEn;
    });

    scope.querySelectorAll('[data-i18n-ph-ko]').forEach((el) => {
      if (el.dataset.i18nPhEn == null) el.dataset.i18nPhEn = el.getAttribute('placeholder') || '';
      el.setAttribute('placeholder', isKo ? el.dataset.i18nPhKo : el.dataset.i18nPhEn);
    });

    scope.querySelectorAll('[data-i18n-title-ko]').forEach((el) => {
      if (el.dataset.i18nTitleEn == null) el.dataset.i18nTitleEn = el.getAttribute('title') || '';
      el.setAttribute('title', isKo ? el.dataset.i18nTitleKo : el.dataset.i18nTitleEn);
    });

    scope.querySelectorAll('[data-i18n-aria-ko]').forEach((el) => {
      if (el.dataset.i18nAriaEn == null) el.dataset.i18nAriaEn = el.getAttribute('aria-label') || '';
      el.setAttribute('aria-label', isKo ? el.dataset.i18nAriaKo : el.dataset.i18nAriaEn);
    });

    scope.querySelectorAll('[data-say-ko]').forEach((el) => {
      if (el.dataset.sayEn == null) el.dataset.sayEn = el.dataset.say || '';
      el.dataset.say = isKo ? el.dataset.sayKo : el.dataset.sayEn;
    });

    const langBtn = document.getElementById('btnLangToggle');
    if (langBtn) {
      langBtn.textContent = isKo ? 'KO' : 'EN';
      langBtn.setAttribute('aria-pressed', String(isKo));
      langBtn.setAttribute('title', isKo ? '언어 전환 (KO / EN)  L' : 'Switch language (EN / KO)  L');
    }
  }

  function setLang(next, silent) {
    const lang = next === 'ko' ? 'ko' : 'en';
    current = lang;
    try {
      if (global.localStorage) global.localStorage.setItem(LANG_KEY, lang);
    } catch (e) { /* ignore storage errors */ }
    applyDom();
    if (!silent) {
      listeners.forEach((fn) => {
        try { fn(lang); } catch (e) { console.error('[i18n listener]', e); }
      });
    }
    return lang;
  }

  function toggle() {
    return setLang(current === 'ko' ? 'en' : 'ko');
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  global.WATI18n = {
    get lang() { return current; },
    isKo: () => current === 'ko',
    t,
    setLang,
    toggle,
    applyDom,
    subscribe
  };
})(window);
