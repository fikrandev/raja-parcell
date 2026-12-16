/**
 * Owner - Packages Page (Paket Parsel)
 */

window.OwnerPages = window.OwnerPages || {};
window.OwnerPages.packages = {
    productsCache: [],
    packages: [],
    searchQuery: '',

    async load() {
        const content = document.getElementById('pageContent');
        content.innerHTML = `
            <div class="animate-fade-in">
                <div class="data-card">
                    <div class="data-card-header" style="flex-wrap:wrap;gap:0.75rem">
                        <h3 class="data-card-title">Daftar Paket Parsel</h3>
                        <button class="btn-primary" id="btnAddPackage">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            Tambah Paket
                        </button>
                    </div>
                    <div class="filter-bar" style="justify-content:space-between">
                        <div class="rp-search-wrap">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            <input type="search" id="searchPackages" class="rp-search-input" placeholder="Cari nama paket atau barang...">
                        </div>
                        <span id="packagesSearchMeta" class="rp-search-meta"></span>
                    </div>
                    <div class="rp-table-wrap">
                        <table class="rp-table">
                            <thead>
                                <tr>
                                    <th>No</th>
                                    <th>Nama Paket</th>
                                    <th>Pembayaran/Hari</th>
                                    <th>Jumlah Hari</th>
                                    <th>Titik Aman</th>
                                    <th>Total</th>
                                    <th>Barang Paket</th>
                                    <th>Status</th>
                                    <th>Aksi</th>
                                </tr>
                            </thead>
                            <tbody id="packagesBody"><tr><td colspan="9" style="text-align:center;color:#9CA3AF;padding:2rem">Memuat...</td></tr></tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;

        this.searchQuery = '';
        document.getElementById('btnAddPackage').addEventListener('click', () => this.showForm());
        document.getElementById('searchPackages').addEventListener('input', (e) => {
            this.searchQuery = e.target.value || '';
            this.renderTable();
        });
        await this.fetchProducts();
        this.fetchData();
    },

    async fetchProducts() {
        const result = await API.get('/products/list.php?all=1');
        this.productsCache = result.success ? result.data : [];
    },

    async fetchData() {
        const result = await API.get('/packages/list.php?all=1');
        const tbody = document.getElementById('packagesBody');

        if (!result.success) {
            this.packages = [];
            tbody.innerHTML = `<tr><td colspan="9">${RajaUI.emptyState('Gagal memuat paket parsel')}</td></tr>`;
            return;
        }

        this.packages = Array.isArray(result.data) ? result.data : [];
        this.renderTable();
    },

    renderTable() {
        const tbody = document.getElementById('packagesBody');
        const metaEl = document.getElementById('packagesSearchMeta');
        if (!tbody) return;

        if (!this.packages.length) {
            if (metaEl) metaEl.textContent = '';
            tbody.innerHTML = `<tr><td colspan="9">${RajaUI.emptyState('Belum ada paket parsel')}</td></tr>`;
            return;
        }

        const keyword = (this.searchQuery || '').trim().toLowerCase();
        const filtered = keyword
            ? this.packages.filter((pkg) => {
                const statusText = pkg.status === 'active' ? 'aktif' : 'nonaktif';
                const haystack = [pkg.name, pkg.product_names, pkg.description, statusText]
                    .filter(Boolean).join(' ').toLowerCase();
                return haystack.includes(keyword);
            })
            : this.packages;

        if (metaEl) {
            metaEl.textContent = keyword
                ? `Menampilkan ${filtered.length} dari ${this.packages.length} paket`
                : `Total ${this.packages.length} paket`;
        }

        if (!filtered.length) {
            tbody.innerHTML = `<tr><td colspan="9">${RajaUI.emptyState('Paket tidak ditemukan untuk kata kunci tersebut')}</td></tr>`;
            return;
        }

        tbody.innerHTML = filtered.map((pkg, i) => `
            <tr>
                <td>${i + 1}</td>
                <td style="font-weight:600">${pkg.name}</td>
                <td>${formatRupiah(pkg.daily_payment || 0)}</td>
                <td>${pkg.total_days || 0} hari</td>
                <td>${pkg.safe_point || 70} hari</td>
                <td style="font-weight:700;color:#16A34A">${formatRupiah(pkg.price)}</td>
                <td style="max-width:220px;white-space:normal">${pkg.product_names || '-'}</td>
                <td>${RajaUI.statusBadge(pkg.status)}</td>
                <td>
                    <button class="btn-icon" onclick="OwnerPages.packages.showForm(${JSON.stringify(pkg).replace(/"/g, '&quot;')})">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                    </button>
                    <button class="btn-icon danger" onclick="OwnerPages.packages.deletePackage(${pkg.id}, '${pkg.name.replace(/'/g, "\\'")}')">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
                    </button>
                </td>
            </tr>
        `).join('');
    },

    parseProductIds(value) {
        if (!value) return [];
        if (Array.isArray(value)) return value.map(v => parseInt(v, 10)).filter(v => v > 0);
        return String(value)
            .split(',')
            .map(v => parseInt(v.trim(), 10))
            .filter(v => v > 0);
    },

    async showForm(pkg = null) {
        const isEdit = !!pkg;
        if (!this.productsCache.length) {
            await this.fetchProducts();
        }

        if (!this.productsCache.length) {
            RajaUI.warning('Belum ada produk referensi. Tambahkan dulu di menu Referensi Produk.');
            return;
        }

        const selectedProductIds = this.parseProductIds(pkg?.product_ids);
        const activeProducts = this.productsCache.filter(p => p.status === 'active');
        const selectedInactiveProducts = this.productsCache.filter(p => p.status !== 'active' && selectedProductIds.includes(parseInt(p.id, 10)));
        const productOptions = [...activeProducts, ...selectedInactiveProducts].map(p => ({
            value: p.id,
            label: p.status === 'inactive' ? `${p.name} (Nonaktif)` : p.name
        }));

        const modal = RajaUI.formModal({
            title: isEdit ? 'Edit Paket Parsel' : 'Tambah Paket Parsel',
            submitText: isEdit ? 'Perbarui' : 'Simpan',
            size: 'lg',
            fields: [
                { name: 'name', label: 'Nama Paket', type: 'text', value: pkg?.name, required: true, placeholder: 'Contoh: Paket Parcel Lebaran' },
                { name: 'daily_payment', label: 'Jumlah Pembayaran per Hari', type: 'number', value: pkg?.daily_payment, required: true, placeholder: 'Rp 0' },
                { name: 'total_days', label: 'Jumlah Hari', type: 'integer', value: pkg?.total_days || '', required: true, placeholder: 'Contoh: 30' },
                { name: 'safe_point', label: 'Titik Aman (hari)', type: 'integer', value: pkg?.safe_point || 70, required: true, placeholder: 'Contoh: 70', min: 1, step: 1 },
                { name: 'total_preview', label: 'Total (Hari x Pembayaran Harian)', type: 'text', value: pkg?.price ? formatRupiah(pkg.price) : 'Rp 0', readonly: true, placeholder: 'Rp 0' },
                { name: 'product_ids', label: 'Barang dalam Paket', type: 'checkboxes', required: true, value: selectedProductIds, options: productOptions },
                { name: 'description', label: 'Keterangan (Opsional)', type: 'textarea', value: pkg?.description, placeholder: 'Catatan tambahan paket...' },
                ...(isEdit ? [{
                    name: 'status',
                    label: 'Status',
                    type: 'select',
                    value: pkg?.status || 'active',
                    options: [
                        { value: 'active', label: 'Aktif' },
                        { value: 'inactive', label: 'Nonaktif' }
                    ]
                }] : [])
            ],
            onSubmit: async (data, btn) => {
                const productIds = Array.isArray(data.product_ids) ? data.product_ids : (data.product_ids ? [data.product_ids] : []);
                if (!productIds.length) {
                    RajaUI.error('Pilih minimal 1 barang untuk paket');
                    return false;
                }

                const payload = {
                    name: data.name,
                    daily_payment: parseRupiahInput(String(data.daily_payment || 0)),
                    total_days: parseInt(data.total_days || '0', 10),
                    safe_point: parseInt(data.safe_point || '70', 10),
                    description: data.description || '',
                    product_ids: productIds.map(v => parseInt(v, 10)).filter(v => v > 0)
                };

                if (payload.daily_payment <= 0) {
                    RajaUI.error('Jumlah pembayaran per hari harus lebih dari 0');
                    return false;
                }

                if (payload.total_days <= 0) {
                    RajaUI.error('Jumlah hari harus lebih dari 0');
                    return false;
                }

                if (payload.safe_point <= 0) {
                    RajaUI.error('Titik aman harus lebih dari 0');
                    return false;
                }

                if (payload.safe_point > payload.total_days) {
                    RajaUI.error('Titik aman tidak boleh melebihi jumlah hari');
                    return false;
                }

                if (isEdit) {
                    payload.id = pkg.id;
                    payload.status = data.status || 'active';
                }

                const endpoint = isEdit ? '/packages/update.php' : '/packages/create.php';
                const result = await API.post(endpoint, payload, btn);
                if (result.success) {
                    RajaUI.toast(result.message, 'success');
                    this.fetchData();
                } else {
                    RajaUI.error(result.message);
                    return false;
                }
            }
        });

        const modalRoot = modal.element;
        const dailyInput = modalRoot.querySelector('input[name="daily_payment"]');
        const daysInput = modalRoot.querySelector('input[name="total_days"]');
        const totalInput = modalRoot.querySelector('input[name="total_preview"]');

        const updateTotal = () => {
            const dailyValue = parseRupiahInput(dailyInput?.value || '0');
            const daysValue = parseInt(daysInput?.value || '0', 10) || 0;
            const totalValue = dailyValue * daysValue;
            if (totalInput) {
                totalInput.value = formatRupiah(totalValue);
            }
        };

        if (dailyInput) {
            dailyInput.addEventListener('input', updateTotal);
            dailyInput.addEventListener('blur', updateTotal);
        }
        if (daysInput) {
            daysInput.addEventListener('input', updateTotal);
        }
        updateTotal();
    },

    deletePackage(id, name) {
        RajaUI.confirm(`Hapus paket "${name}"?`, async () => {
            const result = await API.post('/packages/delete.php', { id });
            if (result.success) {
                RajaUI.toast(result.message, 'success');
                this.fetchData();
            } else {
                RajaUI.error(result.message);
            }
        });
    }
};
