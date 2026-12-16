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
