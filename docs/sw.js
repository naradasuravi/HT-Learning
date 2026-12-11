/**
 * EngiLearn AI — Offline-First PWA Service Worker (GitHub Pages Subpath Compatible)
 * Pre-caches app shell & structured course JSON; runtime-caches diagrams & KaTeX fonts
 * so students can study, take quizzes, search, and use the AI Tutor completely offline.
 */

const CACHE_NAME = 'engilearn-ht-pwa-v2';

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
      await cache.addAll(APP_SHELL);
      // Cache static JSON data if present (GitHub Pages / docs bundle)
      for (const url of DATA_ASSETS) {
        try {
          const resp = await fetch(url);
          if (resp.ok) await cache.put(url, resp);
        } catch (_) {
          // Optional when running via local Python API mode
        }
      }
      self.skipWaiting();
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Never intercept local Python API calls
  if (url.pathname.includes('/api/')) return;

  // Cache-first for static app assets, diagrams, data JSON, and KaTeX CDN
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) {
        // Stale-while-revalidate for JSON/HTML/JS/CSS
        if (url.origin === self.location.origin && !url.pathname.includes('/assets/diagrams/')) {
          fetch(req)
            .then((fresh) => {
              if (fresh && fresh.ok) {
                caches.open(CACHE_NAME).then((c) => c.put(req, fresh.clone()));
              }
            })
            .catch(() => {});
        }
        return cached;
      }

      return fetch(req)
        .then((resp) => {
          if (resp && resp.ok && (url.origin === self.location.origin || url.hostname.includes('jsdelivr.net') || url.hostname.includes('fonts.g'))) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return resp;
        })
        .catch(() => {
          if (req.mode === 'navigate') return caches.match('./index.html');
          return new Response('Offline', { status: 503 });
        });
    })
  );
});
