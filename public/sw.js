const CACHE_NAME = 'patesystem-v24-flujo';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/css/variables.css',
  '/css/base.css',
  '/css/components.css',
  '/css/pages.css',
  '/js/app.js',
  '/js/api.js',
  '/js/router.js',
  '/js/utils/icons.js',
  '/js/utils/dom.js',
  '/js/utils/format.js',
  '/js/utils/motion.js',
  '/js/utils/quotes.js',
  '/js/components/viz.js',
  '/js/components/menu.js',
  '/js/components/navbar.js',
  '/js/components/palette.js',
  '/js/components/modal.js',
  '/js/components/monthSelector.js',
  '/js/components/transactionForm.js',
  '/js/pages/login.js',
  '/js/pages/home.js',
  '/js/pages/summary.js',
  '/js/pages/trends.js',
  '/js/pages/categories.js',
  '/js/pages/goals.js',
  '/js/pages/profile.js',
  '/js/pages/settings.js',
  '/fonts/bricolage-grotesque-latin-500.woff2',
  '/fonts/bricolage-grotesque-latin-600.woff2',
  '/fonts/bricolage-grotesque-latin-700.woff2',
  '/fonts/hanken-grotesk-latin-400.woff2',
  '/fonts/hanken-grotesk-latin-500.woff2',
  '/fonts/hanken-grotesk-latin-600.woff2',
  '/fonts/hanken-grotesk-latin-700.woff2',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/version.json'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  if (event.request.url.includes('/api/')) {
    event.respondWith(
      fetch(event.request).catch(() => {
        return new Response(JSON.stringify({ error: 'Sin conexión' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' }
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then(cached => {
      return cached || fetch(event.request).then(response => {
        if (response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return response;
      });
    }).catch(() => {
      if (event.request.destination === 'document') {
        return caches.match('/index.html');
      }
    })
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
