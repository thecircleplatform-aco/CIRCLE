/** Overwritten in dist/ by `scripts/pwa-postbuild.js` from expo.version (e.g. circle-web-v2-0-0). */
const CACHE_NAME = 'circle-web-v2.0.0';
const APP_SHELL = ['/', '/index.html', '/manifest.webmanifest', '/circle-icon.svg', '/boot-theme.js', '/loading-shell.css'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (data && data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const { request } = event;
  const url = new URL(request.url);

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy));
          return response;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (!response || response.status !== 200) return response;
        const copy = response.clone();
        void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        return response;
      });
    })
  );
});

/** Background sync placeholder — server should accept replayed mutations. */
self.addEventListener('sync', (event) => {
  if (event.tag === 'circle-background-sync') {
    event.waitUntil(Promise.resolve());
  }
});

function parsePushPayload(event) {
  try {
    if (event.data) {
      return event.data.json();
    }
  } catch (_) {
    /* ignore */
  }
  return { title: 'Circle', body: 'You have a new notification', data: {} };
}

function shouldMuteNotification(data) {
  return data && data.silent === true;
}

self.addEventListener('push', (event) => {
  const payload = parsePushPayload(event);
  if (shouldMuteNotification(payload.data)) return;

  const title = payload.title || 'Circle';
  const options = {
    body: payload.body || '',
    icon: '/circle-icon.svg',
    badge: '/circle-icon.svg',
    tag: payload.tag || 'circle-notification',
    renotify: true,
    data: payload.data || {},
    actions: Array.isArray(payload.actions) ? payload.actions : [],
    silent: Boolean(payload.data && payload.data.silent),
  };

  event.waitUntil(
    self.registration.showNotification(title, options).then(() => {
      if (payload.badgeCount != null && 'setAppBadge' in navigator) {
        try {
          void navigator.setAppBadge(Number(payload.badgeCount));
        } catch (_) {
          /* ignore */
        }
      }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const url = typeof data.url === 'string' ? data.url : '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.postMessage({ type: 'circle-push-open', payload: data });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(url);
      }
    })
  );
});
