const SHELL_CACHE = 'taproot-shell-v1';
const RUNTIME_CACHE = 'taproot-runtime-v1';
const CORE_FILES = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/icon-192.png',
  '/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(CORE_FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) => key.startsWith('taproot-') && ![SHELL_CACHE, RUNTIME_CACHE].includes(key),
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok)
            await caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, response.clone()));
          return response;
        })
        .catch(
          async () =>
            (await caches.match(request)) ||
            (await caches.match('/index.html')) ||
            new Response('Taproot is offline and no saved workspace is available yet.', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            }),
        ),
    );
    return;
  }

  const cachedResponse = caches.match(request);
  const refresh = fetch(request).then((response) => {
    if (response.ok)
      return caches
        .open(RUNTIME_CACHE)
        .then((cache) => cache.put(request, response.clone()))
        .then(() => response);
    return response;
  });
  event.waitUntil(refresh.then(() => undefined).catch(() => undefined));
  event.respondWith(cachedResponse.then((cached) => cached || refresh));
});
