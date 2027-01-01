// Network first, so updates arrive straight away; the saved copy is used offline.
const CACHE = 'ladder-v9';
const FILES = [
  './', 'css/app.css', 'js/app.js', 'js/dates.js', 'js/parse.js', 'js/store.js',
  'js/merge.js', 'js/cloud.js', 'js/google.js', 'js/cheer.js', 'js/icons.js', 'js/library.js', 'js/firebase-config.js', 'js/vendor/firebase.js', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/kalam-latin-400-normal.woff2', 'fonts/kalam-latin-700-normal.woff2',
  'fonts/bricolage-grotesque-latin-wght-normal.woff2', 'fonts/instrument-sans-latin-wght-normal.woff2',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => /^(ladder|dayrung)-/.test(k) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }) // always ask whether there is a newer version
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
        }
        return res;
      })
      .catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' ? caches.match('./') : Response.error())),
  );
});
