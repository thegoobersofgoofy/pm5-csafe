// Service worker: precache everything, serve cache-first, fully offline.
// build.mjs replaces the two placeholders below.
const VERSION = '__VERSION__';
const ASSETS = __ASSETS__;
const CACHE = `pm5-csafe-${VERSION}`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('pm5-csafe-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => { if (e.data?.type === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === 'navigate') {
      const shell = await cache.match('./index.html') ?? await cache.match('./');
      if (shell) return shell;
    }
    try { return await fetch(req); }
    catch { return new Response('Offline and not cached', { status: 503, statusText: 'Offline' }); }
  })());
});
