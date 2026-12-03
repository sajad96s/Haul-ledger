// Haul Ledger service worker: only receives notifications. It caches nothing and does not handle fetch,
// so the app loads and syncs exactly as it did before.

self.addEventListener('push', function (event) {
  var d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { body: 'Time to log today.' }; }
  event.waitUntil(self.registration.showNotification(d.title || 'Haul Ledger', {
    body: d.body || 'Time to log today.',
    icon: 'icon.png.PNG',
    tag: 'evening'
  }));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].url.indexOf(self.registration.scope) === 0 && list[i].focus) return list[i].focus();
    }
    return self.clients.openWindow('./');
  }));
});
