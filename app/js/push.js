/* HRITEY — daily push notifications: structure only, NOT enabled in v1.
   GitHub Pages is static, so sending a daily push needs a small external
   sender (scheduled job) that holds the VAPID private key. When that exists:
   1. Set window.HRITEY_PUSH.vapidPublicKey to the public key.
   2. Call window.HRITEY_PUSH.subscribe() from a user tap.
   3. POST the returned subscription to the sender, which pushes once a day.
   4. Handle the 'push' event in sw.js to show the notification.
   Nothing here requests permission or contacts a server today. */
window.HRITEY_PUSH = {
  vapidPublicKey: '',
  supported: ('serviceWorker' in navigator) && ('PushManager' in window) && ('Notification' in window),
  subscribe: function () {
    // TODO(push): navigator.serviceWorker.ready -> registration.pushManager.subscribe(...)
    return Promise.resolve(null);
  }
};
