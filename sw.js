const CACHE_NAME = 'treker-nagruzki-v0.33-fix69';
const STATIC_ASSETS = [
  './',
  './index.html',
  './css/styles.css',
  './manifest.json',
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
  if (event.request.method !== 'GET' || new URL(event.request.url).pathname.startsWith('/api/')) return;
  event.respondWith(
    fetch(event.request)
      .then(resp => {
        if (resp && resp.status === 200 && resp.type === 'basic') {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
        }
        return resp;
      })
      .catch(() => caches.match(event.request))
  );
});
