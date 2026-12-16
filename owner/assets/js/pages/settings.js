/**
 * Owner - Settings Page (Pengaturan)
 */

window.OwnerPages = window.OwnerPages || {};
window.OwnerPages.settings = {
    async load() {
        const content = document.getElementById('pageContent');
        content.innerHTML = `
            <div class="animate-fade-in">
                <!-- Business Settings -->
                <div class="data-card">
                    <div class="data-card-header">
                        <h3 class="data-card-title">Informasi Usaha</h3>
                    </div>
                    <form id="formBusiness">
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem">
                            <div class="rp-form-group">
                                <label class="rp-form-label">Nama Usaha</label>
                                <input type="text" name="business_name" class="rp-form-input" id="settBusinessName" placeholder="Nama usaha">
                            </div>
                            <div class="rp-form-group">
                                <label class="rp-form-label">No Telepon</label>
                                <input type="text" name="phone" class="rp-form-input" id="settPhone" placeholder="08xxx">
                            </div>
                        </div>
                        <div class="rp-form-group">
                            <label class="rp-form-label">Alamat</label>
                            <textarea name="address" class="rp-form-input" id="settAddress" rows="2" placeholder="Alamat lengkap"></textarea>
                        </div>
                        <div class="rp-form-group">
                            <label class="rp-form-label">Deskripsi</label>
                            <textarea name="description" class="rp-form-input" id="settDescription" rows="2" placeholder="Deskripsi usaha"></textarea>
                        </div>
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem">
                            <div class="rp-form-group">
                                <label class="rp-form-label">Logo</label>
                                <input type="file" name="logo" class="rp-form-input" accept="image/*" id="settLogo">
                                <img id="settLogoPreview" style="max-width:100px;border-radius:8px;margin-top:0.5rem;display:none">
                            </div>
                            <div class="rp-form-group">
                                <label class="rp-form-label">Favicon</label>
                                <input type="file" name="favicon" class="rp-form-input" accept="image/*" id="settFavicon">
                                <img id="settFaviconPreview" style="max-width:48px;border-radius:4px;margin-top:0.5rem;display:none">
                            </div>
                        </div>
                        <button type="submit" class="btn-primary" id="btnSaveBusiness">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:18px;height:18px"><path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
                            Simpan Pengaturan
                        </button>
                    </form>
                </div>

                <!-- Account Settings -->
                <div class="data-card">
                    <div class="data-card-header">
                        <h3 class="data-card-title">Ubah Username & Password</h3>
                    </div>
                    <form id="formAccount">
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem">
                            <div class="rp-form-group">
                                <label class="rp-form-label">Username</label>
                                <input type="text" name="username" class="rp-form-input" id="settUsername">
                            </div>
                            <div class="rp-form-group">
                                <label class="rp-form-label">Nama</label>
                                <input type="text" name="name" class="rp-form-input" id="settName">
                            </div>
                        </div>
                        <button type="submit" class="btn-primary btn-sm" id="btnSaveAccount" style="margin-bottom:1.5rem">Simpan Profil</button>
                    </form>

                    <form id="formPassword">
                        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:1rem">
                            <div class="rp-form-group">
                                <label class="rp-form-label">Password Lama</label>
                                <input type="password" name="old_password" class="rp-form-input" placeholder="Password lama" required>
                            </div>
                            <div class="rp-form-group">
                                <label class="rp-form-label">Password Baru</label>
                                <input type="password" name="new_password" class="rp-form-input" placeholder="Password baru" required minlength="6">
                            </div>
                            <div class="rp-form-group">
                                <label class="rp-form-label">Konfirmasi Password</label>
                                <input type="password" name="confirm_password" class="rp-form-input" placeholder="Ulangi password" required>
                            </div>
                        </div>
                        <button type="submit" class="btn-primary btn-sm btn-yellow" id="btnSavePassword">Ubah Password</button>
                    </form>
                </div>

                <!-- Push Notification (Background) -->
                <div class="data-card">
                    <div class="data-card-header" style="margin-bottom:0.75rem">
                        <div>
                            <h3 class="data-card-title">Push Notification (Background)</h3>
                            <p style="font-size:0.82rem;color:#6B7280;margin:0.2rem 0 0">
                                Notifikasi setoran agen akan tetap masuk ke HP / browser meskipun aplikasi sedang ditutup.
                            </p>
                        </div>
                        <span id="ownerPushStatusBadge" class="rp-badge rp-badge-info">Memeriksa...</span>
                    </div>
                    <div style="display:flex;gap:0.65rem;flex-wrap:wrap">
                        <button type="button" class="btn-primary btn-sm" id="btnEnableOwnerPush">Aktifkan Notifikasi</button>
                        <button type="button" class="btn-secondary btn-sm" id="btnTestOwnerPush">Tes Kirim Push</button>
                    </div>
                </div>

                <!-- Annual Reset / Hapus Semua Data -->
                <div class="data-card" style="border:1.5px solid #FECACA;background:linear-gradient(180deg,#FFFFFF,#FFF7F7)">
                    <div class="data-card-header" style="margin-bottom:0.85rem">
                        <div>
                            <h3 class="data-card-title" style="color:#B91C1C">Hapus Data Semua (Reset Tahunan)</h3>
                            <p style="font-size:0.82rem;color:#6B7280;margin:0.25rem 0 0">
                                Gunakan saat pergantian periode tahunan untuk membersihkan data lama secara menyeluruh.
                            </p>
                        </div>
                    </div>

                    <div style="padding:0.9rem 1rem;border-radius:12px;background:#FEF2F2;border:1px solid #FECACA;color:#7F1D1D;font-size:0.84rem;line-height:1.6;margin-bottom:1rem">
                        <strong>Data yang akan dihapus permanen (otomatis sinkron di sistem Owner &amp; Agen):</strong>
                        <ul style="margin:0.4rem 0 0 1.25rem;padding:0">
                            <li>Seluruh <strong>Referensi Produk</strong> &amp; <strong>Paket Parsel</strong></li>
                            <li>Seluruh <strong>Data Anggota</strong> (otomatis terhapus juga di sistem semua Agen)</li>
                            <li>Seluruh <strong>Pembayaran Harian Anggota</strong> &amp; <strong>Setoran Agen</strong> (beserta foto bukti)</li>
                            <li>Seluruh <strong>Catatan Keuangan</strong> (uang masuk &amp; uang keluar)</li>
                        </ul>
                        <div style="margin-top:0.55rem;color:#166534;font-weight:600">
                            Akun Owner &amp; Pengaturan Usaha (nama, logo, favicon) tetap aman tidak dihapus.
                        </div>
                    </div>

                    <label style="display:flex;align-items:center;gap:0.55rem;font-size:0.85rem;color:#374151;font-weight:600;margin-bottom:1rem;cursor:pointer">
                        <input type="checkbox" id="chkResetIncludeAgents" style="width:16px;height:16px;accent-color:#DC2626">
                        Ikut hapus seluruh akun Agen (jika tidak dicentang, akun login Agen tetap dipertahankan)
                    </label>

                    <button type="button" class="btn-primary btn-danger" id="btnResetAllData">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:18px;height:18px">
                            <polyline points="3 6 5 6 21 6"/>
                            <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
                            <line x1="10" y1="11" x2="10" y2="17"/>
                            <line x1="14" y1="11" x2="14" y2="17"/>
                        </svg>
                        Hapus Semua Data
                    </button>
                </div>
            </div>
        `;

        // Load current settings
        this.loadSettings();
        this.loadProfile();

        // Setup image previews
        RajaUI.setupImagePreview('#settLogo', '#settLogoPreview');
        RajaUI.setupImagePreview('#settFavicon', '#settFaviconPreview');

        // Save business settings
        document.getElementById('formBusiness').addEventListener('submit', async (e) => {
            e.preventDefault();
            const form = new FormData(e.target);
            const btn = document.getElementById('btnSaveBusiness');
            const result = await API.upload('/settings/update.php', form, btn);
            if (result.success) {
                RajaUI.success(result.message);
            } else {
                RajaUI.error(result.message);
            }
        });

        // Save profile
        document.getElementById('formAccount').addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('btnSaveAccount');
            const result = await API.post('/account/profile.php', {
                username: document.getElementById('settUsername').value,
                name: document.getElementById('settName').value
            }, btn);
            if (result.success) {
                RajaUI.toast('Profil diperbarui', 'success');
                // Update local user
                const user = API.getUser();
                user.username = document.getElementById('settUsername').value;
                user.name = document.getElementById('settName').value;
                API.setUser(user);
                document.getElementById('topbarName').textContent = user.name;
            } else {
                RajaUI.error(result.message);
            }
        });

        // Change password
        document.getElementById('formPassword').addEventListener('submit', async (e) => {
            e.preventDefault();
            const form = new FormData(e.target);
            const data = {};
            form.forEach((v, k) => data[k] = v);
            const btn = document.getElementById('btnSavePassword');
            const result = await API.post('/account/update-password.php', data, btn);
            if (result.success) {
                RajaUI.success(result.message);
                e.target.reset();
            } else {
                RajaUI.error(result.message);
            }
        });

        // Push Notification status & actions
        const refreshPushBadge = async () => {
            const badge = document.getElementById('ownerPushStatusBadge');
            if (!badge) return;
            const st = await RajaUI.getPushStatus();
            if (!st.supported) {
                badge.className = 'rp-badge rp-badge-danger';
                badge.textContent = 'Browser Tidak Mendukung';
            } else if (st.subscribed) {
                badge.className = 'rp-badge rp-badge-success';
                badge.textContent = 'Aktif (Background Siap)';
            } else if (st.permission === 'denied') {
                badge.className = 'rp-badge rp-badge-danger';
                badge.textContent = 'Izin Diblokir Browser';
            } else {
                badge.className = 'rp-badge rp-badge-warning';
                badge.textContent = 'Belum Aktif';
            }
        };
        refreshPushBadge();

        document.getElementById('btnEnableOwnerPush').addEventListener('click', async function() {
            const res = await RajaUI.initWebPush({ prompt: true });
            await refreshPushBadge();
            if (res.ok) {
                RajaUI.toast('Push notification background berhasil diaktifkan!', 'success');
            } else if (res.reason === 'denied') {
                RajaUI.error('Izin notifikasi diblokir. Aktifkan izin notifikasi di pengaturan browser/HP Anda.');
            } else if (res.reason === 'insecure_context') {
                RajaUI.error('Push notification background membutuhkan HTTPS (SSL) atau localhost.');
            } else {
                RajaUI.error('Belum bisa mengaktifkan notifikasi (' + res.reason + ').');
            }
        });

        document.getElementById('btnTestOwnerPush').addEventListener('click', async function() {
            await RajaUI.sendTestPush(this);
            await refreshPushBadge();
        });

        // Annual Reset / Hapus Semua Data
        document.getElementById('btnResetAllData').addEventListener('click', () => {
            this.showResetAllModal();
        });
    },

    showResetAllModal() {
        const includeAgents = !!document.getElementById('chkResetIncludeAgents')?.checked;
        const agentNote = includeAgents
            ? 'Termasuk seluruh akun Agen akan ikut dihapus.'
            : 'Akun login Agen tetap disimpan (data anggotanya ikut terhapus bersih).';

        RajaUI.formModal({
            title: 'Konfirmasi Hapus Semua Data',
            submitText: 'Ya, Hapus Permanen',
            size: 'md',
            fields: [
                {
                    name: 'confirm_text',
                    label: `Ketik "HAPUS SEMUA" untuk konfirmasi (${agentNote})`,
                    type: 'text',
                    required: true,
                    placeholder: 'HAPUS SEMUA'
                },
                {
                    name: 'password',
                    label: 'Password Owner',
                    type: 'password',
                    required: true,
                    placeholder: 'Masukkan password owner Anda'
                }
            ],
            onSubmit: async (data, btn) => {
                const confirmText = String(data.confirm_text || '').trim().toUpperCase();
                if (confirmText !== 'HAPUS SEMUA') {
                    RajaUI.error('Ketik tepat "HAPUS SEMUA" untuk melanjutkan');
                    return false;
                }

                const result = await API.post('/settings/reset-all.php', {
                    confirm_text: confirmText,
                    password: data.password,
                    include_agents: includeAgents
                }, btn);

                if (!result.success) {
                    RajaUI.error(result.message || 'Gagal menghapus semua data');
                    return false;
                }

                const summaryRows = Array.isArray(result.data?.summary) ? result.data.summary : [];
                const summaryHtml = summaryRows.length
                    ? `<ul style="text-align:left;margin:0.5rem 0 0 1.2rem;padding:0;font-size:0.85rem;line-height:1.65;color:#374151">${summaryRows.map(item => `<li><strong>${item.label}:</strong> ${item.deleted} data dihapus</li>`).join('')}</ul>`
                    : '';

                window.OwnerApp?.refreshPaymentBadge(false);
                if (window.OwnerPages?.packages) {
                    window.OwnerPages.packages.productsCache = [];
                    window.OwnerPages.packages.packages = [];
                }

                const chk = document.getElementById('chkResetIncludeAgents');
                if (chk) chk.checked = false;

                RajaUI.modal({
                    icon: 'success',
                    title: 'Reset Data Selesai',
                    message: result.message || 'Semua data berhasil dihapus.',
                    html: summaryHtml,
                    confirmText: 'Selesai'
                });
            }
        });
    },

    async loadSettings() {
        const result = await API.get('/settings/get.php');
        if (result.success) {
            const s = result.data;
            document.getElementById('settBusinessName').value = s.business_name || '';
            document.getElementById('settAddress').value = s.address || '';
            document.getElementById('settPhone').value = s.phone || '';
            document.getElementById('settDescription').value = s.description || '';
            if (s.logo) {
                const preview = document.getElementById('settLogoPreview');
                preview.src = s.logo;
                preview.style.display = 'block';
            }
            if (s.favicon) {
                const preview = document.getElementById('settFaviconPreview');
                preview.src = s.favicon;
                preview.style.display = 'block';
            }
        }
    },

    async loadProfile() {
        const result = await API.get('/account/profile.php');
        if (result.success) {
            document.getElementById('settUsername').value = result.data.username || '';
            document.getElementById('settName').value = result.data.name || '';
        }
    }
};
