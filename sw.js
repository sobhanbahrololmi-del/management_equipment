/* Equipment PWA v31 — deterministic update + offline fallback. */
const CACHE_NAME = 'equipment-v31';
const CORE = ['./index.html', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
const QR_LIB = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js';
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    for (const path of CORE) {
      try {
        const response = await fetch(new Request(path, {cache:'reload'}));
        if (response && response.ok) await cache.put(new URL(path, self.registration.scope).href, response.clone());
      } catch (_) {}
    }
    try {
      const response = await fetch(QR_LIB, {mode:'no-cors', cache:'reload'});
      if (response && (response.ok || response.type === 'opaque')) await cache.put(QR_LIB, response.clone());
    } catch (_) {}
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => /^(equipment-|basair-)/.test(k) && k !== CACHE_NAME).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const local = url.origin === self.location.origin;
  const qr = req.url.startsWith(QR_LIB);
  if (!local && !qr) return;
  if (local && /\/(rest|auth|storage|functions)\/v1\//i.test(url.pathname)) return;
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req, {cache:'no-store'});
        if (fresh && fresh.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(new URL('./index.html', self.registration.scope).href, fresh.clone());
        }
        return fresh;
      } catch (_) {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match(new URL('./index.html', self.registration.scope).href)) || Response.error();
      }
    })());
    return;
  }
  event.respondWith((async () => {
    try {
      const fresh = await fetch(req, {cache:'no-store'});
      if (fresh && (fresh.ok || fresh.type === 'opaque')) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(req, fresh.clone());
      }
      return fresh;
    } catch (_) {
      const cached = await caches.match(req, {ignoreSearch:true});
      return cached || Response.error();
    }
  })());
});
