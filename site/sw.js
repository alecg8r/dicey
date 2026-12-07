// Offline cache for DICEY. Open the game once online, then it works with no signal.
const CACHE = 'dicey-v1';
const FONTS = 'https://fonts.googleapis.com/css2?family=Cabin+Sketch:wght@700&family=Gaegu:wght@400;700&family=Nunito:wght@500;700&display=swap';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-512.png'];
const LIBS = [
  'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
  'https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.12.0/rapier.es.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const c = await caches.open(CACHE);
      await c.addAll(CORE);
      await Promise.all(LIBS.map((u) => c.add(u).catch(() => {})));
      // Fonts: cache the stylesheet and every font file it points to.
      try {
        const r = await fetch(FONTS);
        await c.put(FONTS, r.clone());
        const urls = [...(await r.text()).matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]);
        await Promise.all(urls.map((u) => fetch(u, { mode: 'cors' }).then((f) => c.put(u, f)).catch(() => {})));
      } catch {}
      self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

// The game page: network first so updates land, cache when offline. Everything else: cache first.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const page = req.mode === 'navigate';
  e.respondWith(
    (async () => {
      const c = await caches.open(CACHE);
      if (page) {
        try {
          const r = await fetch(req);
          c.put('./index.html', r.clone());
          return r;
        } catch {
          return (await c.match('./index.html')) || Response.error();
        }
      }
      const hit = await c.match(req, { ignoreVary: true });
      if (hit) return hit;
      try {
        const r = await fetch(req);
        if (r.ok || r.type === 'opaque') c.put(req, r.clone());
        return r;
      } catch {
        return Response.error();
      }
    })(),
  );
});
