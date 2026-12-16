self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', function (event) {
  let data = { title: 'Question bénévole', body: 'Une question t\'attend.' };
  if (event.data) {
    try { data = event.data.json(); } catch (e) { data.body = event.data.text(); }
  }
  event.waitUntil(self.registration.showNotification(data.title || 'Question bénévole', {
    body: data.body || '',
    icon: data.icon || 'https://app.nvg-tv.com/Logos/favicon.png',
    data: data.data || { url: '/?tab=questions' }
  }));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/?tab=questions';
  event.waitUntil(self.clients.openWindow(url));
});
