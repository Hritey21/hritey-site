/* HRITEY crash safety net (loaded first, before app.js).
   (a) If the app throws while starting, or never finishes starting, show a
       calm fallback screen with today's verse from the saved content backup
       and a Reload button.
   (b) "Fix the app": unregister the service worker, delete every cache, and
       reload fresh. The pomegranate seeds (localStorage) are kept.
   A boot that never reached "ready" is remembered; after two in a row (a
   crash or freeze on launch), the next launch opens the fallback screen. */
(function () {
  'use strict';
  var BOOT = 'hritey.boot', FAILS = 'hritey.bootfails', ready = false, shown = false;
  // Fallback verse when no backup exists yet (kept in sync with WELCOME_VERSE in app.js).
  var DEFAULT_VERSE = { ref: 'Matthew 11:28', text: 'Come unto me, all ye that labour and are heavy laden, and I will give you rest.' };
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var fails = +(get(FAILS) || 0) || 0;
  if (get(BOOT) === 'pending') fails++; else fails = 0;
  set(BOOT, 'pending'); set(FAILS, String(fails));

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function todayKey() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function backupVerse() {
    try {
      var b = JSON.parse(get('hritey.days.backup') || 'null');
      var days = (b && b.days) || {}, t = todayKey();
      var keys = Object.keys(days).filter(function (k) { return k <= t && days[k].verses && days[k].verses.length; }).sort();
      if (keys.length) { var v = days[keys[keys.length - 1]].verses[0]; return { ref: v.ref, text: v.text }; }
    } catch (e) {}
    return DEFAULT_VERSE;
  }
  function freshStart() {
    var jobs = [];
    try {
      if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistrations) {
        jobs.push(navigator.serviceWorker.getRegistrations().then(function (regs) {
          return Promise.all(regs.map(function (r) { return r.unregister(); }));
        }));
      }
      if (window.caches && caches.keys) {
        jobs.push(caches.keys().then(function (keys) {
          // Keep the user's own backup (seeds); everything else is downloaded again.
          return Promise.all(keys.filter(function (k) { return k !== 'hritey-user-backup'; })
            .map(function (k) { return caches.delete(k); }));
        }));
      }
    } catch (e) {}
    set(BOOT, 'ok'); set(FAILS, '0');
    var go = function () { location.replace(location.pathname + '?fresh=' + Date.now()); };
    Promise.all(jobs).then(go, go);
    setTimeout(go, 4000);
  }
  function show(reason) {
    if (shown) return; shown = true;
    var paint = function () {
      var box = document.getElementById('safe-screen');
      if (!box) return;
      var v = backupVerse();
      var q = document.getElementById('safe-verse'), r = document.getElementById('safe-ref');
      if (q) q.textContent = v.text; if (r) r.textContent = v.ref;
      box.hidden = false;
      box.setAttribute('data-reason', reason || '');
      document.documentElement.classList.add('safe-mode');
      var rl = document.getElementById('safe-reload'); if (rl) rl.focus();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paint); else paint();
  }
  function bind() {
    var rl = document.getElementById('safe-reload'), fx = document.getElementById('safe-fix'), fo = document.getElementById('fix-open');
    if (rl) rl.addEventListener('click', function () { location.reload(); });
    if (fx) fx.addEventListener('click', function () { fx.disabled = true; fx.textContent = 'Fixing…'; freshStart(); });
    if (fo) fo.addEventListener('click', function () {
      if (window.confirm('Fix the app? This clears the saved copy of HRITEY and downloads it fresh. Your seeds stay.')) freshStart();
    });
    if (fails >= 2) show('repeat');
    // Never finished starting (script error before ready, very slow device): fallback.
    setTimeout(function () { if (!ready) show('timeout'); }, 10000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind); else bind();

  window.addEventListener('error', function (e) {
    if (e && e.target && e.target !== window) return;   // image/script 404s are not crashes
    if (!ready) show('error');
  });
  window.addEventListener('unhandledrejection', function () { if (!ready) show('promise'); });

  window.HriteyGuard = {
    ready: function () { ready = true; set(BOOT, 'ok'); set(FAILS, '0'); },
    show: show,
    freshStart: freshStart,
    isShown: function () { return shown; }
  };
})();
