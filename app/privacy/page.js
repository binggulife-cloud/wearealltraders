/* We Are All Traders — Zero-dependency EN/KO toggle (Strict CSP compliant) */
(function () {
  'use strict';

  var STORAGE_KEY = 'wat-doc-lang';
  var buttons = document.querySelectorAll('[data-set-lang]');
  var blocks = document.querySelectorAll('[data-lang]');

  function applyLang(lang) {
    var active = lang === 'ko' ? 'ko' : 'en';
    document.documentElement.lang = active;
    blocks.forEach(function (el) {
      el.hidden = el.getAttribute('data-lang') !== active;
    });
    buttons.forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-set-lang') === active ? 'true' : 'false');
    });
    try {
      localStorage.setItem(STORAGE_KEY, active);
    } catch (_) {}
  }

  var initial = 'en';
  try {
    var params = new URLSearchParams(window.location.search);
    var q = params.get('lang');
    if (q === 'ko' || q === 'en') {
      initial = q;
    } else {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'ko' || saved === 'en') {
        initial = saved;
      } else {
        var navLang = String((navigator.language || (navigator.languages && navigator.languages[0])) || '').toLowerCase();
        if (navLang.indexOf('ko') === 0) initial = 'ko';
      }
    }
  } catch (_) {}

  buttons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      applyLang(btn.getAttribute('data-set-lang'));
    });
  });

  applyLang(initial);
})();
