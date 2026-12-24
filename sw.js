// Offline cache for the app's own files. Calls to Google are never cached.
const VERSION = 'speakup-1.3.0';
const FILES = [
  './', './index.html', './styles.css', './manifest.webmanifest',
  './app.js', './audio.js', './curriculum.js', './live-session.js', './pcm.js', './prompt.js', './store.js',
  './keyvault.js', './photoface.js', './mic-worklet.js', './apple-touch-icon.png', './icon-192.png', './icon-512.png',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Network first, so updates arrive; fall back to the cache when offline.
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
  );
});
