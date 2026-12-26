const CACHE_VERSION = 'pulse-v8-fast-refresh';
const urlsToCache = [
  '/pulse-icon-192.png?v=2'
];

// Hosting rewrites missing asset URLs to index.html with status 200. Caching that
// response under an immutable JS/CSS URL makes a failed route fail on every retry.
function usableAsset(response, pathname) {
  if (!response || !response.ok || response.type !== 'basic' || response.redirected) return false;
  const mime = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (/\.m?js$/.test(pathname)) return /^(?:text|application)\/(?:javascript|ecmascript)$/.test(mime);
  if (/\.css$/.test(pathname)) return mime === 'text/css';
  return !!mime && mime !== 'text/html';
}

// Install - cache resources
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(urlsToCache))
  );
});

// Activate - clear old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName.startsWith('pulse-') && cacheName !== CACHE_VERSION) {
            return caches.delete(cacheName);
          }
        })
      );
    })
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Fetch - network first, fallback to cache
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Never intercept OAuth broker paths or auth callbacks. Caching or replaying
  // them can break sign-in and bounce the user back to /auth without a session.
  if (
    url.pathname === '/backend-release.json' ||
    url.pathname.startsWith('/~oauth') ||
    url.pathname.startsWith('/auth/v1') ||
    url.pathname.includes('/auth/callback')
  ) {
    return; // let the browser handle it directly
  }

  // Don't cache cross-origin requests (Supabase, Stripe, etc.)
  if (url.origin !== self.location.origin) return;

  // Always fetch app navigations from the network so auth redirects and new
  // releases cannot be trapped behind stale cached HTML.
  if (event.request.mode === 'navigate' || event.request.destination === 'document') {
    event.respondWith(fetch(event.request));
    return;
  }

  // Vite assets are content-hashed and therefore immutable. Cache-first makes
  // repeat launches and refreshes avoid downloading/parsing the same JS and
  // CSS through the network path again. A new deploy uses new filenames, so a
  // stale cached asset can never shadow updated code.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (usableAsset(cached, url.pathname)) return cached;
        if (cached) await cache.delete(event.request);

        const response = await fetch(event.request, cached ? { cache: 'reload' } : undefined);
        if (usableAsset(response, url.pathname)) {
          void cache.put(event.request, response.clone()).catch(() => {});
        }
        return response;
      })
    );
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        // Only cache successful, basic responses — never redirects or opaque ones.
        if (response && response.ok && response.type === 'basic') {
          const responseToCache = response.clone();
          caches.open(CACHE_VERSION).then((cache) => {
            try { cache.put(event.request, responseToCache); } catch (_) {}
          });
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});

// ----- Web Push -----
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_) { data = { title: 'PULSE', body: event.data ? event.data.text() : '' }; }

  const title = data.title || 'PULSE';
  const base = self.location.origin;
  const options = {
    body: data.body || '',
    icon: data.icon || `${base}/pulse-icon-192.png?v=2`,
    badge: data.badge || `${base}/pulse-icon-192.png?v=2`,
    tag: data.tag || 'pulse',
    data: { url: data.url || '/', ...data },
    requireInteraction: data.priority === 'high',
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        try {
          const url = new URL(client.url);
          if (url.origin === self.location.origin) {
            client.focus();
            client.navigate(targetUrl);
            return;
          }
        } catch (_) {}
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
