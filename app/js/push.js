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
  function isInAppBrowser() {
    return /instagram|fban|fbav|fbios|twitter|tiktok|line\/|micromessenger|snapchat/i.test(
      window.navigator.userAgent || ''
    );
  }

  var api = {
    // VAPID public key (safe to publish). The matching private key is a
    // Cloudflare Worker secret only — never commit it anywhere.
    vapidPublicKey: 'BADQo6vQsX2ENVdyEK4wh-JM7kdiV22ctmNM2PjZZgpOD8qrk0BsWc0obq49e-psyV3CuV4VMYWZanLW2XRfruE',
    // The deployed Worker's subscribe endpoint (push-worker/). If this is
    // ever blank again, subscriptions are created on-device but not delivered.
    subscribeEndpoint: 'https://hritey-push.hritey.workers.dev/subscribe',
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

    // The device's IANA time zone (e.g. "Africa/Asmara"), so the daily push
    // is delivered in the person's local time zone. Sent with the
    // subscription on allow and again every time the app opens, so a move to
    // a new time zone updates itself.
    _timeZone: function () {
      try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; }
    },
    _withTimeZone: function (json) {
      var tz = api._timeZone();
      if (tz) json.tz = tz;
      var done = api._lastDone();
      if (done) json.done = done;
      return json;
    },
    // Last local date today's quiz was finished (from the pomegranate streak),
    // so the sender can swap the 7 AM verse for the gentle Matthew 11:28
    // welcome-back note after 2+ missed days. It never triggers an evening
    // reminder — 7 AM is the only send. Only a date leaves the device;
    // nothing else about the person.
    _lastDone: function () {
      try {
        var s = JSON.parse(localStorage.getItem('hritey.streak.v2') || '{}');
        var d = (s.dates || []).slice().sort();
        return d.length ? d[d.length - 1] : '';
      } catch (e) { return ''; }
    },
    // Re-post the existing subscription with the latest done date (after a quiz).
    reportProgress: function () {
      if (!api.supported || !window.Notification || window.Notification.permission !== 'granted') return Promise.resolve(false);
      return navigator.serviceWorker.ready.then(function (registration) {
        return registration.pushManager.getSubscription();
      }).then(function (sub) { return sub ? api._deliver(sub) : false; }).catch(function () { return false; });
    },

    _deliver: function (subscription) {
      if (!api.subscribeEndpoint) return Promise.resolve(false);
      return fetch(api.subscribeEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(api._withTimeZone(subscription.toJSON()))
      }).then(function (res) { return res.ok; }).catch(function () { return false; });
    },

    unsubscribe: function () {
      if (!api.supported) return Promise.resolve({ ok: false, reason: 'unsupported' });
      return navigator.serviceWorker.ready.then(function (registration) {
        return registration.pushManager.getSubscription().then(function (sub) {
          if (!sub) return { ok: true, wasSubscribed: false };
          var endpoint = sub.endpoint;
          return sub.unsubscribe().then(function (done) {
            return api._deliverDelete(endpoint).then(function () {
              return { ok: !!done, wasSubscribed: true };
            });
          });
        });
      }).catch(function (err) {
        return { ok: false, reason: 'error', error: String(err && err.message || err) };
      });
    },

    _deliverDelete: function (endpoint) {
      if (!api.subscribeEndpoint || !endpoint) return Promise.resolve(false);
      return fetch(api.subscribeEndpoint, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: endpoint })
      }).then(function (res) { return res.ok; }).catch(function () { return false; });
    }
  };
  window.HRITEY_PUSH = api;

  // ---- Button wiring (shown only where push can work) ---------------------
  function wire() {
    var card = document.getElementById('push-card');
    var btn = document.getElementById('push-btn');
    var offBtn = document.getElementById('push-off');
    var status = document.getElementById('push-status');
    if (!card || !btn || !status) return;
    if (!api.supported) return; // stays hidden where push cannot work

    function say(t) { status.textContent = t; }
    function showOn(msg) {
      btn.hidden = true;
      if (offBtn) { offBtn.hidden = false; offBtn.disabled = false; }
      if (msg) say(msg);
    }
    function showOff(msg) {
      if (offBtn) offBtn.hidden = true;
      btn.hidden = false;
      btn.disabled = false;
      btn.textContent = 'Allow daily bread notifications';
      if (msg) say(msg);
    }
    if (offBtn) offBtn.addEventListener('click', function () {
      offBtn.disabled = true;
      say('Turning off…');
      api.unsubscribe().then(function (result) {
        if (result.ok) showOff('Notifications are off.');
        else { offBtn.disabled = false; say('Could not turn them off here. Please try again.'); }
      });
    });

    var iosInstallFirst = 'Add HRITEY to your Home Screen first (••• or Share → View More → Add to Home Screen, and keep Open as Web App on), then open it from the Home Screen and tap Allow here.';
    var iosInAppFirst = 'Open this page in Safari first, add HRITEY to your Home Screen, then allow notifications.';

    if (api.isiOS && !api.standalone) {
      card.hidden = false;
      btn.textContent = 'Allow daily bread notifications';
      if (isInAppBrowser()) {
        say(iosInAppFirst);
        btn.addEventListener('click', function () { say(iosInAppFirst); });
      } else {
        say('On iPhone, notifications work once HRITEY is on your Home Screen: tap ••• or Share, then View More, then Add to Home Screen. Keep Open as Web App on, tap Add, open HRITEY from there, and allow notifications.');
        btn.addEventListener('click', function () { say(iosInstallFirst); });
      }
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
        showOn('You’ll get today’s verse each morning at 7. Glory to God.');
        // Silently re-register: devices that allowed notifications before
        // the sender existed (or before an earlier delivery attempt) get
        // their subscription posted again on open. No prompt, no fuss.
        api._deliver(sub);
      }
    }).catch(function () {});

    btn.addEventListener('click', function () {
      btn.disabled = true;
      say('Asking…');
      api.subscribe().then(function (result) {
        if (result.ok && result.delivered) {
          showOn('You’ll get today’s verse each morning at 7. Glory to God.');
        } else if (result.ok) {
          showOn('You’re all set.');
        } else if (result.reason === 'ios-install-first') {
          btn.disabled = false;
          say(isInAppBrowser() ? iosInAppFirst : iosInstallFirst);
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
