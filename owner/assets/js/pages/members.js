/**
 * Owner - Members Page (Data Anggota per Agen)
 */

window.OwnerPages = window.OwnerPages || {};
window.OwnerPages.members = {
    groups: [],
    filteredGroups: [],
    searchQuery: '',

    escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    async load() {
        const content = document.getElementById('pageContent');
        content.innerHTML = `
            <div class="animate-fade-in">
                <div class="data-card">
                    <div class="data-card-header" style="flex-wrap:wrap;gap:0.75rem">
                        <h3 class="data-card-title">Data Anggota per Agen</h3>
                        <button type="button" class="btn-primary btn-sm" id="btnPrintAllMembers">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px">
                                <polyline points="6 9 6 2 18 2 18 9"/>
                                <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>
                                <rect x="6" y="14" width="12" height="8"/>
                            </svg>
                            Cetak Semua (Per Agen)
                        </button>
                    </div>
                    <div class="filter-bar" style="justify-content:space-between">
                        <div class="rp-search-wrap">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            <input type="search" id="searchOwnerMembers" class="rp-search-input" placeholder="Cari anggota, agen, paket, atau status...">
                        </div>
                        <span id="ownerMembersSearchMeta" class="rp-search-meta"></span>
                    </div>
                    <div id="ownerMembersWrap" class="rp-grid-stack">
                        <p style="color:#9CA3AF;text-align:center;padding:1.3rem">Memuat data anggota...</p>
                    </div>
                </div>
            </div>
        `;

        this.searchQuery = '';
        document.getElementById('searchOwnerMembers').addEventListener('input', (e) => {
            this.searchQuery = e.target.value || '';
            this.renderGroups();
        });
        document.getElementById('btnPrintAllMembers').addEventListener('click', () => {
            this.printAllAgents();
        });

        await this.fetchData();
    },

    async fetchData() {
        const wrap = document.getElementById('ownerMembersWrap');
        if (!wrap) return;

        const result = await API.get('/agents/members-grouped.php');
        if (!result.success) {
            this.groups = [];
            wrap.innerHTML = RajaUI.emptyState(result.message || 'Gagal memuat data anggota');
            return;
        }

        this.groups = Array.isArray(result.data) ? result.data : [];
        this.renderGroups();
    },

    renderGroups() {
        const wrap = document.getElementById('ownerMembersWrap');
        const metaEl = document.getElementById('ownerMembersSearchMeta');
        if (!wrap) return;

        if (!this.groups.length) {
            if (metaEl) metaEl.textContent = '';
            wrap.innerHTML = RajaUI.emptyState('Belum ada data anggota');
            return;
        }

        const keyword = (this.searchQuery || '').trim().toLowerCase();
        const totalAllMembers = this.groups.reduce((sum, g) => sum + (Array.isArray(g.members) ? g.members.length : 0), 0);

        const filteredGroups = this.groups.map((group) => {
            const allMembers = Array.isArray(group.members) ? group.members : [];
            if (!keyword) return { ...group, members: allMembers };

            const agentMatched = String(group.agent_name || '').toLowerCase().includes(keyword);
            const matchedMembers = agentMatched
                ? allMembers
                : allMembers.filter((m) => {
                    const isUang = m.package_type === 'uang';
                    const paidDays = Number(m.paid_days || 0);
                    const targetDays = Number(m.target_days || 0);
                    const safePoint = Number(m.safe_point || 70);
                    const isLunas = targetDays > 0 && paidDays >= targetDays;
                    const safeLabel = isLunas
                        ? 'lunas'
                        : (isUang ? `paket uang potongan ${m.incomplete_cut_percent || 0}%` : (paidDays >= safePoint ? 'titik aman' : 'belum aman'));
                    const haystack = [m.name, m.region_name, m.package_name, safeLabel]
                        .filter(Boolean).join(' ').toLowerCase();
                    return haystack.includes(keyword);
                });

            if (!matchedMembers.length) return null;

            const recalcSummary = matchedMembers.reduce((acc, m) => {
                const isUang = m.package_type === 'uang';
                const paidDays = Number(m.paid_days || 0);
                const targetDays = Number(m.target_days || 0);
                const safePoint = Number(m.safe_point || 70);
                const dailyAmount = Number(m.daily_amount || 0);
                const totalPaid = Number(m.total_must_deposit || 0);
                const cutPct = Number(m.incomplete_cut_percent || 0);
                const cashbackAmount = Number(m.cashback_amount || 0);
                const isLunas = typeof m.is_lunas === 'boolean' ? m.is_lunas : (targetDays > 0 && paidDays >= targetDays);
                const isSafe = typeof m.is_safe === 'boolean' ? m.is_safe : (isUang ? isLunas : (paidDays >= safePoint));
                const safeExtraDays = (!isUang && !isLunas && isSafe) ? Math.max(0, paidDays - safePoint) : 0;
                const safeExtraAmount = isLunas
                    ? 0
                    : (isUang
                        ? Number(m.safe_extra_amount ?? Math.max(0, totalPaid - (totalPaid * cutPct / 100)))
                        : (isSafe ? Number(m.safe_extra_amount ?? (safeExtraDays * dailyAmount)) : 0));

                acc.member_count += 1;
                if (isLunas) {
                    acc.lunas_count += 1;
                    acc.total_lunas_cashback += cashbackAmount;
                }
                acc.total_paid += totalPaid;
                acc.total_deposited += Number(m.total_deposited || 0);
                acc.total_assets += Number(m.remaining_asset || 0);
                acc.total_safe_extra += safeExtraAmount;
                acc.total_payout += (isLunas ? cashbackAmount : safeExtraAmount);
                return acc;
            }, { member_count: 0, lunas_count: 0, total_paid: 0, total_deposited: 0, total_assets: 0, total_safe_extra: 0, total_lunas_cashback: 0, total_payout: 0 });

            return {
                ...group,
                members: matchedMembers,
                summary: recalcSummary
            };
        }).filter(Boolean);

        this.filteredGroups = filteredGroups;

        const totalShownMembers = filteredGroups.reduce((sum, g) => sum + g.members.length, 0);
        if (metaEl) {
            metaEl.textContent = keyword
                ? `Menampilkan ${totalShownMembers} dari ${totalAllMembers} anggota (${filteredGroups.length} agen)`
                : `Total ${totalAllMembers} anggota (${this.groups.length} agen)`;
        }

        if (!filteredGroups.length) {
            wrap.innerHTML = RajaUI.emptyState('Data anggota tidak ditemukan untuk kata kunci tersebut');
            return;
        }

        const groupHtml = filteredGroups.map((group) => {
            const members = Array.isArray(group.members) ? group.members : [];
            const summary = group.summary || {};

            const lunasCheckSvg = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
            const lunasBadgeHtml = `<span style="display:inline-flex;align-items:center;gap:0.25rem;padding:0.24rem 0.6rem;border-radius:999px;background:#16A34A;color:#FFFFFF;font-size:0.72rem;font-weight:800;box-shadow:0 2px 6px rgba(22,163,74,0.25)">${lunasCheckSvg} Lunas</span>`;

            const rows = members.length
                ? members.map((m, index) => {
                    const isUang = m.package_type === 'uang';
                    const paidDays = Number(m.paid_days || 0);
                    const targetDays = Number(m.target_days || 0);
                    const safePoint = Number(m.safe_point || 70);
                    const dailyAmount = Number(m.daily_amount || 0);
                    const totalPaid = Number(m.total_must_deposit || 0);
                    const cutPct = Number(m.incomplete_cut_percent || 0);
                    const cashbackAmount = Number(m.cashback_amount || 0);
                    const isLunas = typeof m.is_lunas === 'boolean' ? m.is_lunas : (targetDays > 0 && paidDays >= targetDays);
                    const isSafe = typeof m.is_safe === 'boolean' ? m.is_safe : (isUang ? isLunas : (paidDays >= safePoint));
                    const safeExtraDays = (!isUang && !isLunas && isSafe) ? Math.max(0, paidDays - safePoint) : 0;
                    const cutAmount = (isUang && !isLunas && totalPaid > 0)
                        ? Number(m.cut_amount ?? Math.round((totalPaid * cutPct / 100) * 100) / 100)
                        : 0;
                    const safeExtraAmount = isLunas
                        ? 0
                        : (isUang
                            ? Number(m.safe_extra_amount ?? Math.max(0, totalPaid - cutAmount))
                            : (isSafe ? Number(m.safe_extra_amount ?? (safeExtraDays * dailyAmount)) : 0));

                    const safeMoneyHtml = isLunas
                        ? `${lunasBadgeHtml}${cashbackAmount > 0 ? `<div style="font-size:0.71rem;color:#0F766E;font-weight:700;margin-top:0.2rem">Cashback ${formatRupiah(cashbackAmount)}</div>` : ''}`
                        : (isUang
                            ? (totalPaid > 0
                                ? `<div style="font-weight:800;color:#166534">${formatRupiah(safeExtraAmount)}</div><div style="font-size:0.71rem;color:#B45309">Potongan ${cutPct}% (-${formatRupiah(cutAmount)})</div>`
                                : '<span style="color:#9CA3AF">-</span>')
                            : (isSafe
                                ? (safeExtraDays > 0
                                    ? `<div style="font-weight:800;color:#166534">${formatRupiah(safeExtraAmount)}</div><div style="font-size:0.71rem;color:#64748B">${safeExtraDays} nomer &times; ${formatRupiah(dailyAmount)}</div>`
                                    : '<div style="font-weight:700;color:#475569">Rp 0</div><div style="font-size:0.71rem;color:#9CA3AF">Pas titik aman</div>')
                                : `<span style="color:#9CA3AF">-</span><div style="font-size:0.71rem;color:#9CA3AF">${paidDays}/${safePoint} hari</div>`));

                    const statusBadgeHtml = isLunas
                        ? lunasBadgeHtml
                        : (isUang
                            ? `<span style="display:inline-flex;align-items:center;padding:0.22rem 0.55rem;border-radius:999px;background:#FEF3C7;border:1px solid #FDE68A;color:#92400E;font-size:0.72rem;font-weight:800">Potongan ${cutPct}%</span>`
                            : `<span style="display:inline-flex;align-items:center;padding:0.22rem 0.55rem;border-radius:999px;background:${isSafe ? '#ECFDF5' : '#FEF2F2'};border:1px solid ${isSafe ? '#BBF7D0' : '#FECACA'};color:${isSafe ? '#166534' : '#B91C1C'};font-size:0.72rem;font-weight:800">${isSafe ? 'Titik Aman' : 'Belum Aman'}</span>`);

                    return `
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
                            ${targetDays > 0
                                ? `${Number(m.deposited_days || 0)}/${targetDays} hari`
                                : '-'}
                        </td>
                        <td>${safeMoneyHtml}</td>
                        <td>
                            <button type="button" class="btn-icon" style="width:auto;padding:0.35rem 0.62rem;border-radius:8px;background:#EFF6FF;color:#1D4ED8;font-size:0.76rem;font-weight:700" onclick="OwnerPages.members.showHistory(${m.member_id}, '${String(m.name || '').replace(/'/g, "\\'")}')">
                                ${m.history_count || 0} riwayat
                            </button>
                        </td>
                        <td>${statusBadgeHtml}</td>
                    </tr>
                `;
                }).join('')
                : `<tr><td colspan="11" style="text-align:center;color:#9CA3AF;padding:1rem">Belum ada anggota</td></tr>`;

            const groupTotals = members.reduce((acc, m) => {
                const isUang = m.package_type === 'uang';
                const paidDays = Number(m.paid_days || 0);
                const targetDays = Number(m.target_days || 0);
                const safePoint = Number(m.safe_point || 70);
                const dailyAmount = Number(m.daily_amount || 0);
                const totalPaid = Number(m.total_must_deposit || 0);
                const cutPct = Number(m.incomplete_cut_percent || 0);
                const cashbackAmount = Number(m.cashback_amount || 0);
                const isLunas = typeof m.is_lunas === 'boolean' ? m.is_lunas : (targetDays > 0 && paidDays >= targetDays);
                const isSafe = typeof m.is_safe === 'boolean' ? m.is_safe : (isUang ? isLunas : (paidDays >= safePoint));
                const safeExtraDays = (!isUang && !isLunas && isSafe) ? Math.max(0, paidDays - safePoint) : 0;
                const safeExtraAmount = isLunas
                    ? 0
                    : (isUang
                        ? Number(m.safe_extra_amount ?? Math.max(0, totalPaid - (totalPaid * cutPct / 100)))
                        : (isSafe ? Number(m.safe_extra_amount ?? (safeExtraDays * dailyAmount)) : 0));

                acc.totalPackage += Number(m.total_package || 0);
                acc.totalMustDeposit += totalPaid;
                acc.totalDeposited += Number(m.total_deposited || 0);
                acc.totalAssets += Number(m.remaining_asset || 0);
                acc.totalSafeExtra += safeExtraAmount;
                if (isLunas) {
                    acc.lunasCount += 1;
                    acc.totalLunasCashback += cashbackAmount;
                }
                acc.totalPayout += (isLunas ? cashbackAmount : safeExtraAmount);
                return acc;
            }, { totalPackage: 0, totalMustDeposit: 0, totalDeposited: 0, totalAssets: 0, totalSafeExtra: 0, totalLunasCashback: 0, totalPayout: 0, lunasCount: 0 });

            const totalSafeExtraDisplay = Number(summary.total_safe_extra ?? groupTotals.totalSafeExtra);
            const totalLunasCashbackDisplay = Number(summary.total_lunas_cashback ?? groupTotals.totalLunasCashback);
            const totalPayoutDisplay = Number(summary.total_payout ?? (totalSafeExtraDisplay + totalLunasCashbackDisplay));
            const lunasCountDisplay = Number(summary.lunas_count ?? groupTotals.lunasCount);

            return `
                <div class="rp-sub-card">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.8rem;flex-wrap:wrap;margin-bottom:0.7rem">
                        <div>
                            <div style="font-size:0.9rem;font-weight:900;color:#111827">${group.agent_name || '-'}</div>
                            <div style="font-size:0.74rem;color:#64748B">Nama Agen</div>
                        </div>
                        <div style="display:flex;gap:0.4rem;flex-wrap:wrap;align-items:center">
                            <span style="display:inline-flex;align-items:center;padding:0.24rem 0.52rem;border-radius:999px;border:1px solid #E2E8F0;background:#F8FAFC;font-size:0.72rem;font-weight:700;color:#475569">${summary.member_count || 0} anggota</span>
                            <span style="display:inline-flex;align-items:center;padding:0.24rem 0.52rem;border-radius:999px;border:1px solid #BBF7D0;background:#ECFDF5;font-size:0.72rem;font-weight:700;color:#166534">Sudah disetor ${formatRupiah(summary.total_deposited || 0)}</span>
                            <span style="display:inline-flex;align-items:center;padding:0.24rem 0.52rem;border-radius:999px;border:1px solid #FDE68A;background:#FFFBEB;font-size:0.72rem;font-weight:700;color:#92400E">Sisa aset ${formatRupiah(summary.total_assets || 0)}</span>
                            <span style="display:inline-flex;align-items:center;padding:0.24rem 0.56rem;border-radius:999px;border:1px solid #93C5FD;background:#EFF6FF;font-size:0.72rem;font-weight:800;color:#1E40AF">${totalLunasCashbackDisplay > 0 ? `Total Uang + Cashback ${formatRupiah(totalPayoutDisplay)}` : `Total Uang Titik Aman ${formatRupiah(totalSafeExtraDisplay)}`}</span>
                            ${totalLunasCashbackDisplay > 0 ? `<span style="display:inline-flex;align-items:center;padding:0.24rem 0.56rem;border-radius:999px;border:1px solid #99F6E4;background:#F0FDFA;font-size:0.72rem;font-weight:800;color:#0F766E">Total Cashback ${formatRupiah(totalLunasCashbackDisplay)}</span>` : ''}
                            ${lunasCountDisplay > 0 ? `<span style="display:inline-flex;align-items:center;gap:0.2rem;padding:0.24rem 0.52rem;border-radius:999px;background:#16A34A;color:#FFFFFF;font-size:0.72rem;font-weight:800">&#10003; ${lunasCountDisplay} Lunas</span>` : ''}
                            <button type="button" onclick="OwnerPages.members.printAgent(${Number(group.agent_id)})" style="display:inline-flex;align-items:center;gap:0.35rem;border:none;background:#1E3A8A;color:#FFFFFF;font-size:0.74rem;font-weight:700;padding:0.36rem 0.72rem;border-radius:8px;cursor:pointer">
                                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2">
                                    <polyline points="6 9 6 2 18 2 18 9"/>
                                    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>
                                    <rect x="6" y="14" width="12" height="8"/>
                                </svg>
                                Cetak
                            </button>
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
                                    <th>Uang Setelah Titik Aman</th>
                                    <th>Riwayat</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>${rows}</tbody>
                            ${members.length ? `
                            <tfoot>
                                <tr style="background:#F8FAFC;border-top:2px solid #E2E8F0">
                                    <td colspan="3" style="font-weight:800;color:#111827">Total (${members.length} anggota)</td>
                                    <td style="font-weight:800;color:#111827">${formatRupiah(groupTotals.totalPackage)}</td>
                                    <td style="font-weight:800;color:#0F172A">${formatRupiah(groupTotals.totalMustDeposit)}</td>
                                    <td style="font-weight:800;color:#166534">${formatRupiah(groupTotals.totalDeposited)}</td>
                                    <td style="font-weight:800;color:#B45309">${formatRupiah(groupTotals.totalAssets)}</td>
                                    <td style="color:#9CA3AF">-</td>
                                    <td>
                                        <div style="font-weight:900;color:#1E40AF">${formatRupiah(totalPayoutDisplay)}</div>
                                        ${totalLunasCashbackDisplay > 0
                                            ? `<div style="font-size:0.69rem;color:#64748B;font-weight:600">Titik aman: ${formatRupiah(totalSafeExtraDisplay)}</div><div style="font-size:0.69rem;color:#0F766E;font-weight:700">Cashback: ${formatRupiah(totalLunasCashbackDisplay)}</div>`
                                            : (lunasCountDisplay > 0 ? `<div style="font-size:0.7rem;color:#166534;font-weight:700">Di luar ${lunasCountDisplay} lunas</div>` : '')}
                                    </td>
                                    <td style="color:#9CA3AF">-</td>
                                    <td style="color:#9CA3AF">${lunasCountDisplay > 0 ? `<span style="font-size:0.72rem;font-weight:800;color:#166534">${lunasCountDisplay} Lunas</span>` : '-'}</td>
                                </tr>
                            </tfoot>` : ''}
                        </table>
                    </div>
                </div>
            `;
        }).join('');
        wrap.innerHTML = groupHtml;
    },

    async printAgent(agentId) {
        const list = (this.filteredGroups && this.filteredGroups.length ? this.filteredGroups : this.groups) || [];
        const group = list.find((g) => Number(g.agent_id) === Number(agentId));
        if (!group) {
            RajaUI.error('Data agen tidak ditemukan untuk dicetak');
            return;
        }
        await this.printGroups([group]);
    },

    async printAllAgents() {
        const list = (this.filteredGroups && this.filteredGroups.length ? this.filteredGroups : this.groups) || [];
        if (!list.length) {
            RajaUI.warning('Belum ada data anggota yang bisa dicetak');
            return;
        }
        await this.printGroups(list);
    },

    async printGroups(groupsToPrint) {
        let businessName = 'Raja Parcel';
        let businessAddress = '';
        let businessPhone = '';
        try {
            const settings = (typeof RajaBranding !== 'undefined' && typeof RajaBranding.getSettings === 'function')
                ? await RajaBranding.getSettings()
                : {};
            if (settings?.business_name) businessName = settings.business_name;
            if (settings?.address) businessAddress = settings.address;
            if (settings?.phone) businessPhone = settings.phone;
        } catch (ignored) {
        }

        const printedAt = new Date().toLocaleString('id-ID', {
            day: '2-digit',
            month: 'long',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });

        const pagesHtml = groupsToPrint.map((group, groupIdx) => {
            const members = Array.isArray(group.members) ? group.members : [];
            const totals = members.reduce((acc, m) => {
                const isUang = m.package_type === 'uang';
                const paidDays = Number(m.paid_days || 0);
                const targetDays = Number(m.target_days || 0);
                const safePoint = Number(m.safe_point || 70);
                const dailyAmount = Number(m.daily_amount || 0);
                const totalPaid = Number(m.total_must_deposit || 0);
                const cutPct = Number(m.incomplete_cut_percent || 0);
                const cashbackAmount = Number(m.cashback_amount || 0);
                const isLunas = typeof m.is_lunas === 'boolean' ? m.is_lunas : (targetDays > 0 && paidDays >= targetDays);
                const isSafe = typeof m.is_safe === 'boolean' ? m.is_safe : (isUang ? isLunas : (paidDays >= safePoint));
                const safeExtraDays = (!isUang && !isLunas && isSafe) ? Math.max(0, paidDays - safePoint) : 0;
                const safeExtraAmount = isLunas
                    ? 0
                    : (isUang
                        ? Number(m.safe_extra_amount ?? Math.max(0, totalPaid - (totalPaid * cutPct / 100)))
                        : (isSafe ? Number(m.safe_extra_amount ?? (safeExtraDays * dailyAmount)) : 0));

                acc.totalPackage += Number(m.total_package || 0);
                acc.totalMustDeposit += totalPaid;
                acc.totalDeposited += Number(m.total_deposited || 0);
                acc.totalRemaining += Number(m.remaining_asset || 0);
                acc.totalSafeExtra += safeExtraAmount;
                if (isLunas) {
                    acc.lunasCount += 1;
                    acc.totalLunasCashback += cashbackAmount;
                }
                acc.totalPayout += (isLunas ? cashbackAmount : safeExtraAmount);
                return acc;
            }, {
                totalPackage: 0,
                totalMustDeposit: 0,
                totalDeposited: 0,
                totalRemaining: 0,
                totalSafeExtra: 0,
                totalLunasCashback: 0,
                totalPayout: 0,
                lunasCount: 0
            });

            const rowsHtml = members.length
                ? members.map((m, idx) => {
                    const isUang = m.package_type === 'uang';
                    const paidDays = Number(m.paid_days || 0);
                    const targetDays = Number(m.target_days || 0);
                    const safePoint = Number(m.safe_point || 70);
                    const dailyAmount = Number(m.daily_amount || 0);
                    const totalPaid = Number(m.total_must_deposit || 0);
                    const cutPct = Number(m.incomplete_cut_percent || 0);
                    const cashbackAmount = Number(m.cashback_amount || 0);
                    const isLunas = typeof m.is_lunas === 'boolean' ? m.is_lunas : (targetDays > 0 && paidDays >= targetDays);
                    const isSafe = typeof m.is_safe === 'boolean' ? m.is_safe : (isUang ? isLunas : (paidDays >= safePoint));
                    const safeExtraDays = (!isUang && !isLunas && isSafe) ? Math.max(0, paidDays - safePoint) : 0;
                    const cutAmount = (isUang && !isLunas && totalPaid > 0)
                        ? Number(m.cut_amount ?? Math.round((totalPaid * cutPct / 100) * 100) / 100)
                        : 0;
                    const safeExtraAmount = isLunas
                        ? 0
                        : (isUang
                            ? Number(m.safe_extra_amount ?? Math.max(0, totalPaid - cutAmount))
                            : (isSafe ? Number(m.safe_extra_amount ?? (safeExtraDays * dailyAmount)) : 0));

                    const safeMoneyCell = isLunas
                        ? `<span class="badge badge-lunas">&#10003; Lunas</span>${cashbackAmount > 0 ? `<div class="sub">Cashback ${formatRupiah(cashbackAmount)}</div>` : ''}`
                        : (isUang
                            ? (totalPaid > 0
                                ? `<div class="bold green">${formatRupiah(safeExtraAmount)}</div><div class="sub">Potongan ${cutPct}% (-${formatRupiah(cutAmount)})</div>`
                                : '<span class="muted">-</span>')
                            : (isSafe
                                ? (safeExtraDays > 0
                                    ? `<div class="bold green">${formatRupiah(safeExtraAmount)}</div><div class="sub">${safeExtraDays} nomer &times; ${formatRupiah(dailyAmount)}</div>`
                                    : '<div class="bold">Rp 0</div><div class="sub">Pas titik aman</div>')
                                : `<span class="muted">-</span><div class="sub">${paidDays}/${safePoint} hari</div>`));

                    const statusCell = isLunas
                        ? '<span class="badge badge-lunas">&#10003; Lunas</span>'
                        : (isUang
                            ? `<span class="badge badge-uang">Potongan ${cutPct}%</span>`
                            : (isSafe
                                ? '<span class="badge badge-safe">Titik Aman</span>'
                                : '<span class="badge badge-danger">Belum Aman</span>'));

                    return `
                        <tr>
                            <td class="center">${idx + 1}</td>
                            <td class="bold">${this.escapeHtml(m.name || '-')}</td>
                            <td>${this.escapeHtml(m.region_name || '-')}</td>
                            <td>
                                <div class="bold">${formatRupiah(m.total_package || 0)}</div>
                                <div class="sub">${this.escapeHtml(m.package_name || '-')}</div>
                            </td>
                            <td class="right bold">${formatRupiah(m.total_must_deposit || 0)}</td>
                            <td class="right bold green">${formatRupiah(m.total_deposited || 0)}</td>
                            <td class="right bold amber">${formatRupiah(m.remaining_asset || 0)}</td>
                            <td class="center bold blue">${targetDays > 0 ? `${Number(m.deposited_days || 0)}/${targetDays} hari` : '-'}</td>
                            <td class="right">${safeMoneyCell}</td>
                            <td class="center">${statusCell}</td>
                        </tr>
                    `;
                }).join('')
                : '<tr><td colspan="10" class="center muted" style="padding:14px">Belum ada anggota</td></tr>';

            const pageBreakClass = groupIdx < groupsToPrint.length - 1 ? ' page-break' : '';

            return `
                <section class="print-section${pageBreakClass}">
                    <div class="report-header">
                        <div>
                            <h1>${this.escapeHtml(businessName)}</h1>
                            <div class="report-subtitle">Laporan Data Anggota per Agen</div>
                            ${businessAddress || businessPhone ? `<div class="report-meta">${this.escapeHtml([businessAddress, businessPhone].filter(Boolean).join(' • '))}</div>` : ''}
                        </div>
                        <div class="report-right">
                            <div class="agent-box">
                                <span class="agent-label">Nama Agen</span>
                                <strong class="agent-name">${this.escapeHtml(group.agent_name || '-')}</strong>
                            </div>
                            <div class="report-meta">Dicetak: ${this.escapeHtml(printedAt)}</div>
                        </div>
                    </div>

                    <div class="summary-strip">
                        <div class="summary-pill"><span>Jumlah Anggota:</span> <strong>${members.length} orang</strong></div>
                        <div class="summary-pill"><span>Total Harus Disetor:</span> <strong>${formatRupiah(totals.totalMustDeposit)}</strong></div>
                        <div class="summary-pill green-bg"><span>Sudah Disetor:</span> <strong>${formatRupiah(totals.totalDeposited)}</strong></div>
                        <div class="summary-pill amber-bg"><span>Sisa Aset:</span> <strong>${formatRupiah(totals.totalRemaining)}</strong></div>
                        <div class="summary-pill blue-bg"><span>${totals.totalLunasCashback > 0 ? 'Total Uang + Cashback:' : 'Total Uang Titik Aman:'}</span> <strong>${formatRupiah(totals.totalPayout)}</strong></div>
                        ${totals.totalLunasCashback > 0 ? `<div class="summary-pill green-bg"><span>Total Cashback Lunas:</span> <strong>${formatRupiah(totals.totalLunasCashback)}</strong></div>` : ''}
                    </div>

                    <table>
                        <thead>
                            <tr>
                                <th class="center" style="width:36px">No</th>
                                <th>Nama Anggota</th>
                                <th>Wilayah</th>
                                <th>Total Paket</th>
                                <th class="right">Total Harus Disetor</th>
                                <th class="right">Sudah Setor</th>
                                <th class="right">Sisa Aset</th>
                                <th class="center">Progress Setoran</th>
                                <th class="right">Uang Setelah Titik Aman</th>
                                <th class="center">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rowsHtml}
                        </tbody>
                        <tfoot>
                            <tr>
                                <td colspan="3" class="bold right">Total (${members.length} anggota)</td>
                                <td class="bold">${formatRupiah(totals.totalPackage)}</td>
                                <td class="right bold">${formatRupiah(totals.totalMustDeposit)}</td>
                                <td class="right bold green">${formatRupiah(totals.totalDeposited)}</td>
                                <td class="right bold amber">${formatRupiah(totals.totalRemaining)}</td>
                                <td class="center">-</td>
                                <td class="right bold green">
                                    ${formatRupiah(totals.totalPayout)}
                                    ${totals.totalLunasCashback > 0
                                        ? `<div class="sub">Titik aman: ${formatRupiah(totals.totalSafeExtra)} &bull; Cashback: ${formatRupiah(totals.totalLunasCashback)}</div>`
                                        : (totals.lunasCount > 0 ? `<div class="sub">Di luar ${totals.lunasCount} lunas</div>` : '')}
                                </td>
                                <td class="center">${totals.lunasCount > 0 ? `<span class="badge badge-lunas">&#10003; ${totals.lunasCount} Lunas</span>` : '-'}</td>
                            </tr>
                        </tfoot>
                    </table>
                </section>
            `;
        }).join('');

        const printHtml = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<title>Cetak Data Anggota - ${this.escapeHtml(businessName)}</title>
<style>
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; }
    body { margin: 0; color: #111827; background: #FFFFFF; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .print-section { width: 100%; }
    .page-break { page-break-after: always; break-after: page; }
    .report-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 2px solid #DC2626; padding-bottom: 10px; margin-bottom: 12px; }
    .report-header h1 { margin: 0; font-size: 18px; color: #B91C1C; }
    .report-subtitle { font-size: 13px; font-weight: 700; color: #1F2937; margin-top: 2px; }
    .report-meta { font-size: 10px; color: #6B7280; margin-top: 3px; }
    .report-right { text-align: right; }
    .agent-box { display: inline-block; background: #FEF2F2; border: 1px solid #FECACA; border-radius: 8px; padding: 5px 10px; margin-bottom: 4px; }
    .agent-label { display: block; font-size: 9px; text-transform: uppercase; color: #991B1B; }
    .agent-name { font-size: 14px; color: #111827; }
    .summary-strip { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
    .summary-pill { border: 1px solid #E2E8F0; background: #F8FAFC; border-radius: 6px; padding: 5px 10px; font-size: 11px; color: #334155; }
    .summary-pill.green-bg { border-color: #BBF7D0; background: #ECFDF5; color: #166534; }
    .summary-pill.amber-bg { border-color: #FDE68A; background: #FFFBEB; color: #92400E; }
    .summary-pill.blue-bg { border-color: #93C5FD; background: #EFF6FF; color: #1E40AF; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #D1D5DB; padding: 6px 7px; vertical-align: middle; }
    thead th { background: #1F2937; color: #FFFFFF; font-size: 10px; text-transform: uppercase; letter-spacing: 0.03em; text-align: left; }
    tbody tr:nth-child(even) { background: #F9FAFB; }
    tfoot td { background: #F1F5F9; font-size: 11px; border-top: 2px solid #94A3B8; }
    .center { text-align: center; }
    .right { text-align: right; }
    .bold { font-weight: 700; }
    .sub { font-size: 9.5px; color: #6B7280; margin-top: 1px; }
    .green { color: #166534; }
    .amber { color: #B45309; }
    .blue { color: #1E3A8A; }
    .muted { color: #9CA3AF; }
    .badge { display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 10px; font-weight: 700; white-space: nowrap; }
    .badge-lunas { background: #16A34A; color: #FFFFFF; }
    .badge-safe { background: #ECFDF5; color: #166534; border: 1px solid #BBF7D0; }
    .badge-uang { background: #FEF3C7; color: #92400E; border: 1px solid #FDE68A; }
    .badge-danger { background: #FEF2F2; color: #B91C1C; border: 1px solid #FECACA; }
</style>
</head>
<body>${pagesHtml}</body>
</html>`;

        const existingFrame = document.getElementById('rp-print-frame');
        if (existingFrame) existingFrame.remove();

        const iframe = document.createElement('iframe');
        iframe.id = 'rp-print-frame';
        iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
        document.body.appendChild(iframe);

        const doc = iframe.contentWindow.document;
        doc.open();
        doc.write(printHtml);
        doc.close();

        setTimeout(() => {
            try {
                iframe.contentWindow.focus();
                iframe.contentWindow.print();
            } catch (err) {
                RajaUI.error('Gagal membuka dialog cetak browser');
            }
            setTimeout(() => {
                iframe.remove();
            }, 2000);
        }, 250);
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
