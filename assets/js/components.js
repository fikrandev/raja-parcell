/**
 * Raja Parcel - Shared UI Components
 * Custom Modal, Loading, Toast, Image Compressor
 * Android Native-style animations
 */

const RajaUI = {
    serviceWorkerRegistration: null,
    isWebPushSubscribed: false,
    _webPushInitPromise: null,
    appPath(pathname = '/') {
        if (typeof API !== 'undefined' && typeof API.path === 'function') {
            return API.path(pathname);
        }
        return String(pathname || '/').startsWith('/') ? String(pathname || '/') : `/${pathname}`;
    },

    // ==========================================
    // GLOBAL LOADING OVERLAY
    // ==========================================
    showLoading(message = 'Memuat data...') {
        let overlay = document.getElementById('rp-loading-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'rp-loading-overlay';
            overlay.innerHTML = `
                <div class="rp-loading-content">
                    <div class="rp-spinner"></div>
                    <p class="rp-loading-text">${message}</p>
                </div>
            `;
            document.body.appendChild(overlay);
        } else {
            overlay.querySelector('.rp-loading-text').textContent = message;
            overlay.style.display = 'flex';
        }
        requestAnimationFrame(() => overlay.classList.add('active'));
    },

    hideLoading() {
        const overlay = document.getElementById('rp-loading-overlay');
        if (overlay) {
            overlay.classList.remove('active');
            setTimeout(() => overlay.style.display = 'none', 300);
        }
    },

    // ==========================================
    // CUSTOM MODAL - Android Native Style
    // ==========================================
    modal(options) {
        const {
            title = '',
            message = '',
            icon = 'info', // success, error, warning, info, question
            size = 'md', // sm, md, lg, xl
            confirmText = 'OK',
            cancelText = '',
            onConfirm = null,
            onCancel = null,
            html = ''
        } = options;

        // Remove existing
        const existing = document.getElementById('rp-modal');
        if (existing) existing.remove();

        const iconSVGs = {
            success: `<svg viewBox="0 0 24 24" fill="none" stroke="#22c55e" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" fill="#DCFCE7" stroke="none"/><path d="M8 12l3 3 5-5"/></svg>`,
            error: `<svg viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" fill="#FEE2E2" stroke="none"/><path d="M15 9l-6 6M9 9l6 6"/></svg>`,
            warning: `<svg viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" fill="#FEF3C7" stroke="none"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
            info: `<svg viewBox="0 0 24 24" fill="none" stroke="#3b82f6" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" fill="#DBEAFE" stroke="none"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
            question: `<svg viewBox="0 0 24 24" fill="none" stroke="#8b5cf6" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" fill="#EDE9FE" stroke="none"/><path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`
        };

        const modal = document.createElement('div');
        modal.id = 'rp-modal';
        modal.className = 'rp-modal-overlay';
        modal.innerHTML = `
            <div class="rp-modal-container rp-modal-${size}">
                <div class="rp-modal-icon">${iconSVGs[icon] || iconSVGs.info}</div>
                ${title ? `<h3 class="rp-modal-title">${title}</h3>` : ''}
                ${message ? `<p class="rp-modal-message">${message}</p>` : ''}
                ${html ? `<div class="rp-modal-html">${html}</div>` : ''}
                <div class="rp-modal-actions">
                    ${cancelText ? `<button class="rp-modal-btn rp-modal-btn-cancel" id="rp-modal-cancel">${cancelText}</button>` : ''}
                    <button class="rp-modal-btn rp-modal-btn-confirm" id="rp-modal-confirm">${confirmText}</button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        // Animate in
        requestAnimationFrame(() => {
            modal.classList.add('active');
        });

        // Bind events
        const closeModal = () => {
            modal.classList.remove('active');
            setTimeout(() => modal.remove(), 300);
        };

        modal.querySelector('#rp-modal-confirm').addEventListener('click', () => {
            closeModal();
            if (onConfirm) onConfirm();
        });

        if (cancelText) {
            modal.querySelector('#rp-modal-cancel').addEventListener('click', () => {
                closeModal();
                if (onCancel) onCancel();
            });
        }

        // Close on backdrop click
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeModal();
        });

        return { close: closeModal };
    },

    // Shorthand methods
    success(message, title = 'Berhasil') {
        return this.modal({ icon: 'success', title, message });
    },

    error(message, title = 'Gagal') {
        return this.modal({ icon: 'error', title, message });
    },

    warning(message, title = 'Perhatian') {
        return this.modal({ icon: 'warning', title, message });
    },

    info(message, title = 'Informasi') {
        return this.modal({ icon: 'info', title, message });
    },

    confirm(message, onConfirm, title = 'Konfirmasi') {
        return this.modal({
            icon: 'question',
            title,
            message,
            confirmText: 'Ya, Lanjutkan',
            cancelText: 'Batal',
            onConfirm
        });
    },

    // ==========================================
    // TOAST NOTIFICATION
    // ==========================================
    toast(message, type = 'info', duration = 3200) {
        let container = document.getElementById('rp-toast-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'rp-toast-container';
            document.body.appendChild(container);
        }

        const toast = document.createElement('div');
        toast.className = `rp-toast rp-toast-${type}`;
        
        const icons = {
            success: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"/><path d="M22 4L12 14.01l-3-3"/></svg>`,
            error: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`,
            warning: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
            info: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`
        };

        const titles = {
            success: 'Berhasil',
            error: 'Terjadi Masalah',
            warning: 'Perlu Perhatian',
            info: 'Informasi'
        };

        toast.innerHTML = `
            <div class="rp-toast-icon-wrap">
                <div class="rp-toast-icon">${icons[type] || icons.info}</div>
            </div>
            <div class="rp-toast-content">
                <div class="rp-toast-title">${titles[type] || titles.info}</div>
                <div class="rp-toast-message">${message}</div>
            </div>
            <button class="rp-toast-close" type="button" aria-label="Tutup notifikasi">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
            <span class="rp-toast-progress"></span>
        `;

        container.appendChild(toast);
        const progressEl = toast.querySelector('.rp-toast-progress');
        if (progressEl) progressEl.style.animationDuration = `${duration}ms`;

        requestAnimationFrame(() => toast.classList.add('active'));

        const removeToast = () => {
            toast.classList.remove('active');
            setTimeout(() => toast.remove(), 300);
        };

        const timer = setTimeout(removeToast, duration);
        const closeBtn = toast.querySelector('.rp-toast-close');
        if (closeBtn) {
            closeBtn.addEventListener('click', () => {
                clearTimeout(timer);
                removeToast();
            });
        }
    },

    bindRupiahInputs(root = document) {
        if (!root || !root.querySelectorAll) return;

        root.querySelectorAll('.rp-rupiah-input').forEach(input => {
            if (input.dataset.rupiahBound === '1') return;
            input.dataset.rupiahBound = '1';

            input.addEventListener('input', function() {
                this.value = formatRupiahInput(this.value);
            });

            input.addEventListener('focus', function() {
                if (!this.value) this.placeholder = 'Rp 0';
            });

            input.addEventListener('blur', function() {
                const numericValue = parseRupiahInput(this.value);
                this.value = numericValue > 0 ? formatRupiahInput(String(numericValue)) : '';
            });
        });
    },

    async ensureServiceWorker() {
        if (!('serviceWorker' in navigator)) return null;
        if (this.serviceWorkerRegistration) return this.serviceWorkerRegistration;

        try {
            const reg = await navigator.serviceWorker.register(this.appPath('/sw.js'), {
                updateViaCache: 'none'
            });
            reg.update().catch(() => {});
            this.serviceWorkerRegistration = reg;
            return reg;
        } catch (error) {
            console.warn('Service worker registration failed', error);
            return null;
        }
    },

    async requestNotificationPermission() {
        if (!('Notification' in window)) return 'unsupported';
        if (Notification.permission === 'granted') return 'granted';
        if (Notification.permission === 'denied') return 'denied';

        try {
            return await Notification.requestPermission();
        } catch (error) {
            console.warn('Notification permission failed', error);
            return 'denied';
        }
    },

    urlBase64ToUint8Array(base64String) {
        const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
        const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
        const rawData = window.atob(base64);
        const outputArray = new Uint8Array(rawData.length);
        for (let i = 0; i < rawData.length; i += 1) {
            outputArray[i] = rawData.charCodeAt(i);
        }
        return outputArray;
    },

    isSameUint8Array(a, b) {
        if (!a || !b || a.length !== b.length) return false;
        for (let i = 0; i < a.length; i += 1) {
            if (a[i] !== b[i]) return false;
        }
        return true;
    },

    async getPushStatus() {
        const supported = ('serviceWorker' in navigator) && ('PushManager' in window) && ('Notification' in window);
        if (!supported) {
            return { supported: false, permission: 'unsupported', subscribed: false };
        }
        const permission = Notification.permission;
        let subscribed = false;
        try {
            const reg = await navigator.serviceWorker.ready;
            const sub = await reg.pushManager.getSubscription();
            subscribed = !!sub && permission === 'granted';
        } catch (error) {
            subscribed = false;
        }
        this.isWebPushSubscribed = subscribed;
        return { supported: true, permission, subscribed };
    },

    async initWebPush(options = {}) {
        const prompt = !!options.prompt;
        if (typeof API === 'undefined' || !API.isLoggedIn()) {
            return { ok: false, reason: 'not_logged_in' };
        }
        if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
            return { ok: false, reason: 'unsupported' };
        }
        if (!window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
            return { ok: false, reason: 'insecure_context' };
        }

        let permission = Notification.permission;
        if (permission === 'default' && prompt) {
            permission = await this.requestNotificationPermission();
        }
        if (permission !== 'granted') {
            this.isWebPushSubscribed = false;
            return { ok: false, reason: permission };
        }

        if (this._webPushInitPromise) {
            return this._webPushInitPromise;
        }

        this._webPushInitPromise = (async () => {
            try {
                await this.ensureServiceWorker();
                const reg = await navigator.serviceWorker.ready;
                if (!reg || !reg.pushManager) {
                    return { ok: false, reason: 'no_push_manager' };
                }

                const keyRes = await API.get('/push/vapid-key.php');
                if (!keyRes?.success || !keyRes?.data?.public_key) {
                    return { ok: false, reason: 'vapid_key_failed' };
                }

                const serverKeyUint8 = this.urlBase64ToUint8Array(keyRes.data.public_key);
                let subscription = await reg.pushManager.getSubscription();

                if (subscription && subscription.options && subscription.options.applicationServerKey) {
                    const currentKey = new Uint8Array(subscription.options.applicationServerKey);
                    if (!this.isSameUint8Array(currentKey, serverKeyUint8)) {
                        await subscription.unsubscribe().catch(() => {});
                        subscription = null;
                    }
                }

                if (!subscription) {
                    subscription = await reg.pushManager.subscribe({
                        userVisibleOnly: true,
                        applicationServerKey: serverKeyUint8
                    });
                }

                const subJson = typeof subscription.toJSON === 'function' ? subscription.toJSON() : null;
                if (!subJson || !subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
                    return { ok: false, reason: 'invalid_subscription' };
                }

                const saveRes = await API.post('/push/subscribe.php', {
                    endpoint: subJson.endpoint,
                    keys: subJson.keys
                });

                this.isWebPushSubscribed = !!saveRes?.success;
                return { ok: !!saveRes?.success, reason: saveRes?.success ? 'subscribed' : (saveRes?.message || 'save_failed') };
            } catch (error) {
                console.warn('Web Push init failed:', error);
                this.isWebPushSubscribed = false;
                return { ok: false, reason: error?.message || 'error' };
            } finally {
                this._webPushInitPromise = null;
            }
        })();

        return this._webPushInitPromise;
    },

    async unsubscribeWebPush() {
        try {
            if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
            const reg = await navigator.serviceWorker.ready;
            const subscription = await reg?.pushManager?.getSubscription();
            if (!subscription) return;

            const endpoint = subscription.endpoint;
            if (typeof API !== 'undefined' && API.isLoggedIn() && endpoint) {
                await API.post('/push/unsubscribe.php', { endpoint }).catch(() => {});
            }
            await subscription.unsubscribe().catch(() => {});
            this.isWebPushSubscribed = false;
        } catch (error) {
            console.warn('Web Push unsubscribe failed:', error);
        }
    },

    async sendTestPush(btn = null) {
        const initRes = await this.initWebPush({ prompt: true });
        if (!initRes.ok) {
            if (initRes.reason === 'denied') {
                this.error('Izin notifikasi diblokir di browser/HP Anda. Aktifkan izin notifikasi di pengaturan situs terlebih dahulu.');
            } else if (initRes.reason === 'insecure_context') {
                this.error('Push notification background wajib dijalankan di HTTPS (domain dengan SSL) atau localhost.');
            } else if (initRes.reason === 'unsupported') {
                this.error('Browser ini belum mendukung Web Push Notification.');
            } else {
                this.error('Gagal mengaktifkan push notification (' + initRes.reason + ').');
            }
            return false;
        }

        const res = await API.post('/push/test.php', {}, btn);
        if (res.success) {
            this.toast(res.message || 'Tes push notification dikirim!', 'success');
            return true;
        }
        this.error(res.message || 'Gagal mengirim tes push notification');
        return false;
    },

    async notify(options = {}) {
        const {
            title = 'Raja Parcel',
            body = '',
            icon = this.appPath('/assets/icons/icon-192.png'),
            badge = this.appPath('/assets/icons/icon-192.png'),
            tag = 'raja-parcel',
            requireInteraction = false,
            data = {}
        } = options;

        if (!('Notification' in window) || Notification.permission !== 'granted') {
            return false;
        }

        const registration = await this.ensureServiceWorker();

        try {
            if (registration && registration.showNotification) {
                await registration.showNotification(title, {
                    body,
                    icon,
                    badge,
                    tag,
                    renotify: true,
                    requireInteraction,
                    data
                });
                return true;
            }

            new Notification(title, { body, icon, tag, data });
            return true;
        } catch (error) {
            console.warn('Notification failed', error);
            return false;
        }
    },

    // ==========================================
    // IMAGE COMPRESSOR (Client-side)
    // ==========================================
    compressImage(file, maxSize = 500 * 1024, maxWidth = 1200) {
        return new Promise((resolve, reject) => {
            if (!file || !file.type.match(/image\/(jpeg|jpg|png|webp)/)) {
                reject(new Error('Tipe file tidak didukung'));
                return;
            }

            const reader = new FileReader();
            reader.onload = (e) => {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    let w = img.width;
                    let h = img.height;

                    // Resize if needed
                    if (w > maxWidth) {
                        h = (h * maxWidth) / w;
                        w = maxWidth;
                    }

                    canvas.width = w;
                    canvas.height = h;

                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, w, h);

                    // Try decreasing quality until under maxSize
                    let quality = 0.9;
                    const tryCompress = () => {
                        canvas.toBlob(
                            (blob) => {
                                if (blob.size > maxSize && quality > 0.1) {
                                    quality -= 0.1;
                                    tryCompress();
                                } else {
                                    const compressedFile = new File([blob], file.name.replace(/\.\w+$/, '.jpg'), {
                                        type: 'image/jpeg',
                                        lastModified: Date.now()
                                    });
                                    resolve(compressedFile);
                                }
                            },
                            'image/jpeg',
                            quality
                        );
                    };
                    tryCompress();
                };
                img.onerror = reject;
                img.src = e.target.result;
            };
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    },

    // ==========================================
    // FORM MODAL (For CRUD operations)
    // ==========================================
    formModal(options) {
        const {
            title = '',
            fields = [], // [{name, label, type, value, required, options, placeholder}]
            onSubmit = null,
            submitText = 'Simpan',
            size = 'md' // sm, md, lg
        } = options;

        const existing = document.getElementById('rp-form-modal');
        if (existing) existing.remove();

        let fieldsHtml = '';
        fields.forEach(f => {
            let inputHtml = '';
            const req = f.required ? 'required' : '';
            const val = f.value !== undefined && f.value !== null ? f.value : '';
            const readOnly = f.readonly ? 'readonly' : '';
            const disabled = f.disabled ? 'disabled' : '';
            const className = f.className ? ` ${f.className}` : '';

            switch (f.type) {
                case 'textarea':
                    inputHtml = `<textarea name="${f.name}" class="rp-form-input${className}" placeholder="${f.placeholder || ''}" ${req} ${readOnly} ${disabled} rows="3">${val}</textarea>`;
                    break;
                case 'select':
                    let opts = (f.options || []).map(o => `<option value="${o.value}" ${o.value == val ? 'selected' : ''}>${o.label}</option>`).join('');
                    inputHtml = `<select name="${f.name}" class="rp-form-input${className}" ${req} ${disabled}><option value="">-- Pilih --</option>${opts}</select>`;
                    break;
                case 'checkboxes': {
                    const selectedValues = Array.isArray(val) ? val.map(v => String(v)) : [String(val)];
                    const options = (f.options || []).map(o => {
                        const checked = selectedValues.includes(String(o.value)) ? 'checked' : '';
                        return `
                            <label class="rp-checkbox-item">
                                <input type="checkbox" name="${f.name}" value="${o.value}" ${checked}>
                                <span>${o.label}</span>
                            </label>
                        `;
                    }).join('');
                    inputHtml = `<div class="rp-checkbox-grid">${options || '<span style="color:#9CA3AF">Tidak ada pilihan</span>'}</div>`;
                    break;
                }
                case 'file':
                    inputHtml = `<input type="file" name="${f.name}" class="rp-form-input${className}" accept="image/*" ${req} ${disabled}>`;
                    break;
                case 'number':
                    inputHtml = `<input type="text" inputmode="numeric" name="${f.name}" class="rp-form-input rp-rupiah-input${className}" value="${val ? formatRupiahInput(val.toString()) : ''}" placeholder="${f.placeholder || 'Rp 0'}" ${req} ${readOnly} ${disabled}>`;
                    break;
                case 'integer':
                    inputHtml = `<input type="number" inputmode="numeric" name="${f.name}" class="rp-form-input${className}" value="${val}" placeholder="${f.placeholder || ''}" min="${f.min ?? 0}" step="${f.step ?? 1}" ${req} ${readOnly} ${disabled}>`;
                    break;
                case 'date':
                    inputHtml = `<input type="date" name="${f.name}" class="rp-form-input${className}" value="${val}" ${req} ${readOnly} ${disabled}>`;
                    break;
                case 'month':
                    inputHtml = `<input type="month" name="${f.name}" class="rp-form-input${className}" value="${val}" ${req} ${readOnly} ${disabled}>`;
                    break;
                case 'password':
                    inputHtml = `<input type="password" name="${f.name}" class="rp-form-input${className}" value="${val}" placeholder="${f.placeholder || ''}" ${req} ${readOnly} ${disabled}>`;
                    break;
                default:
                    inputHtml = `<input type="text" name="${f.name}" class="rp-form-input${className}" value="${val}" placeholder="${f.placeholder || ''}" ${req} ${readOnly} ${disabled}>`;
            }

            fieldsHtml += `
                <div class="rp-form-group">
                    <label class="rp-form-label">${f.label}${f.required ? ' <span class="text-red-400">*</span>' : ''}</label>
                    ${inputHtml}
                </div>
            `;
        });

        const modal = document.createElement('div');
        modal.id = 'rp-form-modal';
        modal.className = 'rp-modal-overlay';
        modal.innerHTML = `
            <div class="rp-modal-container rp-form-modal-${size}">
                <div class="rp-form-header">
                    <h3 class="rp-modal-title" style="margin:0">${title}</h3>
                    <button class="rp-form-close" id="rp-form-close">&times;</button>
                </div>
                <form id="rp-modal-form" class="rp-form-body">
                    ${fieldsHtml}
                    <div class="rp-modal-actions" style="margin-top:1rem">
                        <button type="button" class="rp-modal-btn rp-modal-btn-cancel" id="rp-form-cancel">Batal</button>
                        <button type="submit" class="rp-modal-btn rp-modal-btn-confirm" id="rp-form-submit">${submitText}</button>
                    </div>
                </form>
            </div>
        `;

        document.body.appendChild(modal);

        this.bindRupiahInputs(modal);

        requestAnimationFrame(() => modal.classList.add('active'));

        const closeModal = () => {
            modal.classList.remove('active');
            setTimeout(() => modal.remove(), 300);
        };

        modal.querySelector('#rp-form-close').addEventListener('click', closeModal);
        modal.querySelector('#rp-form-cancel').addEventListener('click', closeModal);
        modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

        modal.querySelector('#rp-modal-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const formData = new FormData(e.target);
            const data = {};
            formData.forEach((val, key) => {
                const inputEl = e.target.elements[key];
                if (inputEl && inputEl.classList && inputEl.classList.contains('rp-rupiah-input')) {
                    const normalizedValue = parseRupiahInput(val).toString();
                    if (Object.prototype.hasOwnProperty.call(data, key)) {
                        if (!Array.isArray(data[key])) data[key] = [data[key]];
                        data[key].push(normalizedValue);
                    } else {
                        data[key] = normalizedValue;
                    }
                    formData.set(key, normalizedValue);
                } else {
                    if (Object.prototype.hasOwnProperty.call(data, key)) {
                        if (!Array.isArray(data[key])) data[key] = [data[key]];
                        data[key].push(val);
                    } else {
                        data[key] = val;
                    }
                }
            });
            
            let shouldClose = true;
            if (onSubmit) {
                const submitBtn = modal.querySelector('#rp-form-submit');
                shouldClose = await onSubmit(data, submitBtn, formData);
            }

            if (shouldClose !== false) {
                closeModal();
            }
        });

        return { close: closeModal, element: modal };
    },

    // ==========================================
    // IMAGE PREVIEW ON FILE INPUT
    // ==========================================
    setupImagePreview(inputSelector, previewSelector) {
        const input = document.querySelector(inputSelector);
        const preview = document.querySelector(previewSelector);
        if (!input || !preview) return;

        input.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (ev) => {
                    preview.src = ev.target.result;
                    preview.style.display = 'block';
                };
                reader.readAsDataURL(file);
            }
        });
    },

    // ==========================================
    // EMPTY STATE
    // ==========================================
    emptyState(message = 'Tidak ada data', icon = '') {
        return `
            <div class="rp-empty-state">
                <svg class="rp-empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                    <path d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/>
                </svg>
                <p>${message}</p>
            </div>
        `;
    },

    // ==========================================
    // STATUS BADGE
    // ==========================================
    statusBadge(status) {
        const map = {
            active: { text: 'Aktif', class: 'rp-badge-success' },
            inactive: { text: 'Nonaktif', class: 'rp-badge-danger' },
            pending: { text: 'Pending', class: 'rp-badge-warning' },
            verified: { text: 'Terverifikasi', class: 'rp-badge-success' },
            rejected: { text: 'Ditolak', class: 'rp-badge-danger' }
        };
        const info = map[status] || { text: status, class: 'rp-badge-info' };
        return `<span class="rp-badge ${info.class}">${info.text}</span>`;
    }
};

document.addEventListener('DOMContentLoaded', () => {
    RajaUI.ensureServiceWorker();
    RajaUI.bindRupiahInputs(document);

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return;
        RajaUI.ensureServiceWorker().then((reg) => reg?.update?.().catch(() => {}));
    });
});
