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

    function registerServiceWorker() {
        if (!('serviceWorker' in navigator)) return;
        window.addEventListener('load', function () {
            navigator.serviceWorker.register(appPath('/sw.js'), { scope: appPath('/') })
                .catch(function (error) {
                    console.warn('SW register failed:', error);
                });
        });
    }

    const APP_BASE = detectAppBase();
    registerServiceWorker();
    syncFaviconFromSettings();
})();
