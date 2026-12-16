/**
 * Owner - Agents Page (Data Agen)
 */

window.OwnerPages = window.OwnerPages || {};
window.OwnerPages.agents = {
    agents: [],
    searchQuery: '',

    async load() {
        const content = document.getElementById('pageContent');
        content.innerHTML = `
            <div class="animate-fade-in">
                <div class="data-card">
                    <div class="data-card-header" style="flex-wrap:wrap;gap:0.75rem">
                        <h3 class="data-card-title">Daftar Agen</h3>
                    </div>
                    <div class="filter-bar" style="justify-content:space-between">
                        <div class="rp-search-wrap">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            <input type="search" id="searchAgents" class="rp-search-input" placeholder="Cari nama, username, no HP, atau wilayah...">
                        </div>
                        <span id="agentsSearchMeta" class="rp-search-meta"></span>
                    </div>
                    <div class="rp-table-wrap">
                        <table class="rp-table">
                            <thead>
                                <tr>
                                    <th>No</th>
                                    <th>Nama</th>
                                    <th>No HP</th>
                                    <th>Wilayah / Area</th>
                                    <th>Reset Akun</th>
                                    <th>Jika Lupa Akun</th>
                                    <th>Hapus</th>
                                </tr>
                            </thead>
                            <tbody id="agentsBody"><tr><td colspan="7" style="text-align:center;color:#9CA3AF;padding:2rem">Memuat...</td></tr></tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;
        this.searchQuery = '';
        document.getElementById('searchAgents').addEventListener('input', (e) => {
            this.searchQuery = e.target.value || '';
            this.renderTable();
        });
        this.fetchData();
    },

    async fetchData() {
        const result = await API.get('/agents/list.php');
        const tbody = document.getElementById('agentsBody');

        if (!result.success) {
            this.agents = [];
            tbody.innerHTML = `<tr><td colspan="7">${RajaUI.emptyState('Gagal memuat daftar agen')}</td></tr>`;
            return;
        }

        this.agents = Array.isArray(result.data) ? result.data : [];
        this.renderTable();
    },

    renderTable() {
        const tbody = document.getElementById('agentsBody');
        const metaEl = document.getElementById('agentsSearchMeta');
        if (!tbody) return;

        if (!this.agents.length) {
            if (metaEl) metaEl.textContent = '';
            tbody.innerHTML = `<tr><td colspan="7">${RajaUI.emptyState('Belum ada agen terdaftar')}</td></tr>`;
            return;
        }

        const keyword = (this.searchQuery || '').trim().toLowerCase();
        const filtered = keyword
            ? this.agents.filter((agent) => {
                const haystack = [agent.name, agent.username, agent.phone, agent.region_name, agent.address]
                    .filter(Boolean).join(' ').toLowerCase();
                return haystack.includes(keyword);
            })
            : this.agents;

        if (metaEl) {
            metaEl.textContent = keyword
                ? `Menampilkan ${filtered.length} dari ${this.agents.length} agen`
                : `Total ${this.agents.length} agen`;
        }

        if (!filtered.length) {
            tbody.innerHTML = `<tr><td colspan="7">${RajaUI.emptyState('Agen tidak ditemukan untuk kata kunci tersebut')}</td></tr>`;
            return;
        }

        tbody.innerHTML = filtered.map((agent, i) => {
            const safeName = String(agent.name || '').replace(/'/g, "\\'");
            return `
            <tr>
                <td>${i + 1}</td>
                <td>
                    <div style="display:flex;align-items:center;gap:0.5rem">
                        <div style="width:32px;height:32px;border-radius:8px;background:linear-gradient(135deg,#DC2626,#F59E0B);display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden">
                            ${agent.photo ? `<img src="${agent.photo}" style="width:100%;height:100%;object-fit:cover">` : `<span style="color:white;font-size:0.75rem;font-weight:700">${agent.name.charAt(0).toUpperCase()}</span>`}
                        </div>
                        <div>
                            <div style="font-weight:600">${agent.name}</div>
                            <div style="font-size:0.75rem;color:#9CA3AF">@${agent.username}</div>
                        </div>
                    </div>
                </td>
                <td>${agent.phone || '-'}</td>
                <td>${agent.region_name || '-'}</td>
                <td>
                    <button type="button"
                            onclick="OwnerPages.agents.resetPassword(${agent.id}, '${safeName}')"
                            style="border:none;background:#FEF2F2;color:#B91C1C;font-size:0.78rem;font-weight:700;padding:0.38rem 0.62rem;border-radius:8px;cursor:pointer">
                        Reset Akun
                    </button>
                </td>
                <td>
                    <button type="button"
                            onclick="OwnerPages.agents.showForgotAccount(${agent.id})"
                            style="border:none;background:#EFF6FF;color:#1D4ED8;font-size:0.78rem;font-weight:700;padding:0.38rem 0.62rem;border-radius:8px;cursor:pointer">
                        Lihat Akun
                    </button>
                </td>
                <td>
                    <button type="button"
                            onclick="OwnerPages.agents.deleteAgent(${agent.id}, '${safeName}')"
                            style="border:none;background:#DC2626;color:#FFFFFF;font-size:0.78rem;font-weight:700;padding:0.38rem 0.68rem;border-radius:8px;cursor:pointer">
                        Hapus
                    </button>
                </td>
            </tr>
        `;
        }).join('');
    },

    deleteAgent(agentId, agentName) {
        RajaUI.confirm(
            `Yakin ingin menghapus agen "${agentName}"? Seluruh data anggota, pembayaran, dan riwayat setoran milik agen ini juga akan dihapus permanen.`,
            async () => {
                RajaUI.showLoading('Menghapus data agen...');
                const result = await API.post('/agents/delete.php', { agent_id: agentId });
                RajaUI.hideLoading();

                if (result.success) {
                    RajaUI.toast(result.message || 'Agen berhasil dihapus', 'success');
                    window.OwnerApp?.refreshPaymentBadge(false);
                    this.fetchData();
                } else {
                    RajaUI.error(result.message || 'Gagal menghapus agen');
                }
            },
            'Hapus Agen'
        );
    },

    showForgotAccount(agentId) {
        const agent = (this.agents || []).find(a => Number(a.id) === Number(agentId));
        if (!agent) {
            RajaUI.error('Data akun agen tidak ditemukan');
            return;
        }

        RajaUI.modal({
            title: 'Info Akun Agen',
            icon: 'info',
            confirmText: 'Tutup',
            html: `
                <div style="text-align:left;display:grid;gap:0.5rem;font-size:0.9rem">
                    <div><strong>Nama:</strong> ${agent.name || '-'}</div>
                    <div><strong>Username:</strong> ${agent.username || '-'}</div>
                    <div><strong>No HP:</strong> ${agent.phone || '-'}</div>
                    <div><strong>Wilayah/Area:</strong> ${agent.region_name || '-'}</div>
                    <div style="margin-top:0.2rem;color:#64748B;font-size:0.82rem">Jika password lupa, gunakan tombol <strong>Reset Akun</strong>.</div>
                </div>
            `
        });
    },

    resetPassword(agentId, agentName) {
        RajaUI.formModal({
            title: `Reset Password - ${agentName}`,
            size: 'sm',
            fields: [
                { name: 'new_password', label: 'Password Baru', type: 'password', required: true, placeholder: 'Minimal 6 karakter' }
            ],
            submitText: 'Reset Password',
            onSubmit: async (data, btn) => {
                const result = await API.post('/agents/reset-password.php', {
                    agent_id: agentId,
                    new_password: data.new_password
                }, btn);
                if (result.success) {
                    RajaUI.success(result.message);
                } else {
                    RajaUI.error(result.message);
                }
            }
        });
    },

    async viewMembers(agentId, agentName) {
        RajaUI.showLoading('Memuat anggota agen...');
        const result = await API.get(`/agents/detail.php?id=${agentId}`);
        RajaUI.hideLoading();

        if (!result.success) {
            RajaUI.error(result.message);
            return;
        }

        const a = result.data || {};
        const members = Array.isArray(a.members) ? a.members : [];
        const totalTargetDays = members.reduce((sum, m) => sum + Number(m.target_days || 0), 0);
        const totalPaidDays = members.reduce((sum, m) => sum + Number(m.paid_days || 0), 0);
        const totalDepositedDays = members.reduce((sum, m) => sum + Number(m.deposited_days || 0), 0);
        const totalUndepositedDays = members.reduce((sum, m) => sum + Number(m.undeposited_days || 0), 0);
        const totalPaidAmount = members.reduce((sum, m) => sum + Number(m.total_paid || 0), 0);
        const totalDepositedAmount = members.reduce((sum, m) => sum + Number(m.deposited_amount || 0), 0);
        const totalUndepositedAmount = members.reduce((sum, m) => sum + Number(m.undeposited_amount || 0), 0);
        const progressPaid = totalTargetDays > 0 ? Math.round((totalPaidDays / totalTargetDays) * 1000) / 10 : 0;
        const progressDeposited = totalTargetDays > 0 ? Math.round((totalDepositedDays / totalTargetDays) * 1000) / 10 : 0;

        const membersHtml = members.length > 0
            ? `
                <div style="display:grid;grid-template-columns:repeat(4,minmax(160px,1fr));gap:0.6rem;margin-bottom:0.8rem">
                    <div style="padding:0.55rem 0.65rem;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px">
                        <div style="font-size:0.72rem;color:#64748B">Jumlah Anggota</div>
                        <div style="font-size:1rem;font-weight:800;color:#0F172A">${a.member_count || 0} orang</div>
                    </div>
                    <div style="padding:0.55rem 0.65rem;background:#ECFDF5;border:1px solid #BBF7D0;border-radius:10px">
                        <div style="font-size:0.72rem;color:#166534">Total Sudah Dibayar</div>
                        <div style="font-size:1rem;font-weight:800;color:#166534">${totalPaidDays}/${totalTargetDays || 0} hari (${progressPaid}%)</div>
                    </div>
                    <div style="padding:0.55rem 0.65rem;background:#EFF6FF;border:1px solid #BFDBFE;border-radius:10px">
                        <div style="font-size:0.72rem;color:#1D4ED8">Total Sudah Disetor</div>
                        <div style="font-size:1rem;font-weight:800;color:#1D4ED8">${totalDepositedDays}/${totalTargetDays || 0} hari (${progressDeposited}%)</div>
                    </div>
                    <div style="padding:0.55rem 0.65rem;background:#FEF2F2;border:1px solid #FECACA;border-radius:10px">
                        <div style="font-size:0.72rem;color:#991B1B">Belum Disetor ke Owner</div>
                        <div style="font-size:1rem;font-weight:800;color:#991B1B">${totalUndepositedDays} hari (${formatRupiah(totalUndepositedAmount)})</div>
                    </div>
                </div>
                <div style="display:grid;grid-template-columns:repeat(3,minmax(180px,1fr));gap:0.6rem;margin-bottom:0.8rem">
                    <div style="padding:0.6rem 0.7rem;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px">
                        <div style="font-size:0.72rem;color:#64748B">Total Bayar Anggota</div>
                        <div style="font-size:1rem;font-weight:800;color:#111827">${formatRupiah(totalPaidAmount)}</div>
                    </div>
                    <div style="padding:0.6rem 0.7rem;background:#ECFDF5;border:1px solid #BBF7D0;border-radius:10px">
                        <div style="font-size:0.72rem;color:#166534">Total Setor ke Owner</div>
                        <div style="font-size:1rem;font-weight:800;color:#166534">${formatRupiah(totalDepositedAmount)}</div>
                    </div>
                    <div style="padding:0.6rem 0.7rem;background:#FEFCE8;border:1px solid #FDE68A;border-radius:10px">
                        <div style="font-size:0.72rem;color:#92400E">Selisih Belum Disetor</div>
                        <div style="font-size:1rem;font-weight:800;color:#92400E">${formatRupiah(totalUndepositedAmount)}</div>
                    </div>
                </div>
                <div style="max-height:420px;overflow:auto;border:1px solid #E5E7EB;border-radius:10px">
                    <table class="rp-table" style="font-size:0.8rem;min-width:1180px">
                        <thead>
                            <tr>
                                <th>No</th>
                                <th>Nama Anggota</th>
                                <th>Paket</th>
                                <th>Status</th>
                                <th>Hari Bayar</th>
                                <th>Hari Disetor</th>
                                <th>Hari Belum Disetor</th>
                                <th>Sudah Bayar</th>
                                <th>Sudah Disetor</th>
                                <th>Belum Disetor</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${members.map((m, idx) => {
                                const paidDays = Number(m.paid_days || 0);
                                const targetDays = Number(m.target_days || 0);
                                const depositedDays = Number(m.deposited_days || 0);
                                const undepositedDays = Number(m.undeposited_days || 0);
                                const totalPaid = Number(m.total_paid || 0);
                                const depositedAmount = Number(m.deposited_amount || 0);
                                const undepositedAmount = Number(m.undeposited_amount || 0);
                                return `
                                <tr>
                                    <td>${idx + 1}</td>
                                    <td>${m.name || '-'}</td>
                                    <td>${m.package_name || '-'}</td>
                                    <td>${m.status === 'active' ? RajaUI.statusBadge('active') : RajaUI.statusBadge('inactive')}</td>
                                    <td>${paidDays}/${targetDays}</td>
                                    <td style="font-weight:700;color:#166534">${depositedDays}/${targetDays}</td>
                                    <td style="font-weight:700;color:#B45309">${undepositedDays} hari</td>
                                    <td>${formatRupiah(totalPaid)}</td>
                                    <td style="color:#166534;font-weight:700">${formatRupiah(depositedAmount)}</td>
                                    <td style="color:#B45309;font-weight:700">${formatRupiah(undepositedAmount)}</td>
                                </tr>
                            `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `
            : '<p style="color:#9CA3AF;font-size:0.85rem;margin-top:0.5rem">Belum ada anggota pada agen ini</p>';

        RajaUI.modal({
            title: `Data Anggota - ${agentName}`,
            icon: 'info',
            size: 'xl',
            html: `
                <div style="text-align:left;font-size:0.875rem;color:#374151">
                    ${membersHtml}
                </div>
            `,
            confirmText: 'Tutup'
        });
    },

    async viewDepositHistory(agentId, agentName) {
        RajaUI.showLoading('Memuat riwayat setor agen...');
        const result = await API.get(`/agents/payments.php?agent_id=${agentId}`);
        RajaUI.hideLoading();

        if (!result.success) {
            RajaUI.error(result.message || 'Gagal memuat riwayat setor');
            return;
        }

        const payments = Array.isArray(result.data) ? result.data : [];
        const summary = result.summary || {};
        const totalVerified = Number(summary.total_verified || 0);
        const totalPending = Number(summary.total_pending || 0);
        const totalRejected = Number(summary.total_rejected || 0);
        const totalCount = Number(summary.total_count || 0);

        const historyHtml = payments.length > 0
            ? `
                <div style="max-height:420px;overflow:auto;border:1px solid #E5E7EB;border-radius:10px">
                    <table class="rp-table" style="font-size:0.8rem;min-width:920px">
                        <thead>
                            <tr>
                                <th>No</th>
                                <th>Tanggal</th>
                                <th>Paket</th>
                                <th>Jumlah</th>
                                <th>Metode</th>
                                <th>Status</th>
                                <th>Keterangan</th>
                                <th>Bukti TF</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${payments.map((p, idx) => `
                                <tr>
                                    <td>${idx + 1}</td>
                                    <td>${formatDate(p.created_at)}</td>
                                    <td>
                                        <div>${p.package_name || '-'}</div>
                                        <div style="font-size:0.72rem;color:#64748B">${p.member_count || 0} anggota / ${p.total_days || 0} hari</div>
                                    </td>
                                    <td>${formatRupiah(p.amount || 0)}</td>
                                    <td>
                                        <span style="display:inline-flex;align-items:center;padding:0.28rem 0.55rem;border-radius:999px;background:${p.payment_method === 'tunai' ? '#ECFDF5' : '#EFF6FF'};color:${p.payment_method === 'tunai' ? '#166534' : '#1D4ED8'};font-size:0.75rem;font-weight:700">
                                            ${p.payment_method === 'tunai' ? 'Tunai' : 'Transfer'}
                                        </span>
                                    </td>
                                    <td>${RajaUI.statusBadge(p.status)}</td>
                                    <td>${p.description || '-'}</td>
                                    <td>
                                        ${p.proof_photo
                                            ? `<a href="${p.proof_photo}" target="_blank" rel="noopener noreferrer" style="color:#1D4ED8;font-weight:700">Lihat</a>`
                                            : '-'}
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `
            : RajaUI.emptyState('Belum ada riwayat setor agen ini');

        RajaUI.modal({
            title: `Riwayat Setor - ${agentName}`,
            icon: 'info',
            size: 'xl',
            html: `
                <div style="text-align:left;font-size:0.875rem;color:#374151">
                    <div style="display:grid;grid-template-columns:repeat(4,minmax(150px,1fr));gap:0.6rem;margin-bottom:0.85rem">
                        <div style="padding:0.55rem 0.65rem;background:#ECFDF5;border:1px solid #BBF7D0;border-radius:10px">
                            <div style="font-size:0.72rem;color:#166534">Total Disetor (Verified)</div>
                            <div style="font-size:1rem;font-weight:800;color:#166534">${formatRupiah(totalVerified)}</div>
                        </div>
                        <div style="padding:0.55rem 0.65rem;background:#FEFCE8;border:1px solid #FDE68A;border-radius:10px">
                            <div style="font-size:0.72rem;color:#92400E">Pending Verifikasi</div>
                            <div style="font-size:1rem;font-weight:800;color:#92400E">${formatRupiah(totalPending)}</div>
                        </div>
                        <div style="padding:0.55rem 0.65rem;background:#FEF2F2;border:1px solid #FECACA;border-radius:10px">
                            <div style="font-size:0.72rem;color:#991B1B">Setor Ditolak</div>
                            <div style="font-size:1rem;font-weight:800;color:#991B1B">${formatRupiah(totalRejected)}</div>
                        </div>
                        <div style="padding:0.55rem 0.65rem;background:#EFF6FF;border:1px solid #BFDBFE;border-radius:10px">
                            <div style="font-size:0.72rem;color:#1D4ED8">Jumlah Transaksi</div>
                            <div style="font-size:1rem;font-weight:800;color:#1D4ED8">${totalCount} transaksi</div>
                        </div>
                    </div>
                    ${historyHtml}
                </div>
            `,
            confirmText: 'Tutup'
        });
    },

    async viewDetail(agentId) {
        RajaUI.showLoading('Memuat detail agen...');
        const result = await API.get(`/agents/detail.php?id=${agentId}`);
        RajaUI.hideLoading();

        if (!result.success) {
            RajaUI.error(result.message);
            return;
        }

        const a = result.data;
        let membersHtml = '';
        if (a.members && a.members.length > 0) {
            membersHtml = `
                <div style="max-height:360px;overflow-y:auto;margin-top:0.75rem;display:grid;gap:0.65rem">
                    ${a.members.map(m => `
                        <div style="padding:0.65rem 0.75rem;border:1px solid #E5E7EB;border-radius:10px;background:#F9FAFB">
                            <div style="display:flex;justify-content:space-between;gap:0.5rem;align-items:flex-start;margin-bottom:0.45rem">
                                <div>
                                    <div style="font-weight:700;color:#111827">${m.name}</div>
                                    <div style="font-size:0.78rem;color:#6B7280">${m.package_name || '-'} - ${m.status === 'active' ? 'Aktif' : 'Nonaktif'}</div>
                                </div>
                                <div style="font-size:0.8rem;font-weight:700;color:#16A34A">${formatRupiah(m.total_paid || 0)}</div>
                            </div>
                            <div style="font-size:0.76rem;color:#4B5563;margin-bottom:0.45rem">
                                Total Bayar: <strong>${formatRupiah(m.total_paid || 0)}</strong> - Hari Bayar: <strong>${m.paid_days || 0}/${m.target_days || 0}</strong>
                            </div>
                            <div style="font-size:0.75rem;font-weight:600;color:#374151;margin-bottom:0.35rem">Riwayat Pembayaran:</div>
                            ${m.payments && m.payments.length > 0 ? `
                                <div style="max-height:150px;overflow-y:auto">
                                    <table class="rp-table" style="font-size:0.76rem">
                                        <thead>
                                            <tr>
                                                <th>Tanggal</th>
                                                <th>Hari</th>
                                                <th>Jumlah</th>
                                                <th>Keterangan</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            ${m.payments.map(p => `
                                                <tr>
                                                    <td>${formatDate(p.payment_date)}</td>
                                                    <td>${p.day_count ?? 0}</td>
                                                    <td>${formatRupiah(p.amount || 0)}</td>
                                                    <td>${p.description || '-'}</td>
                                                </tr>
                                            `).join('')}
                                        </tbody>
                                    </table>
                                </div>
                            ` : '<div style="font-size:0.75rem;color:#9CA3AF">Belum ada riwayat pembayaran</div>'}
                        </div>
                    `).join('')}
                </div>
            `;
        } else {
            membersHtml = '<p style="color:#9CA3AF;font-size:0.85rem;margin-top:0.5rem">Belum ada anggota terdaftar</p>';
        }

        RajaUI.modal({
            title: a.name,
            icon: 'info',
            html: `
                <div style="text-align:left;font-size:0.875rem;color:#374151">
                    <div style="margin-bottom:0.75rem"><strong>Username:</strong> ${a.username}</div>
                    <div style="margin-bottom:0.75rem"><strong>No HP:</strong> ${a.phone || '-'}</div>
                    <div style="margin-bottom:0.75rem"><strong>Alamat:</strong> ${a.address || '-'}</div>
                    <div style="margin-bottom:0.45rem"><strong>Jumlah Anggota:</strong> ${a.member_count || 0} orang</div>
                    <div style="margin-bottom:0.75rem"><strong>Total Pembayaran Anggota:</strong> ${formatRupiah(a.total_member_payments || 0)}</div>
                    <div style="margin-bottom:0.5rem"><strong>Data Anggota & Riwayat Pembayaran:</strong></div>
                    ${membersHtml}
                </div>
            `,
            confirmText: 'Tutup'
        });
    }
};
