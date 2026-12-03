/* HRITEY app service worker — offline shell only (scope: /app/).
   Push: NOT enabled in this version. To add a daily push later, register a
   PushSubscription on the client (see js/push.js) and handle 'push' events here:
   self.addEventListener('push', function (event) { ... showNotification(...) });
   That also needs a server to send the pushes, which GitHub Pages cannot do. */
var CACHE = 'hritey-app-v14';
var SHELL = [
  './',
  './index.html',
  './css/app.css',
  './js/app.js',
  './js/push.js',
  './js/install.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './img/bread-thumb.webp',
  './img/family-thumb.webp',
  '../assets/css/manuscript.css',
  '../assets/img/logo-pomegranate-512.jpg',
  '../assets/img/manuscript-band.jpg',
  '../assets/fonts/cormorant-Regular.woff2',
  '../assets/fonts/cormorant-Italic.woff2',
  '../assets/fonts/noto-serif-ethiopic-subset.woff2'
];
self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE).then(function (cache) { return cache.addAll(SHELL); })
    .then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (event) {
  var url = new URL(event.request.url);
  if (event.request.method !== 'GET') return;
  // Daily content: network first, fall back to the last copy seen.
  if (url.pathname.endsWith('/data/days.json')) {
    event.respondWith(fetch(event.request).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); });
      return res;
    }).catch(function () { return caches.match(event.request); }));
    return;
  }
  // Audio and video are never shell-cached.
  if (url.pathname.indexOf('/audio/') >= 0 || url.hostname.indexOf('youtube') >= 0) return;
  // Navigations (e.g. ?date=YYYY-MM-DD#bread for a tapped day) always go to the
  // network first, so a day link can never be rewritten to a cached page; the
  // cached shell is only an offline fallback.
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(function () {
      return caches.match('./index.html');
    }));
    return;
  }
  // Shell code (HTML/CSS/JS): network first, so a stale cached script can
  // never be mixed with a newer page (that mix blanked the lists on a
  // tester's phone). The cache is only an offline fallback.
  if (/\.(?:js|css|html)$/.test(url.pathname) || url.pathname.endsWith('/app/') || url.pathname.endsWith('/app')) {
    event.respondWith(fetch(event.request).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (cache) { cache.put(event.request, copy); });
      return res;
    }).catch(function () {
      return caches.match(event.request, { ignoreSearch: true });
    }));
    return;
  }
  event.respondWith(caches.match(event.request, { ignoreSearch: true }).then(function (hit) {
    return hit || fetch(event.request);
  }));
});
