const CACHE_NAME = 'treker-nagruzki-v0.36.0';
const STATIC_ASSETS = [
  './',
  './index.html',
  './css/styles.css',
  './manifest.json',
  './vendor/tailwind-3.4.17.js',
  './vendor/chart-4.4.1.min.js',
  './vendor/lucide-0.460.0.min.js',
  './vendor/supabase-js-2.120.0.min.js',
  './js/store.js',
  './js/cloud.js',
  './js/utils.js',
  './js/metrics.js',
  './js/parsers.js',
  './js/readiness.js',
  './js/health-hrv.js',
  './js/health-wellness.js',
  './js/views-core.js',
  './js/views-cabinet.js',
  './js/views-workouts.js',
  './js/views-load.js',
  './js/rpe-modal.js',
  './js/events-workouts.js',
  './js/events-health.js',
  './js/events-cabinet.js',
  './js/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(STATIC_ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith(
    fetch(request)
      .then(resp => {
        if (resp && resp.status === 200 && resp.type === 'basic') {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then(c => c.put(request, clone)).catch(() => {});
        }
        return resp;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === 'navigate') {
          const fallback = await caches.match('./index.html');
          if (fallback) return fallback;
        }
        return Response.error();
      })
  );
});
