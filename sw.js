/**
 * Raja Parcel - Service Worker
 * Hybrid cache strategy:
 * - Network-first for API, HTML, and critical JS/CSS
 * - Cache-first for other static assets
 */

const CACHE_NAME = 'raja-parcel-v15';
const scopeUrl = new URL(self.registration.scope);
const BASE_PATH = scopeUrl.pathname === '/' ? '' : scopeUrl.pathname.replace(/\/$/, '');
const appPath = (path = '/') => `${BASE_PATH}${String(path || '/').startsWith('/') ? path : `/${path}`}`;

const STATIC_ASSETS = [
    appPath('/'),
    appPath('/manifest.php'),
    appPath('/manifest.php?role=agen'),
    appPath('/manifest.php?role=owner'),
    appPath('/assets/icons/icon-192.png'),
    appPath('/assets/icons/icon-512.png'),
    appPath('/agen/login.html'),
    appPath('/agen/register.html'),
    appPath('/agen/index.html'),
    appPath('/owner/login.html'),
    appPath('/owner/index.html'),
    appPath('/assets/css/components.css'),
    appPath('/assets/js/api.js'),
    appPath('/assets/js/components.js'),
    appPath('/assets/js/pwa.js'),
    appPath('/agen/assets/js/app.js'),
    appPath('/owner/assets/css/app.css'),
    appPath('/owner/assets/js/app.js')
];

function putInCache(request, response) {
    if (!response || response.status !== 200 || request.method !== 'GET') return;
    const responseClone = response.clone();
    caches.open(CACHE_NAME).then((cache) => {
        cache.put(request, responseClone);
    });
}

function networkFirst(request, options = {}) {
    const fallbackToHome = !!options.fallbackToHome;
    const jsonOffline = !!options.jsonOffline;
    const bypassHttpCache = !!options.bypassHttpCache;
    const requestForFetch = bypassHttpCache
        ? new Request(request, { cache: 'no-store' })
        : request;

    return fetch(requestForFetch).then((response) => {
        putInCache(request, response);
        return response;
    }).catch(() => {
        return caches.match(request).then((cached) => {
            if (cached) return cached;

            if (jsonOffline) {
                return new Response(JSON.stringify({ success: false, message: 'Anda sedang offline' }), {
                    headers: { 'Content-Type': 'application/json' }
                });
            }

            if (fallbackToHome) {
                return caches.match(appPath('/'));
            }

            return new Response('Offline', { status: 503, statusText: 'Offline' });
        });
    });
}

// Install
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(STATIC_ASSETS);
        })
    );
    self.skipWaiting();
});

// Activate
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
            );
        })
    );
    self.clients.claim();
});

self.addEventListener('message', (event) => {
    if (event.data === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});

// Fetch
self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);
    const pathname = url.pathname;
    const destination = event.request.destination;
    const isDocument = event.request.mode === 'navigate' || destination === 'document' || pathname.endsWith('.html');
    const isCriticalAsset = (
        pathname === appPath('/agen/assets/js/app.js') ||
        pathname === appPath('/owner/assets/js/app.js') ||
        pathname.startsWith(appPath('/owner/assets/js/pages/')) ||
        pathname === appPath('/assets/js/api.js') ||
        pathname === appPath('/assets/js/components.js') ||
        pathname === appPath('/assets/js/pwa.js') ||
        pathname.endsWith('.css')
    );

    // Always hit network directly without caching for auto-sync
    if (pathname === appPath('/api/system/auto-sync.php')) {
        event.respondWith(
            fetch(new Request(event.request, { cache: 'no-store' })).catch(() =>
                new Response(JSON.stringify({ success: false, message: 'Anda sedang offline' }), {
                    headers: { 'Content-Type': 'application/json' }
                })
            )
        );
        return;
    }

    // Network-first for API calls
    if (pathname.startsWith(appPath('/api/'))) {
        event.respondWith(networkFirst(event.request, { jsonOffline: true }));
        return;
    }

    // Network-first for HTML & critical assets so updates are visible quickly
    if (isDocument || isCriticalAsset) {
        event.respondWith(networkFirst(event.request, {
            fallbackToHome: isDocument,
            bypassHttpCache: true
        }));
        return;
    }

    // Cache-first for static assets
    event.respondWith(
        caches.match(event.request).then((cached) => {
            return cached || fetch(event.request).then((response) => {
                putInCache(event.request, response);
                return response;
            });
        }).catch(() => {
            if (isDocument) {
                return caches.match(appPath('/'));
            }
        })
    );
});

self.addEventListener('push', (event) => {
    let payload = {};
    if (event.data) {
        try {
            payload = event.data.json();
        } catch (err) {
            payload = { body: event.data.text() };
        }
    }

    const title = payload.title || 'Raja Parcel';
    const options = {
        body: payload.body || 'Ada pembaruan baru di Raja Parcel.',
        icon: payload.icon || appPath('/assets/icons/icon-192.png'),
        badge: payload.badge || appPath('/assets/icons/icon-192.png'),
        tag: payload.tag || 'raja-parcel-push',
        renotify: true,
        requireInteraction: !!payload.requireInteraction,
        vibrate: [200, 100, 200],
        data: {
            url: payload.url || appPath('/')
        }
    };

    event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    const rawUrl = event.notification?.data?.url || appPath('/');
    const targetUrl = new URL(rawUrl, self.location.origin).href;

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clientList) => {
            for (const client of clientList) {
                try {
                    const clientPath = new URL(client.url).pathname;
                    if (clientPath.startsWith(appPath('/')) && 'focus' in client) {
                        if ('navigate' in client) {
                            await client.navigate(targetUrl).catch(() => {});
                        }
                        return client.focus();
                    }
                } catch (err) {
                    // Continue checking other clients
                }
            }

            if (clients.openWindow) {
                return clients.openWindow(targetUrl);
            }
        })
    );
});
