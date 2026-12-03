/* HRITEY — effortless "Add to Home Screen" guidance.
   iOS has no programmatic install, so Safari gets a friendly illustrated
   bottom sheet; in-app / non-Safari iOS browsers get "Open in Safari" with a
   copy-link button; Android/Chrome gets the beforeinstallprompt one-tap
   Install button. Never shown in standalone (installed) mode. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  var sheet = $('install-sheet'), backdrop = $('install-backdrop');
  if (!sheet) return;

  var standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true;
  var ua = navigator.userAgent || '';
  var isIOS = /iphone|ipad|ipod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var inApp = /instagram|fban|fbav|fbios|twitter|tiktok|line\/|micromessenger|snapchat/i.test(ua);
  var isSafariIOS = isIOS && /safari/i.test(ua) &&
    !/crios|fxios|edgios|opios|mercury/i.test(ua) && !inApp;
  var isNonSafariIOS = isIOS && !isSafariIOS;

  var SEEN = 'hritey.installSeen.v1';
  var deferredPrompt = null;

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
  });
  window.addEventListener('appinstalled', function () { close(); });

  function appUrl() { return new URL('app/', window.location.href).href; }

  function variant() {
    $('install-ios').hidden = !isSafariIOS;
    $('install-nosafari').hidden = !isNonSafariIOS;
    $('install-android').hidden = isIOS;
    // iPad Safari puts Share at the top right, not the bottom: point there.
    var ipad = isIOS && (window.innerWidth >= 700 || /ipad/i.test(ua));
    sheet.classList.toggle('ipad', ipad);
    $('install-arrow').classList.toggle('ipad', ipad);
    if (isSafariIOS) {
      $('share-where').textContent = ipad
        ? "at the top right of Safari's toolbar"
        : "in Safari's toolbar at the bottom of your screen";
      $('install-arrow').textContent = ipad ? '↗' : '↓';
    }
    if (!isIOS && !deferredPrompt) {
      $('install-status').textContent = 'If no install prompt appears, use your browser menu: Install app / Add to Home screen.';
    }
  }
  function open(auto) {
    if (standalone) return;
    variant();
    sheet.hidden = false; backdrop.hidden = false;
    $('install-arrow').hidden = !isSafariIOS;
    requestAnimationFrame(function () { sheet.classList.add('open'); });
    if (auto) { try { localStorage.setItem(SEEN, '1'); } catch (e) {} }
    $('install-close').focus({ preventScroll: true });
  }
  function close() {
    sheet.classList.remove('open');
    sheet.hidden = true; backdrop.hidden = true;
    $('install-arrow').hidden = true;
    try { localStorage.setItem(SEEN, '1'); } catch (e) {}
  }
  $('install-close').addEventListener('click', close);
  $('install-later').addEventListener('click', close);
  backdrop.addEventListener('click', close);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !sheet.hidden) close(); });

  // Small permanent re-entry point in the footer (hidden once installed).
  var openBtn = $('install-open');
  if (openBtn) {
    if (standalone) { openBtn.parentElement.hidden = true; }
    openBtn.addEventListener('click', function () {
      if (!isIOS && deferredPrompt) { promptInstall(); return; }
      open(false);
    });
  }
  // The website's Get-the-app banner opens this sheet instead of navigating.
  var banner = $('get-app');
  if (banner) {
    if (standalone) { banner.closest('.get-app').hidden = true; }
    banner.addEventListener('click', function (ev) { ev.preventDefault(); open(false); });
  }

  function promptInstall() {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(function () { deferredPrompt = null; close(); });
  }
  $('install-btn').addEventListener('click', promptInstall);

  $('copy-app-link').addEventListener('click', function () {
    var url = appUrl(), status = $('copy-status');
    function done() { status.textContent = 'Link copied. Now paste it into Safari.'; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(function () { status.textContent = url; });
    } else { status.textContent = url; }
  });

  // First visit on iPhone: show once, after a few seconds, in the right flavour.
  if (isIOS && !standalone) {
    var seen = false;
    try { seen = localStorage.getItem(SEEN) === '1'; } catch (e) {}
    if (!seen) setTimeout(function () { open(true); }, 2800);
  }
})();
