/**
 * Owner - Products Page (Referensi Produk)
 */

window.OwnerPages = window.OwnerPages || {};
window.OwnerPages.products = {
    products: [],
    searchQuery: '',

    async load() {
        const content = document.getElementById('pageContent');
        content.innerHTML = `
            <div class="animate-fade-in">
                <div class="data-card">
                    <div class="data-card-header" style="flex-wrap:wrap;gap:0.75rem">
                        <h3 class="data-card-title">Referensi Seluruh Produk</h3>
                        <button class="btn-primary" id="btnAddProduct">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            Tambah Produk
                        </button>
                    </div>
                    <div class="filter-bar" style="justify-content:space-between">
                        <div class="rp-search-wrap">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            <input type="search" id="searchProducts" class="rp-search-input" placeholder="Cari nama produk...">
                        </div>
                        <span id="productsSearchMeta" class="rp-search-meta"></span>
                    </div>
                    <div class="rp-table-wrap">
                        <table class="rp-table">
                            <thead>
                                <tr>
                                    <th>No</th>
                                    <th>Nama Produk</th>
                                    <th>HPP</th>
                                    <th>Dipakai di Paket</th>
                                    <th>Total Harus Dibeli Owner</th>
                                    <th>Total HPP Belanja</th>
                                    <th>Status</th>
                                    <th>Aksi</th>
                                </tr>
                            </thead>
                            <tbody id="productsBody"><tr><td colspan="8" style="text-align:center;color:#9CA3AF;padding:2rem">Memuat...</td></tr></tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;

        this.searchQuery = '';
        document.getElementById('btnAddProduct').addEventListener('click', () => this.showForm());
        document.getElementById('searchProducts').addEventListener('input', (e) => {
            this.searchQuery = e.target.value || '';
            this.renderTable();
        });
        this.fetchData();
    },

    async fetchData() {
        const result = await API.get('/products/list.php?all=1');
        const tbody = document.getElementById('productsBody');

        if (!result.success) {
            this.products = [];
            tbody.innerHTML = `<tr><td colspan="8">${RajaUI.emptyState('Gagal memuat produk referensi')}</td></tr>`;
            return;
        }

        this.products = Array.isArray(result.data) ? result.data : [];
        this.renderTable();
    },

    renderTable() {
        const tbody = document.getElementById('productsBody');
        const metaEl = document.getElementById('productsSearchMeta');
        if (!tbody) return;

        if (!this.products.length) {
            if (metaEl) metaEl.textContent = '';
            tbody.innerHTML = `<tr><td colspan="8">${RajaUI.emptyState('Belum ada produk referensi')}</td></tr>`;
            return;
        }

        const keyword = (this.searchQuery || '').trim().toLowerCase();
        const filtered = keyword
            ? this.products.filter((product) => {
                const statusText = product.status === 'active' ? 'aktif' : 'nonaktif';
                return `${product.name || ''} ${statusText}`.toLowerCase().includes(keyword);
            })
            : this.products;

        if (metaEl) {
            metaEl.textContent = keyword
                ? `Menampilkan ${filtered.length} dari ${this.products.length} produk`
                : `Total ${this.products.length} produk`;
        }

        if (!filtered.length) {
            tbody.innerHTML = `<tr><td colspan="8">${RajaUI.emptyState('Produk tidak ditemukan untuk kata kunci tersebut')}</td></tr>`;
            return;
        }

        tbody.innerHTML = filtered.map((product, i) => `
            <tr>
                <td>${i + 1}</td>
                <td style="font-weight:600">${product.name}</td>
                <td style="font-weight:700;color:#DC2626">${formatRupiah(product.hpp || 0)}</td>
                <td>${product.used_in_packages || 0} paket</td>
                <td style="font-weight:700;color:#1E3A8A">${product.total_required_by_members || 0} ${product.name || ''}</td>
                <td style="font-weight:700;color:#166534">${formatRupiah(product.total_hpp_required || 0)}</td>
                <td>${RajaUI.statusBadge(product.status)}</td>
                <td>
                    <button class="btn-icon" onclick="OwnerPages.products.showForm(${JSON.stringify(product).replace(/"/g, '&quot;')})">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                    </button>
                    <button class="btn-icon danger" onclick="OwnerPages.products.deleteProduct(${product.id}, '${product.name.replace(/'/g, "\\'")}')">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
                    </button>
                </td>
            </tr>
        `).join('');
    },

    showForm(product = null) {
        const isEdit = !!product;
        RajaUI.formModal({
            title: isEdit ? 'Edit Produk Referensi' : 'Tambah Produk Referensi',
            submitText: isEdit ? 'Perbarui' : 'Simpan',
            fields: [
                { name: 'name', label: 'Nama Produk', type: 'text', value: product?.name, required: true, placeholder: 'Contoh: Gula, Beras, Minyak, dll' },
                { name: 'hpp', label: 'HPP / Harga Modal (Rp)', type: 'number', value: product?.hpp || '', required: false, placeholder: 'Rp 0' },
                ...(isEdit ? [{
                    name: 'status',
                    label: 'Status',
                    type: 'select',
                    value: product?.status || 'active',
                    options: [
                        { value: 'active', label: 'Aktif' },
                        { value: 'inactive', label: 'Nonaktif' }
                    ]
                }] : [])
            ],
            onSubmit: async (data, btn) => {
                if (isEdit) data.id = product.id;
                data.hpp = parseRupiahInput(String(data.hpp || 0));
                const endpoint = isEdit ? '/products/update.php' : '/products/create.php';
                const result = await API.post(endpoint, data, btn);
                if (result.success) {
                    RajaUI.toast(result.message, 'success');
                    this.fetchData();
                } else {
                    RajaUI.error(result.message);
                    return false;
                }
            }
        });
    },

    deleteProduct(id, name) {
        RajaUI.confirm(`Hapus produk "${name}"?`, async () => {
            const result = await API.post('/products/delete.php', { id });
            if (result.success) {
                RajaUI.toast(result.message, 'success');
                this.fetchData();
            } else {
                RajaUI.error(result.message);
            }
        });
    }
};
