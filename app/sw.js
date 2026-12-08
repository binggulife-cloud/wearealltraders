/* ==========================================================================
   We Are All Traders — Lightweight same-origin PWA Service Worker
   Caches ONLY same-origin static assets. Never intercepts or caches any
   external Google / AI / cross-origin requests.
   ========================================================================== */
'use strict';

const CACHE_NAME = 'wat-static-v9';
const PRECACHE = [
  './',
  './index.html',
  './historicalcharts/',
  './historicalcharts/index.html',
  './privacy/',
  './privacy/page.css',
  './privacy/page.js',
  './donate/',
  './indicator-frame.html',
  './manifest.json',
  './favicon.svg',
  './css/app.css?v=9',
  './data/catalog.js?v=9',
  './js/uploader.js?v=9',
  './js/i18n.js?v=9',
  './js/layout.js?v=9',
  './js/storage.js?v=9',
  './js/indicator-frame.js?v=9',
  './js/indicator-sandbox.js?v=9',
  './js/chart.js?v=9',
  './js/exporter.js?v=9',
  './js/replay.js?v=9',
  './js/modules.js?v=9',
  './js/customizer.js?v=9',
  './js/ai-connect.js?v=9',
  './js/chat.js?v=9',
  './js/drive-sync.js?v=9',
  './js/agent-bridge.js?v=9',
  './js/app.js?v=9',
  './js/mcp-bridge.js?v=9'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      const fresh = fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => cached);
      return cached || fresh;
    })
  );
});
