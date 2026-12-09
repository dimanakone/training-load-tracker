const CACHE_NAME = 'treker-nagruzki-v0.38.7';
const STATIC_ASSETS = [
  './',
  './index.html',
  './css/styles.css',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon-180.png',
  './vendor/tailwind-3.4.17.js',
  './vendor/chart-4.4.1.min.js',
  './vendor/lucide-0.460.0.min.js',
  './vendor/supabase-js-2.120.0.min.js',
  './js/error-report.js',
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
  './js/views-load-charts.js',
  './js/rpe-modal.js',
  './js/events-workouts.js',
  './js/events-health.js',
  './js/events-cabinet.js',
  './js/app.js',
  './js/state.js',
  './js/ui-helpers.js',
  './js/cloud-core.js',
  './js/cloud-push.js',
  './js/cloud-pull.js',
  './js/cloud-auth.js',
  './js/cloud-coach.js',
  './js/cloud-intervals.js',
  './js/parsers-fit.js',
  './js/parsers-tcx.js',
  './js/parsers-gpx.js',
  './js/parsers-csv.js',
  './js/events-workouts-rpe.js',
  './js/events-workouts-import.js',
  './js/events-workouts-journal.js'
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

// Уведомления: клик по напоминанию открывает приложение.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = new URL('./index.html', self.location.href).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
      for (const client of clientsArr) {
        if (client.url.startsWith(self.location.origin)) {
          if ('focus' in client) return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
      return undefined;
    })
  );
});

// Готовность к серверному Web Push (понадобятся VAPID-ключи на Vercel).
self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = {};
  try { payload = event.data.json(); } catch (e) { payload = { body: event.data.text() }; }
  const title = payload.title || 'Трекер нагрузки';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || '',
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      tag: payload.tag || 'trimp-push',
      data: { url: payload.url || './index.html' }
    })
  );
});
