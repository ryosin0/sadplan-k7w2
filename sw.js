/* Сначала свежая версия из сети, без интернета — сохранённая. */
const CACHE = 'sadplan', FILES = ['./', 'index.html', 'plants.js', 'data.js', 'engine.js', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const own = new URL(e.request.url).origin === location.origin;
  e.respondWith((own ? fetch(e.request, { cache: 'no-cache' }) : fetch(e.request)).then(r => {
    if (r.ok || r.type === 'opaque') { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: own }).then(r => r || Response.error())));
});
