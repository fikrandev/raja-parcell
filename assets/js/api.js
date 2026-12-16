/**
 * Raja Parcel - API Helper
 * Fetch wrapper with JWT management, loading states, error handling
 */

const API = {
    appBase: (() => {
        // Preferred: derive from loaded script URL (.../<base>/assets/js/api.js)
        try {
            const currentScript = document.currentScript || Array.from(document.scripts || [])
                .find((script) => (script.src || '').includes('/assets/js/api.js'));
            if (currentScript?.src) {
                const url = new URL(currentScript.src, window.location.origin);
                const match = url.pathname.match(/^(.*)\/assets\/js\/api\.js$/);
                if (match) {
                    const base = match[1];
                    return base === '/' ? '' : base.replace(/\/$/, '');
                }
            }
        } catch (error) {
            console.warn('API base path detect (script) failed:', error);
        }

        // Fallback: derive from current pathname
        const path = window.location.pathname || '';
        const segments = path.split('/').filter(Boolean);
        if (!segments.length) return '';

        const first = segments[0].toLowerCase();
        const firstIsKnownAppSegment = ['owner', 'agen', 'api', 'assets'].includes(first);
        if (firstIsKnownAppSegment) return '';
        return '/' + segments[0];
    })(),
    baseUrl: '',

    // Build absolute app path with auto base prefix
    path(pathname = '/') {
        const cleanPath = String(pathname || '/').startsWith('/')
            ? String(pathname || '/')
            : '/' + String(pathname || '/');
        const base = this.appBase || '';
        return (base + cleanPath).replace(/\/{2,}/g, '/');
    },

    // Get JWT token from localStorage
    getToken() {
        return localStorage.getItem('rp_token');
    },

    // Set JWT token
    setToken(token) {
        localStorage.setItem('rp_token', token);
    },

    // Set user data
    setUser(user) {
        localStorage.setItem('rp_user', JSON.stringify(user));
    },

    // Get user data
    getUser() {
        try {
            return JSON.parse(localStorage.getItem('rp_user'));
        } catch {
            return null;
        }
    },

    // Logout
    logout() {
        localStorage.removeItem('rp_token');
        localStorage.removeItem('rp_user');
    },

    // Check if logged in
    isLoggedIn() {
        return !!this.getToken();
    },

    /**
     * Make API request with loading state
     * @param {string} endpoint - API endpoint path
     * @param {object} options - Fetch options
     * @param {HTMLElement|null} loadingEl - Element to show loading on (button/container)
     * @returns {Promise<object>}
     */
    async request(endpoint, options = {}, loadingEl = null) {
        if (!this.baseUrl) {
            this.baseUrl = this.path('/api');
        }

        const url = this.baseUrl + endpoint;
        const headers = {};

        // Add auth header
        const token = this.getToken();
        if (token) {
            headers['Authorization'] = 'Bearer ' + token;
        }

        // Set content type for JSON requests
        if (options.body && !(options.body instanceof FormData)) {
            headers['Content-Type'] = 'application/json';
            if (typeof options.body === 'object') {
                options.body = JSON.stringify(options.body);
            }
        }

        options.headers = { ...headers, ...options.headers };

        // Show loading
        let originalContent = '';
        if (loadingEl) {
            if (loadingEl.tagName === 'BUTTON' || loadingEl.tagName === 'A') {
                originalContent = loadingEl.innerHTML;
                loadingEl.disabled = true;
                loadingEl.innerHTML = `<svg class="animate-spin h-5 w-5 inline-block mr-1" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg> Memproses...`;
            } else {
                RajaUI.showLoading();
            }
        }

        try {
            const response = await fetch(url, options);
            const data = await response.json();

            if (response.status === 401) {
                this.logout();
                window.location.href = window.location.pathname.includes('/owner/')
                    ? this.path('/owner/login.html')
                    : this.path('/agen/login.html');
                return data;
            }

            return data;
        } catch (error) {
            console.error('API Error:', error);
            return { success: false, message: 'Koneksi gagal. Periksa jaringan Anda.' };
        } finally {
            // Hide loading
            if (loadingEl) {
                if (loadingEl.tagName === 'BUTTON' || loadingEl.tagName === 'A') {
                    loadingEl.disabled = false;
                    loadingEl.innerHTML = originalContent;
                } else {
                    RajaUI.hideLoading();
                }
            }
        }
    },

    // Shorthand methods
    async get(endpoint, loadingEl = null) {
        return this.request(endpoint, { method: 'GET' }, loadingEl);
    },

    async post(endpoint, body = {}, loadingEl = null) {
        return this.request(endpoint, { method: 'POST', body }, loadingEl);
    },

    async upload(endpoint, formData, loadingEl = null) {
        return this.request(endpoint, { method: 'POST', body: formData }, loadingEl);
    }
};

// Format currency (Rupiah)
function formatRupiah(num) {
    if (num === null || num === undefined) return 'Rp 0';
    return 'Rp ' + parseFloat(num).toLocaleString('id-ID');
}

// Format input real-time
function formatRupiahInput(value) {
    if (!value) return '';
    const number_string = value.replace(/[^,\d]/g, '').toString();
    const split = number_string.split(',');
    const sisa = split[0].length % 3;
    let rupiah = split[0].substr(0, sisa);
    const ribuan = split[0].substr(sisa).match(/\d{3}/gi);

    if (ribuan) {
        const separator = sisa ? '.' : '';
        rupiah += separator + ribuan.join('.');
    }

    rupiah = split[1] !== undefined ? rupiah + ',' + split[1] : rupiah;
    return rupiah ? 'Rp ' + rupiah : '';
}

function parseRupiahInput(value) {
    if (value === null || value === undefined) return 0;
    const cleaned = String(value).replace(/[^\d]/g, '');
    return cleaned ? parseInt(cleaned, 10) : 0;
}

// Format date
function formatDate(dateStr) {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

// Format datetime
function formatDateTime(dateStr) {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// Current month in YYYY-MM
function getCurrentMonth() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

// Month name from YYYY-MM
function getMonthName(ym) {
    if (!ym) return '-';
    const [y, m] = ym.split('-');
    const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    return months[parseInt(m) - 1] + ' ' + y;
}
