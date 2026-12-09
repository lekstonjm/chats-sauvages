// Service worker : met l'app en cache pour qu'elle marche hors ligne.
// Pense à incrémenter VERSION à chaque déploiement pour forcer la mise à jour.
const VERSION = 'claude-monster-v2';
const ASSETS = [
  './',
  'index.html',
  'target.html',
  'css/style.css',
  'js/app.js',
  'js/claude3d.js',
  'js/detector.js',
  'js/monsters.js',
  'js/scanner.js',
  'js/social.js',
  'js/store.js',
  'js/vendor/three.min.js',
  'js/vendor/jsqr.min.js',
  'js/vendor/qrcode.min.js',
  'manifest.webmanifest',
  'icons/favicon-64.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Stale-while-revalidate : réponse immédiate depuis le cache, mise à jour en arrière-plan.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const network = fetch(req)
        .then((res) => { if (res.ok) cache.put(req, res.clone()); return res; })
        .catch(() => cached);
      return cached || network;
    }),
  );
});
