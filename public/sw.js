const CACHE_NAME = 'vectour-v1';
const DATA_FILES = [
  '/data/meta.json',
  '/data/embeddings.bin',
  '/data/coords.bin',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(DATA_FILES))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Cache-first for data files (rarely change)
  if (url.pathname.startsWith('/data/')) {
    event.respondWith(
      caches.match(event.request).then((cached) => cached || fetch(event.request))
    );
    return;
  }

  // Network-first for everything else (HTML, JS, CSS — for updates)
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
