/* If hritey.com was added to the Home Screen and opened from that icon,
   send the person straight to the app (reminders, seeds, quiz card). */
(function () {
  try {
    var standalone = window.navigator.standalone === true ||
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    if (standalone) window.location.replace('/app/');
  } catch (e) {}
})();
