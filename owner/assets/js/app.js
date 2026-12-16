/**
 * Raja Parcel - Owner Panel Main App JS
 * SPA Router, Sidebar, Auth Guard
 */

(function() {
    'use strict';

    // Auth guard
    if (!API.isLoggedIn() || API.getUser()?.role !== 'owner') {
        window.location.href = API.path('/owner/login.html');
        return;
    }

    // Set user info
    const user = API.getUser();
    document.getElementById('topbarName').textContent = user.name || 'Admin';
    if (user.photo) {
        document.getElementById('topbarAvatar').innerHTML = `<img src="${user.photo}" alt="Avatar">`;
    }

    const OwnerApp = {
        lastPendingCount: null,
        badgeTimer: null,

        updatePaymentBadge(count) {
            const badge = document.getElementById('navPaymentBadge');
            if (!badge) return;

            const safeCount = Math.max(0, parseInt(count || 0, 10));
            badge.textContent = safeCount > 99 ? '99+' : String(safeCount);
            badge.hidden = safeCount <= 0;
        },

        async refreshPaymentBadge(notifyOnIncrease = false) {
            const result = await API.get('/dashboard/owner.php');
            if (!result.success) return;

            const pendingCount = parseInt(result.data?.pending_deposits || 0, 10);
            const previousCount = this.lastPendingCount;

            this.updatePaymentBadge(pendingCount);
            this.lastPendingCount = pendingCount;

            if (
                notifyOnIncrease &&
                previousCount !== null &&
                pendingCount > previousCount
            ) {
                const newItems = pendingCount - previousCount;
                const body = `${newItems} pembayaran baru masuk dan menunggu verifikasi.`;
                RajaUI.toast(body, 'info', 4500);
                // Hindari notifikasi dobel jika real background Web Push sudah aktif
                if (!RajaUI.isWebPushSubscribed) {
                    await RajaUI.notify({
                        title: 'Pembayaran Baru Masuk',
                        body,
                        tag: 'owner-payment-pending',
                        data: { url: API.path('/owner/index.html#payments') }
                    });
                }
            }
        },

        startPaymentBadgePolling() {
            this.refreshPaymentBadge(false);
            if (this.badgeTimer) clearInterval(this.badgeTimer);

            this.badgeTimer = setInterval(() => {
                this.refreshPaymentBadge(true);
            }, 30000);
        }
    };

    window.OwnerApp = OwnerApp;

    // Sync background Web Push subscription automatically
    RajaUI.initWebPush({ prompt: false });
    const requestPermissionOnce = () => RajaUI.initWebPush({ prompt: true });
    window.addEventListener('click', requestPermissionOnce, { once: true });
    window.addEventListener('touchstart', requestPermissionOnce, { once: true });

    // ===== Sidebar Toggle =====
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    const menuToggle = document.getElementById('menuToggle');

    menuToggle.addEventListener('click', () => {
        sidebar.classList.toggle('open');
        overlay.classList.toggle('active');
    });

    overlay.addEventListener('click', () => {
        sidebar.classList.remove('open');
        overlay.classList.remove('active');
    });

    // ===== SPA Router =====
    const pages = {
        dashboard: { title: 'Dashboard', load: () => window.OwnerPages?.dashboard?.load() },
        packages: { title: 'Paket Parsel', load: () => window.OwnerPages?.packages?.load() },
        products: { title: 'Referensi Produk', load: () => window.OwnerPages?.products?.load() },
        members: { title: 'Data Anggota', load: () => window.OwnerPages?.members?.load() },
        totalPackages: { title: 'Total Paket', load: () => window.OwnerPages?.totalPackages?.load() },
        agents: { title: 'Data Agen', load: () => window.OwnerPages?.agents?.load() },
        payments: { title: 'Pembayaran Agen', load: () => window.OwnerPages?.payments?.load() },
        expenses: { title: 'Keuangan', load: () => window.OwnerPages?.expenses?.load() },
        settings: { title: 'Pengaturan', load: () => window.OwnerPages?.settings?.load() }
    };

    function navigateTo(page) {
        if (!pages[page]) page = 'dashboard';
        
        // Update nav active state
        document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
        const activeNav = document.querySelector(`.nav-item[data-page="${page}"]`);
        if (activeNav) activeNav.classList.add('active');

        // Update title
        document.getElementById('pageTitle').textContent = pages[page].title;
        document.title = pages[page].title + ' - Raja Parcel';

        // Close sidebar on mobile
        sidebar.classList.remove('open');
        overlay.classList.remove('active');

        // Load page
        pages[page].load();
    }

    // Hash-based routing
    function handleHash() {
        const hash = window.location.hash.replace('#', '') || 'dashboard';
        navigateTo(hash);
    }

    window.addEventListener('hashchange', handleHash);

    // Nav click handlers
    document.querySelectorAll('.nav-item[data-page]').forEach(el => {
        el.addEventListener('click', (e) => {
            e.preventDefault();
            window.location.hash = el.dataset.page;
        });
    });

    // Logout
    document.getElementById('btnLogout').addEventListener('click', () => {
        RajaUI.confirm('Apakah Anda yakin ingin keluar?', async () => {
            await RajaUI.unsubscribeWebPush();
            API.logout();
            window.location.href = API.path('/owner/login.html');
        });
    });

    // Initialize pages namespace
    window.OwnerPages = window.OwnerPages || {};
    OwnerApp.startPaymentBadgePolling();

    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
            OwnerApp.refreshPaymentBadge(false);
        }
    });

    // Initial load
    setTimeout(handleHash, 100);
})();
