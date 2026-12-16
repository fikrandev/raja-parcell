/**
 * Owner - Members Page (Data Anggota per Agen)
 */

window.OwnerPages = window.OwnerPages || {};
window.OwnerPages.members = {
    groups: [],

    async load() {
        const content = document.getElementById('pageContent');
        content.innerHTML = `
            <div class="animate-fade-in">
                <div class="data-card">
                    <div class="data-card-header">
                        <h3 class="data-card-title">Data Anggota per Agen</h3>
                    </div>
                    <div id="ownerMembersWrap" style="display:grid;gap:0.9rem">
                        <p style="color:#9CA3AF;text-align:center;padding:1.3rem">Memuat data anggota...</p>
                    </div>
                </div>
            </div>
        `;

        await this.fetchData();
    },

    async fetchData() {
        const wrap = document.getElementById('ownerMembersWrap');
        if (!wrap) return;

        const result = await API.get('/agents/members-grouped.php');
        if (!result.success) {
            wrap.innerHTML = RajaUI.emptyState(result.message || 'Gagal memuat data anggota');
            return;
        }

        this.groups = Array.isArray(result.data) ? result.data : [];
        if (!this.groups.length) {
            wrap.innerHTML = RajaUI.emptyState('Belum ada data anggota');
            return;
        }

        const groupHtml = this.groups.map((group) => {
            const members = Array.isArray(group.members) ? group.members : [];
            const summary = group.summary || {};

            const rows = members.length
                ? members.map((m, index) => `
                    <tr>
                        <td>${index + 1}</td>
                        <td style="font-weight:700;color:#111827">${m.name || '-'}</td>
                        <td>${m.region_name || '-'}</td>
                        <td>
                            <div style="font-weight:700">${formatRupiah(m.total_package || 0)}</div>
                            <div style="font-size:0.73rem;color:#64748B">${m.package_name || '-'}</div>
                        </td>
                        <td style="font-weight:700;color:#0F172A">${formatRupiah(m.total_must_deposit || 0)}</td>
                        <td style="font-weight:700;color:#166534">${formatRupiah(m.total_deposited || 0)}</td>
                        <td style="font-weight:700;color:#B45309">${formatRupiah(m.remaining_asset || 0)}</td>
                        <td style="font-weight:800;color:#1E3A8A">
                            ${Number(m.target_days || 0) > 0
                                ? `${Number(m.deposited_days || 0)}/${Number(m.target_days || 0)} hari`
                                : '-'}
                        </td>
                        <td>
                            <button type="button" class="btn-icon" style="width:auto;padding:0.35rem 0.62rem;border-radius:8px;background:#EFF6FF;color:#1D4ED8;font-size:0.76rem;font-weight:700" onclick="OwnerPages.members.showHistory(${m.member_id}, '${String(m.name || '').replace(/'/g, "\\'")}')">
                                ${m.history_count || 0} riwayat
                            </button>
                        </td>
                        <td>
                            <span style="display:inline-flex;align-items:center;padding:0.22rem 0.55rem;border-radius:999px;background:${Number(m.paid_days || 0) >= Number(m.safe_point || 70) ? '#ECFDF5' : '#FEF2F2'};border:1px solid ${Number(m.paid_days || 0) >= Number(m.safe_point || 70) ? '#BBF7D0' : '#FECACA'};color:${Number(m.paid_days || 0) >= Number(m.safe_point || 70) ? '#166534' : '#B91C1C'};font-size:0.72rem;font-weight:800">
                                ${Number(m.paid_days || 0) >= Number(m.safe_point || 70) ? 'Titik Aman' : 'Belum Aman'}
                            </span>
                        </td>
                    </tr>
                `).join('')
                : `<tr><td colspan="10" style="text-align:center;color:#9CA3AF;padding:1rem">Belum ada anggota</td></tr>`;

            return `
                <div style="border:1px solid #E5E7EB;border-radius:14px;background:#fff;padding:0.85rem">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.8rem;flex-wrap:wrap;margin-bottom:0.7rem">
                        <div>
                            <div style="font-size:0.9rem;font-weight:900;color:#111827">${group.agent_name || '-'}</div>
                            <div style="font-size:0.74rem;color:#64748B">Nama Agen</div>
                        </div>
                        <div style="display:flex;gap:0.4rem;flex-wrap:wrap">
                            <span style="display:inline-flex;align-items:center;padding:0.24rem 0.52rem;border-radius:999px;border:1px solid #E2E8F0;background:#F8FAFC;font-size:0.72rem;font-weight:700;color:#475569">${summary.member_count || 0} anggota</span>
                            <span style="display:inline-flex;align-items:center;padding:0.24rem 0.52rem;border-radius:999px;border:1px solid #BBF7D0;background:#ECFDF5;font-size:0.72rem;font-weight:700;color:#166534">Sudah disetor ${formatRupiah(summary.total_deposited || 0)}</span>
                            <span style="display:inline-flex;align-items:center;padding:0.24rem 0.52rem;border-radius:999px;border:1px solid #FDE68A;background:#FFFBEB;font-size:0.72rem;font-weight:700;color:#92400E">Sisa aset ${formatRupiah(summary.total_assets || 0)}</span>
                        </div>
                    </div>

                    <div class="rp-table-wrap">
                        <table class="rp-table">
                            <thead>
                                <tr>
                                    <th>No</th>
                                    <th>Nama Anggota</th>
                                    <th>Wilayah</th>
                                    <th>Total Paket</th>
                                    <th>Total Harus Disetor</th>
                                    <th>Sudah Setor</th>
                                    <th>Sisa Aset</th>
                                    <th>Progress Setoran</th>
                                    <th>Riwayat</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>${rows}</tbody>
                        </table>
                    </div>
                </div>
            `;
        }).join('');
        wrap.innerHTML = groupHtml;
    },

    async showHistory(memberId, memberName) {
        RajaUI.showLoading('Memuat riwayat anggota...');
        const result = await API.get(`/agents/member-payments.php?member_id=${memberId}`);
        RajaUI.hideLoading();

        if (!result.success) {
            RajaUI.error(result.message || 'Gagal memuat riwayat anggota');
            return;
        }

        const data = result.data || {};
        const summary = data.summary || {};
        const payments = Array.isArray(data.payments) ? data.payments : [];

        const rows = payments.length
            ? payments.map((p, i) => {
                const depositText = p.is_deposited
                    ? (p.deposit_status === 'verified' ? 'Sudah disetor (terverifikasi)' : 'Sudah disetor (pending/ditolak)')
                    : 'Belum disetor';
                const badgeColor = p.is_deposited ? '#166534' : '#B45309';
                return `
                    <tr>
                        <td>${i + 1}</td>
                        <td>${formatDate(p.payment_date)}</td>
                        <td>${p.day_count || 0} hari</td>
                        <td style="font-weight:700">${formatRupiah(p.amount || 0)}</td>
                        <td style="color:${badgeColor};font-weight:700">${depositText}</td>
                        <td>${p.description || '-'}</td>
                    </tr>
                `;
            }).join('')
            : `<tr><td colspan="6" style="text-align:center;color:#9CA3AF;padding:1rem">Belum ada riwayat pembayaran</td></tr>`;

        RajaUI.modal({
            title: `Riwayat - ${memberName}`,
            icon: 'info',
            size: 'xl',
            html: `
                <div style="text-align:left">
                    <div style="display:grid;grid-template-columns:repeat(3,minmax(160px,1fr));gap:0.5rem;margin-bottom:0.75rem">
                        <div style="padding:0.55rem 0.65rem;border-radius:10px;background:#F8FAFC;border:1px solid #E2E8F0">
                            <div style="font-size:0.72rem;color:#64748B">Total Bayar</div>
                            <div style="font-size:0.96rem;font-weight:900;color:#111827">${formatRupiah(summary.total_paid || 0)}</div>
                        </div>
                        <div style="padding:0.55rem 0.65rem;border-radius:10px;background:#ECFDF5;border:1px solid #BBF7D0">
                            <div style="font-size:0.72rem;color:#166534">Sudah Disetor</div>
                            <div style="font-size:0.96rem;font-weight:900;color:#166534">${formatRupiah(summary.total_deposited || 0)}</div>
                        </div>
                        <div style="padding:0.55rem 0.65rem;border-radius:10px;background:#FFFBEB;border:1px solid #FDE68A">
                            <div style="font-size:0.72rem;color:#92400E">Belum Disetor</div>
                            <div style="font-size:0.96rem;font-weight:900;color:#92400E">${formatRupiah(summary.total_undeposited || 0)}</div>
                        </div>
                    </div>

                    <div style="max-height:420px;overflow:auto;border:1px solid #E5E7EB;border-radius:10px">
                        <table class="rp-table" style="font-size:0.8rem;min-width:900px">
                            <thead>
                                <tr>
                                    <th>No</th>
                                    <th>Tanggal</th>
                                    <th>Hari</th>
                                    <th>Nominal</th>
                                    <th>Status Setor</th>
                                    <th>Keterangan</th>
                                </tr>
                            </thead>
                            <tbody>${rows}</tbody>
                        </table>
                    </div>
                </div>
            `,
            confirmText: 'Tutup'
        });
    }
};
