/**
 * Owner - Payments Page (Pembayaran Agen / Verifikasi Setoran)
 */

window.OwnerPages = window.OwnerPages || {};
window.OwnerPages.payments = {
    payments: [],
    searchQuery: '',

    async load() {
        const content = document.getElementById('pageContent');
        content.innerHTML = `
            <div class="animate-fade-in">
                <div class="data-card">
                    <div class="data-card-header">
                        <h3 class="data-card-title">Data Pembayaran / Setoran Agen</h3>
                    </div>
                    <div class="filter-bar">
                        <div class="rp-search-wrap">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            <input type="search" id="searchPayments" class="rp-search-input" placeholder="Cari agen, paket, anggota, keterangan...">
                        </div>
                        <input type="month" class="filter-input" id="filterMonth">
                        <select class="filter-input" id="filterStatus">
                            <option value="">Semua Status</option>
                            <option value="pending">Pending</option>
                            <option value="verified">Terverifikasi</option>
                            <option value="rejected">Ditolak</option>
                        </select>
                        <button class="btn-primary btn-sm" id="btnFilter">Filter</button>
                        <span id="paymentsSearchMeta" class="rp-search-meta" style="margin-left:auto"></span>
                    </div>
                    
                    <!-- Summary -->
                    <div class="stat-grid" id="paymentSummary" style="margin-bottom:1rem"></div>

                    <div class="rp-table-wrap">
                        <table class="rp-table">
                            <thead>
                                <tr>
                                    <th>Tanggal</th>
                                    <th>Agen</th>
                                    <th>Paket</th>
                                    <th>Jumlah</th>
                                    <th>Metode</th>
                                    <th>Keterangan</th>
                                    <th>Bukti</th>
                                    <th>Status</th>
                                    <th>Aksi</th>
                                </tr>
                            </thead>
                            <tbody id="paymentsBody"><tr><td colspan="9" style="text-align:center;color:#9CA3AF;padding:2rem">Memuat...</td></tr></tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;

        this.searchQuery = '';
        document.getElementById('searchPayments').addEventListener('input', (e) => {
            this.searchQuery = e.target.value || '';
            this.renderTable();
        });
        document.getElementById('filterMonth').addEventListener('change', () => this.fetchData());
        document.getElementById('filterStatus').addEventListener('change', () => this.fetchData());
        document.getElementById('btnFilter').addEventListener('click', () => this.fetchData());
        this.fetchData();
    },

    async fetchData() {
        const month = document.getElementById('filterMonth').value;
        const status = document.getElementById('filterStatus').value;
        const periodLabel = month ? getMonthName(month) : 'Semua Periode';

        const params = new URLSearchParams();
        if (month) params.set('month', month);
        if (status) params.set('status', status);
        const query = params.toString();
        const url = `/agents/payments.php${query ? `?${query}` : ''}`;

        const result = await API.get(url);
        const tbody = document.getElementById('paymentsBody');
        const summaryEl = document.getElementById('paymentSummary');

        if (!result.success) {
            this.payments = [];
            tbody.innerHTML = `<tr><td colspan="9">${RajaUI.emptyState('Gagal memuat data')}</td></tr>`;
            return;
        }

        // Summary
        const s = result.summary;
        summaryEl.innerHTML = `
            <div class="stat-card" style="padding:0.75rem 1rem">
                <p class="stat-card-value" style="font-size:1.1rem;color:#16A34A">${formatRupiah(s.total_verified)}</p>
                <p class="stat-card-label">Terverifikasi (${periodLabel})</p>
            </div>
            <div class="stat-card" style="padding:0.75rem 1rem">
                <p class="stat-card-value" style="font-size:1.1rem;color:#F59E0B">${formatRupiah(s.total_pending)}</p>
                <p class="stat-card-label">Pending (${periodLabel})</p>
            </div>
            <div class="stat-card" style="padding:0.75rem 1rem">
                <p class="stat-card-value" style="font-size:1.1rem;color:#EF4444">${formatRupiah(s.total_rejected)}</p>
                <p class="stat-card-label">Ditolak (${periodLabel})</p>
            </div>
        `;

        this.payments = Array.isArray(result.data) ? result.data : [];
        this.renderTable();
    },

    renderTable() {
        const tbody = document.getElementById('paymentsBody');
        const metaEl = document.getElementById('paymentsSearchMeta');
        if (!tbody) return;

        if (!this.payments.length) {
            if (metaEl) metaEl.textContent = '';
            tbody.innerHTML = `<tr><td colspan="9">${RajaUI.emptyState('Tidak ada data pembayaran')}</td></tr>`;
            return;
        }

        const keyword = (this.searchQuery || '').trim().toLowerCase();
        const filtered = keyword
            ? this.payments.filter((pay) => {
                const methodLabel = pay.payment_method === 'tunai' ? 'tunai' : 'transfer';
                const statusLabelMap = { pending: 'pending', verified: 'terverifikasi', rejected: 'ditolak' };
                const haystack = [
                    pay.agent_name,
                    pay.package_name,
                    pay.member_names,
                    pay.description,
                    methodLabel,
                    statusLabelMap[pay.status] || pay.status,
                    formatDate(pay.created_at)
                ].filter(Boolean).join(' ').toLowerCase();
                return haystack.includes(keyword);
            })
            : this.payments;

        if (metaEl) {
            metaEl.textContent = keyword
                ? `Menampilkan ${filtered.length} dari ${this.payments.length} transaksi`
                : `Total ${this.payments.length} transaksi`;
        }

        if (!filtered.length) {
            tbody.innerHTML = `<tr><td colspan="9">${RajaUI.emptyState('Pembayaran tidak ditemukan untuk kata kunci tersebut')}</td></tr>`;
            return;
        }

        tbody.innerHTML = filtered.map(pay => `
            <tr>
                <td>${formatDateTime(pay.created_at)}</td>
                <td style="font-weight:600">${pay.agent_name}</td>
                <td>
                    <div>${pay.package_name}</div>
                    <div style="font-size:0.72rem;color:#64748B">${pay.member_count || 0} anggota / ${pay.total_days || 0} hari</div>
                </td>
                <td style="font-weight:600">${formatRupiah(pay.amount)}</td>
                <td>
                    <span style="display:inline-flex;align-items:center;padding:0.28rem 0.55rem;border-radius:999px;background:${pay.payment_method === 'tunai' ? '#ECFDF5' : '#EFF6FF'};color:${pay.payment_method === 'tunai' ? '#166534' : '#1D4ED8'};font-size:0.76rem;font-weight:700">
                        ${pay.payment_method === 'tunai' ? 'Tunai' : 'Transfer'}
                    </span>
                </td>
                <td style="max-width:180px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${String(pay.description || '-').replace(/"/g, '&quot;')}">${pay.description || '-'}</td>
                <td>
                    ${pay.proof_photo ? `<img src="${pay.proof_photo}" class="proof-thumb" onclick="OwnerPages.payments.viewPhoto('${pay.proof_photo}')">` : (pay.payment_method === 'tunai' ? '<span style="color:#9CA3AF">-</span>' : '-')}
                </td>
                <td>${RajaUI.statusBadge(pay.status)}</td>
                <td>
                    ${pay.status === 'pending' ? `
                        <button class="btn-icon" style="color:#16A34A" title="Verifikasi" onclick="OwnerPages.payments.verify(${pay.id}, 'verified')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>
                        </button>
                        <button class="btn-icon danger" title="Tolak" onclick="OwnerPages.payments.verify(${pay.id}, 'rejected')">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                        </button>
                    ` : '-'}
                </td>
            </tr>
        `).join('');
    },

    verify(depositId, status) {
        const action = status === 'verified' ? 'memverifikasi' : 'menolak';
        RajaUI.confirm(`Yakin ingin ${action} setoran ini?`, async () => {
            const result = await API.post('/deposits/verify.php', { deposit_id: depositId, status });
            if (result.success) {
                RajaUI.toast(result.message, 'success');
                window.OwnerApp?.refreshPaymentBadge(false);
                this.fetchData();
            } else {
                RajaUI.error(result.message);
            }
        });
    },

    viewPhoto(url) {
        RajaUI.modal({
            title: 'Bukti Setoran',
            html: `<img src="${url}" style="width:100%;border-radius:8px;margin-top:0.5rem">`,
            confirmText: 'Tutup',
            icon: 'info'
        });
    }
};
