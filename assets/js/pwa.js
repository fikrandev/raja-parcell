/**
 * Raja Parcel - PWA Bootstrap
 * - Register Service Worker from any app route
 * - Sync favicon + apple-touch-icon using settings favicon
 */
(function () {
    'use strict';

    function detectAppBase() {
        try {
            const script = document.currentScript || Array.from(document.scripts || [])
                .find((el) => (el.src || '').includes('/assets/js/pwa.js'));
            if (script && script.src) {
                const url = new URL(script.src, window.location.origin);
                const match = url.pathname.match(/^(.*)\/assets\/js\/pwa\.js$/);
                if (match) {
                    const base = match[1] || '';
                    return base === '/' ? '' : base.replace(/\/$/, '');
                }
            }
        } catch (error) {
            console.warn('PWA base path detect (script) failed:', error);
        }

        const path = window.location.pathname || '';
        const segments = path.split('/').filter(Boolean);
        if (!segments.length) return '';
        const first = (segments[0] || '').toLowerCase();
        if (['owner', 'agen', 'api', 'assets'].includes(first)) return '';
        return '/' + first;
    }

    function appPath(pathname) {
        const cleanPath = String(pathname || '/').startsWith('/')
            ? String(pathname || '/')
            : '/' + String(pathname || '/');
        return (APP_BASE + cleanPath).replace(/\/{2,}/g, '/');
    }

    function inferMime(url) {
        const clean = String(url || '').split('?')[0].toLowerCase();
        if (clean.endsWith('.png')) return 'image/png';
        if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
        if (clean.endsWith('.webp')) return 'image/webp';
        if (clean.endsWith('.ico')) return 'image/x-icon';
        return '';
    }

    function ensureLink(rel, href, attrs) {
        const options = attrs || {};
        let selector = `link[rel="${rel}"]`;
        if (options.sizes) selector += `[sizes="${options.sizes}"]`;

        let link = document.head.querySelector(selector);
        if (!link) {
            link = document.createElement('link');
            link.rel = rel;
            if (options.sizes) link.setAttribute('sizes', options.sizes);
            document.head.appendChild(link);
        }

        link.href = href;
        if (options.type) link.type = options.type;
    }

    function applyFavicon(faviconUrl) {
        if (!faviconUrl) return;
        const type = inferMime(faviconUrl);

        ensureLink('icon', faviconUrl, type ? { type } : {});
        ensureLink('apple-touch-icon', faviconUrl, type ? { sizes: '180x180', type } : { sizes: '180x180' });
    }

    async function syncFaviconFromSettings() {
        try {
            const response = await fetch(appPath('/api/settings/get.php'), { credentials: 'same-origin' });
            if (!response.ok) return;
            const result = await response.json();
            if (!result || !result.success || !result.data || !result.data.favicon) return;
            applyFavicon(result.data.favicon);
        } catch (error) {
            // Non-fatal. Keep default icon tags if API is unavailable.
        }
    }

    async function clearStaleCachesAndSyncSW(serverVersion) {
        if (!serverVersion) return;
        const storageKey = 'rp_app_version';
        const reloadGuardKey = 'rp_reloaded_version';
        const prevVersion = localStorage.getItem(storageKey);

        if (prevVersion === serverVersion) {
            return;
        }

        // Delete all old Cache Storage entries while preserving Web Push registration
        if ('caches' in window) {
            try {
                const keys = await caches.keys();
                await Promise.all(keys.map((key) => caches.delete(key)));
            } catch (error) {
                console.warn('Auto cache clear failed:', error);
            }
        }

        // Force Service Worker to fetch latest sw.js and activate immediately
        if ('serviceWorker' in navigator) {
            try {
                const regs = await navigator.serviceWorker.getRegistrations();
                for (const reg of regs) {
                    await reg.update().catch(() => {});
                    if (reg.waiting) {
                        reg.waiting.postMessage('SKIP_WAITING');
                    }
                }
            } catch (error) {
                console.warn('SW auto update failed:', error);
            }
        }

        localStorage.setItem(storageKey, serverVersion);

        // Reload once cleanly if upgrading from an older cached version
        if (prevVersion && sessionStorage.getItem(reloadGuardKey) !== serverVersion) {
            sessionStorage.setItem(reloadGuardKey, serverVersion);
            window.location.reload();
        }
    }

    async function autoSyncAppRelease() {
        try {
            let serverVersion = typeof window.__RP_RELEASE_VERSION__ === 'string'
                ? window.__RP_RELEASE_VERSION__
                : '';

            if (!serverVersion) {
                const response = await fetch(appPath('/api/system/auto-sync.php'), {
                    credentials: 'same-origin',
                    cache: 'no-store'
                });
                if (response.ok) {
                    const result = await response.json();
                    serverVersion = result?.data?.version || '';
                }
            }

            if (serverVersion) {
                await clearStaleCachesAndSyncSW(serverVersion);
            }
        } catch (error) {
            // Non-fatal when offline
        }
    }

    function registerServiceWorker() {
        if (!('serviceWorker' in navigator)) return;
        window.addEventListener('load', function () {
            navigator.serviceWorker.register(appPath('/sw.js'), {
                scope: appPath('/'),
                updateViaCache: 'none'
            }).then(function (reg) {
                reg.update().catch(function () {});
            }).catch(function (error) {
                console.warn('SW register failed:', error);
            });
        });
    }

    const APP_BASE = detectAppBase();
    autoSyncAppRelease();
    registerServiceWorker();
    syncFaviconFromSettings();
})();
