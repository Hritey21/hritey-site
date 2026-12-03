/* HRITEY — daily push notifications for the installed app.
   Sending is done by the small Cloudflare Worker in /push-worker/ (GitHub
   Pages is static and cannot send pushes). This file only:
     1. asks permission from a real user tap,
     2. creates the browser PushSubscription with the VAPID public key,
     3. POSTs it to the Worker's /subscribe endpoint (once deployed).
   The VAPID PRIVATE key is never here — it lives only as a Cloudflare
   secret on the Worker (see push-worker/README.md). */
(function () {
  'use strict';

  function urlBase64ToUint8Array(base64String) {
    var padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    var base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    var raw = window.atob(base64);
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true;
  }
  function isIOS() {
    return /iphone|ipad|ipod/i.test(window.navigator.userAgent || '') ||
      (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  }

  var api = {
    // VAPID public key (safe to publish). The matching private key is a
    // Cloudflare Worker secret only — never commit it anywhere.
    vapidPublicKey: 'BADQo6vQsX2ENVdyEK4wh-JM7kdiV22ctmNM2PjZZgpOD8qrk0BsWc0obq49e-psyV3CuV4VMYWZanLW2XRfruE',
    // Set this to the deployed Worker's subscribe endpoint, e.g.
    // 'https://hritey-push.<your-subdomain>.workers.dev/subscribe'
    // Until then, subscriptions are created on-device but not delivered.
    subscribeEndpoint: '',
    supported: ('serviceWorker' in navigator) && ('PushManager' in window) && ('Notification' in window),
    standalone: isStandalone(),
    isiOS: isIOS(),

    subscribe: function () {
      if (!api.supported) return Promise.resolve({ ok: false, reason: 'unsupported' });
      if (api.isiOS && !api.standalone) {
        return Promise.resolve({ ok: false, reason: 'ios-install-first' });
      }
      return window.Notification.requestPermission().then(function (permission) {
        if (permission !== 'granted') return { ok: false, reason: 'permission-' + permission };
        return navigator.serviceWorker.ready.then(function (registration) {
          return registration.pushManager.getSubscription().then(function (existing) {
            if (existing) return existing;
            return registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: urlBase64ToUint8Array(api.vapidPublicKey)
            });
          }).then(function (subscription) {
            return api._deliver(subscription).then(function (delivered) {
              return { ok: true, delivered: delivered, subscription: subscription.toJSON() };
            });
          });
        });
      }).catch(function (err) {
        return { ok: false, reason: 'error', error: String(err && err.message || err) };
      });
    },

    _deliver: function (subscription) {
      if (!api.subscribeEndpoint) return Promise.resolve(false);
      return fetch(api.subscribeEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subscription.toJSON())
      }).then(function (res) { return res.ok; }).catch(function () { return false; });
    }
  };
  window.HRITEY_PUSH = api;

  // ---- Button wiring (shown only where push can work) ---------------------
  function wire() {
    var card = document.getElementById('push-card');
    var btn = document.getElementById('push-btn');
    var status = document.getElementById('push-status');
    if (!card || !btn || !status) return;
    if (!api.supported) return; // stays hidden where push cannot work

    function say(t) { status.textContent = t; }

    if (api.isiOS && !api.standalone) {
      card.hidden = false;
      btn.textContent = 'Allow daily bread notifications';
      say('On iPhone, notifications work once HRITEY is on your Home Screen: tap Share, then “Add to Home Screen”, open HRITEY from there, and allow notifications.');
      btn.addEventListener('click', function () {
        say('Add HRITEY to your Home Screen first (Share → “Add to Home Screen”), then open it from the Home Screen and tap Allow here.');
      });
      return;
    }

    card.hidden = false;
    if (window.Notification.permission === 'denied') {
      btn.disabled = true;
      btn.textContent = 'Notifications are off';
      say('Notifications are blocked for HRITEY in your browser settings. You can turn them on there any time.');
      return;
    }
    navigator.serviceWorker.ready.then(function (registration) {
      return registration.pushManager.getSubscription();
    }).then(function (sub) {
      if (sub && window.Notification.permission === 'granted') {
        btn.disabled = true;
        btn.textContent = 'Daily notifications are on';
        say('Today’s Bread will arrive each afternoon. Glory to God.');
      }
    }).catch(function () {});

    btn.addEventListener('click', function () {
      btn.disabled = true;
      say('Asking…');
      api.subscribe().then(function (result) {
        if (result.ok && result.delivered) {
          btn.textContent = 'Daily notifications are on';
          say('Today’s Bread will arrive each afternoon. Glory to God.');
        } else if (result.ok) {
          btn.textContent = 'Daily notifications are on';
          say('Allowed on this device. Deliveries begin once the notification sender is connected (see push-worker).');
        } else if (result.reason === 'ios-install-first') {
          btn.disabled = false;
          say('Add HRITEY to your Home Screen first (Share → “Add to Home Screen”), then open it from the Home Screen and tap Allow here.');
        } else if (result.reason === 'permission-denied' || result.reason === 'permission-default') {
          btn.disabled = false;
          say('No problem — you can allow notifications here any time.');
        } else {
          btn.disabled = false;
          say('Notifications are not available here right now.');
        }
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();
