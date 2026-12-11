/**
 * EnggLearn AI — Offline-Capable PWA Service Worker (GitHub Pages Subpath Compatible)
 * - Network-First (no-store) for HTML/CSS/JS/JSON so students always receive updates immediately
 * - Automatic Cache Fallback when offline so the entire course, AI Tutor, and Quizzes work offline
 */

const CACHE_NAME = 'engglearn-ht-pwa-v5';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './styles/tokens.css',
  './styles/app.css',
  './js/app.js',
  './js/ragEngine.js',
  './js/mathRenderer.js',
  './js/analytics.js',
  './js/views/studyView.js',
  './js/views/practiceView.js',
  './js/views/quizView.js',
  './js/views/revisionView.js',
  './js/views/analyticsView.js',
  './js/views/tutorPanel.js',
  './courses/registry.json',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon.svg',
];

const DATA_ASSETS = [
  './data/heat_transfer_knowledge_base.json',
  './data/heat_transfer_rag_chunks.json',
  './data/diagrams_bundle.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const url of [...APP_SHELL, ...DATA_ASSETS]) {
        try {
          const resp = await fetch(url, { cache: 'no-store' });
          if (resp.ok) await cache.put(url, resp);
        } catch (_) {
          // Optional asset in local dev mode
        }
      }
      self.skipWaiting();
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.pathname.includes('/api/')) return;

  // Cache-first for immutable icons & CDN fonts/KaTeX
  if (
    url.hostname.includes('jsdelivr.net') ||
    url.hostname.includes('fonts.g') ||
    url.pathname.includes('/assets/icons/')
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((resp) => {
          if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return resp;
        });
      })
    );
    return;
  }

  // Network-first (bypass HTTP cache) for same-origin app files & JSON, with full offline fallback
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((resp) => {
          if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return resp;
        })
        .catch(() =>
          caches.match(req).then((cached) => {
            if (cached) return cached;
            if (req.mode === 'navigate') return caches.match('./index.html');
            return new Response('Offline', { status: 503 });
          })
        )
    );
  }
});
