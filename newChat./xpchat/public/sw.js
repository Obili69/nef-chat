// NEF-Chat Service Worker — Push Notifications only, NO page caching
const CACHE = 'nef-chat-v5';

self.addEventListener('install', e => {
  self.skipWaiting();
  // Delete all old caches, don't cache pages (PIN gate must work)
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k))))
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// ── Push Event ────────────────────────────────────────────────────────────────
self.addEventListener('push', e => {
  let data = {};
  try { data = e.data?.json() || {}; } catch {}
  const title   = data.title || '💬 NEF-Chat';
  const options = {
    body:    data.body  || 'Neue Nachricht',
    icon:    '/icon-192.png',
    badge:   '/badge-72.png',
    tag:     data.groupId ? `nef-group-${data.groupId}` : 'nef-chat',
    renotify: true,
    data:    { url: data.url || '/' },
    actions: [
      { action: 'open',    title: '▶ Öffnen' },
      { action: 'dismiss', title: '✕ Schliessen' }
    ]
  };
  e.waitUntil(self.registration.showNotification(title, options));
});

// ── Notification Click ────────────────────────────────────────────────────────
self.addEventListener('notificationclick', e => {
  e.notification.close();
  if (e.action === 'dismiss') return;
  const url = e.notification.data?.url || '/';
  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const client of list) {
        if (client.url.includes(self.location.origin) && 'focus' in client)
          return client.focus();
      }
      return clients.openWindow(url);
    })
  );
});

// ── Fetch: pass everything through to network, NO caching ────────────────────
self.addEventListener('fetch', e => {
  // Always go to network — never serve from cache
  // This ensures the server PIN gate is always hit
  e.respondWith(fetch(e.request));
});
