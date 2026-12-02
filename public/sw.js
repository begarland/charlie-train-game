// Keeps the game opening and playable on a patchy connection: pages, scripts and sounds are
// fetched fresh when online and served from the saved copy when not. API calls are never cached here.
const CACHE = 'word-train-dev';   // the build step swaps "dev" for the commit, so every deploy gets a fresh cache
const SOUNDS = [...'abcdefghijklmnopqrstuvwxyz', 'sh', 'ch', 'th'].map(s => `/sounds/${s}.mp3`);
const SHARED = ['core.js', 'audio.js', 'session.js', 'trace.js', 'letters.js', 'words.js', 'version-tag.js', 'quest.js', 'bonus.js', 'again.js', 'gate.js', 'access.js', 'device.js', 'paints.js', 'base.css'].map(f => '/shared/' + f);
const CORE = ['/', '/train/', '/train/main.js', '/train/train.css', '/rockets/', '/rockets/main.js', '/rockets/rockets.css', '/ships/', '/ships/main.js', '/ships/ships.css', '/trucks/', '/trucks/main.js', '/trucks/trucks.css', '/planes/', '/planes/main.js', '/planes/world.js', '/planes/planes.css', '/cars/', '/cars/main.js', '/cars/cars.css',
  ...SHARED, '/version.js', '/manifest.webmanifest', '/icons/icon-192.png?v=3', ...SOUNDS];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // Spoken phrases never change, so keep each one on the device after its first use.
  if (url.pathname === '/api/speech') {
    event.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(cache => cache.put(req, copy)); }
      return res;
    })));
    return;
  }
  if (url.pathname.startsWith('/api/')) return;
  event.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(cache => cache.put(req, copy)); }
      return res;
    }).catch(async () =>
      (await caches.match(req, { ignoreSearch: req.mode === 'navigate' })) ||
      (req.mode === 'navigate' ? await caches.match(url.pathname.startsWith('/train') ? '/train/' : url.pathname.startsWith('/rockets') ? '/rockets/' : url.pathname.startsWith('/ships') ? '/ships/' : url.pathname.startsWith('/planes') ? '/planes/' : url.pathname.startsWith('/cars') ? '/cars/' : url.pathname.startsWith('/trucks') ? '/trucks/' : '/') : undefined) || Response.error())
  );
});
