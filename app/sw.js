/* HRITEY app service worker — offline shell (scope: /app/) + daily push.
   Subscriptions are created in js/push.js; the sender is the Cloudflare
   Worker in /push-worker/ (it holds the VAPID private key as a secret). */
var CACHE = 'hritey-app-v73';
// Caches the app owns besides the shell; never deleted on activate.
var KEEP = ['hritey-content-backup', 'hritey-user-backup'];
var SHELL = [
  './',
  './index.html',
  './css/app.css',
  './js/app.js',
  './js/push.js',
  './js/install.js',
  './js/guard.js',
  './version.json',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-badge.png',
  './icons/apple-touch-icon.png',
  './img/bread-thumb-v2.webp',
  './img/family-thumb.webp',
  '../assets/css/manuscript.css',
  '../assets/js/pom.js',
  '../assets/img/logo-pomegranate-512.jpg',
  '../assets/img/manuscript-band.jpg',
  '../assets/fonts/cormorant-Regular.woff2',
  '../assets/fonts/cormorant-Italic.woff2',
  '../assets/fonts/noto-serif-ethiopic-subset.woff2',
  '../assets/fonts/noto-serif-ethiopic-date.woff2'
];
self.addEventListener('install', function (event) {
  // cache: 'reload' skips the HTTP cache so a new version never installs stale files.
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return cache.addAll(SHELL.map(function (u) { return new Request(u, { cache: 'reload' }); }));
  })
    .then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE && KEEP.indexOf(k) < 0; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (event) {
  var url = new URL(event.request.url);
  if (event.request.method !== 'GET') return;
  // Update check: always the network, never a cached answer.
  if (url.pathname.endsWith('/app/version.json')) return;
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
  if (url.pathname.indexOf('/audio/') >= 0 || /youtube|ytimg|googlevideo|ggpht/.test(url.hostname)) return;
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

// ---- Daily push ------------------------------------------------------------
// Payload (from push-worker): {title, body, ref, url, date}. The body leads
// with the verse reference, e.g. "Psalm 34:14 — Depart from evil, and do good…".
self.addEventListener('push', function (event) {
  var data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) {
    try { data = { body: event.data ? event.data.text() : '' }; } catch (e2) { data = {}; }
  }
  var title = data.title || "Today's Bread";
  var body = data.body || data.ref || '';
  var options = {
    body: body,
    icon: data.icon || './icons/icon-192.png',
    badge: data.badge || './icons/icon-badge.png',
    tag: data.tag || ('hritey-daily-bread' + (data.date ? '-' + data.date : '')),
    data: { url: data.url || './' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var target = (event.notification.data && event.notification.data.url) || './';
  var targetUrl = new URL(target, self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clients) {
      for (var i = 0; i < clients.length; i++) {
        if (clients[i].url.indexOf(self.registration.scope) === 0 && 'focus' in clients[i]) {
          if (clients[i].url !== targetUrl && 'navigate' in clients[i]) {
            return clients[i].navigate(targetUrl).then(function (c) { return c && c.focus(); });
          }
          return clients[i].focus();
        }
      }
      return self.clients.openWindow ? self.clients.openWindow(targetUrl) : undefined;
    })
  );
});
