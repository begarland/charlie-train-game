// Keeps the game opening and playable on a patchy connection: pages, scripts and sounds are
// fetched fresh when online and served from the saved copy when not. API calls are never cached here.
const CACHE = 'word-train-v3';
const SOUNDS = [...'abcdefghijklmnopqrstuvwxyz', 'sh', 'ch', 'th'].map(s => `/sounds/${s}.mp3`);
const CORE = ['/', '/game/main.js', '/game/letters.js', '/manifest.webmanifest', '/icons/icon-192.png', ...SOUNDS];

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
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(cache => cache.put(req, copy)); }
      return res;
    }).catch(async () =>
      (await caches.match(req, { ignoreSearch: req.mode === 'navigate' })) ||
      (req.mode === 'navigate' ? await caches.match('/') : undefined) || Response.error())
  );
});
