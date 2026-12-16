/**
 * Owner - Products Page (Referensi Produk)
 */

window.OwnerPages = window.OwnerPages || {};
window.OwnerPages.products = {
    async load() {
        const content = document.getElementById('pageContent');
        content.innerHTML = `
            <div class="animate-fade-in">
                <div class="data-card">
                    <div class="data-card-header">
                        <h3 class="data-card-title">Referensi Seluruh Produk</h3>
                        <button class="btn-primary" id="btnAddProduct">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                            Tambah Produk
                        </button>
                    </div>
                    <div class="rp-table-wrap">
                        <table class="rp-table">
                            <thead>
                                <tr>
                                    <th>No</th>
                                    <th>Nama Produk</th>
                                    <th>Dipakai di Paket</th>
                                    <th>Total Harus Dibeli Owner</th>
                                    <th>Status</th>
                                    <th>Aksi</th>
                                </tr>
                            </thead>
                            <tbody id="productsBody"><tr><td colspan="6" style="text-align:center;color:#9CA3AF;padding:2rem">Memuat...</td></tr></tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;

        document.getElementById('btnAddProduct').addEventListener('click', () => this.showForm());
        this.fetchData();
    },

    async fetchData() {
        const result = await API.get('/products/list.php?all=1');
        const tbody = document.getElementById('productsBody');

        if (!result.success || !result.data.length) {
            tbody.innerHTML = `<tr><td colspan="6">${RajaUI.emptyState('Belum ada produk referensi')}</td></tr>`;
            return;
        }

        tbody.innerHTML = result.data.map((product, i) => `
            <tr>
                <td>${i + 1}</td>
                <td style="font-weight:600">${product.name}</td>
                <td>${product.used_in_packages || 0} paket</td>
                <td style="font-weight:700;color:#1E3A8A">${product.total_required_by_members || 0} ${product.name || ''}</td>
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
