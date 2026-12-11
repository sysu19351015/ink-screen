const CACHE_NAME = 'inkframe-pwa-v2';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/style.css',
  '/js/protocol.js',
  '/js/image-ops.js',
  '/js/dither.js',
  '/js/frame-codec.js',
  '/js/cropper.js',
  '/js/preview.js',
  '/js/uploader.js',
  '/js/gallery.js',
  '/js/settings.js',
  '/js/simulator.js',
  '/js/api.js',
  '/js/app.js',
  '/js/studio/qr-encoder.js',
  '/js/studio/quotes-data.js',
  '/js/studio/calendar-utils.js',
  '/js/studio/card-renderers.js',
  '/js/studio/doodle-board.js',
  '/js/studio/studio-controller.js',
  '/icons/icon.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).then(() => self.skipWaiting())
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
  const url = new URL(event.request.url);
  // Never cache REST API endpoints
  if (url.pathname.startsWith('/api/')) {
    return;
  }
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (event.request.method === 'GET' && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
