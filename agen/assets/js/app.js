/**
 * Raja Parcel - Agen Panel Main App
 * All pages embedded for mobile performance
 */

(function() {
    'use strict';

    // Auth guard
    if (!API.isLoggedIn() || API.getUser()?.role !== 'agen') {
        window.location.href = API.path('/agen/login.html');
        return;
    }

    const user = API.getUser();
    document.getElementById('headerName').textContent = user.name || 'Agen';
    if (user.photo) {
        document.getElementById('headerAvatar').innerHTML = `<img src="${user.photo}" alt="Avatar">`;
    }

    // Sync background Web Push subscription automatically
    RajaUI.initWebPush({ prompt: false });
    const requestPermissionOnce = () => RajaUI.initWebPush({ prompt: true });
    window.addEventListener('click', requestPermissionOnce, { once: true });
    window.addEventListener('touchstart', requestPermissionOnce, { once: true });

    // Navigation
    window.navigateAgent = function(page) {
        window.location.hash = page;
    };

    function handleHash() {
        const hash = window.location.hash.replace('#', '') || 'dashboard';
        const normalizedPage = hash === 'portfolio' ? 'packages' : hash;
        const page = AgenPages[normalizedPage] ? normalizedPage : 'dashboard';
        const activeNavPage = ['depositReceived', 'depositPending', 'depositRejected'].includes(page)
            ? 'deposit'
            : page;
        
        // Update bottom nav
        document.querySelectorAll('.bnav-item').forEach(el => el.classList.remove('active'));
        const active = document.querySelector(`.bnav-item[data-page="${activeNavPage}"]`);
        if (active) active.classList.add('active');

        // Load page
        AgenPages[page].load();
    }

    window.addEventListener('hashchange', handleHash);
    setTimeout(handleHash, 100);
})();

// ============================================
// AGEN PAGES
// ============================================
const AgenPages = {
    // ==========================================
    // DASHBOARD
    // ==========================================
    dashboard: {
        membersCache: [],
        packagesCache: [],
        resellersCache: [],
        activeTab: 'all', // 'all' | 'direct' | 'reseller'
        selectedReseller: '',
        searchQuery: '',

        attachResellerDatalist(modalEl, resellers = []) {
            if (!modalEl) return;
            const input = modalEl.querySelector('input[name="reseller_name"]');
            if (!input) return;
            const listId = 'rpResellerOptionsList';
            let datalist = modalEl.querySelector(`#${listId}`);
            if (!datalist) {
                datalist = document.createElement('datalist');
                datalist.id = listId;
                modalEl.appendChild(datalist);
            }
            const uniqueResellers = Array.from(new Set(
                (resellers || []).map(r => String(r || '').trim()).filter(Boolean)
            ));
            datalist.innerHTML = uniqueResellers
                .map(name => `<option value="${name.replace(/"/g, '&quot;')}"></option>`)
                .join('');
            input.setAttribute('list', listId);
        },

        openMemberEdit(memberId) {
            AgenPages.members.members = Array.isArray(this.membersCache) ? this.membersCache : [];
            AgenPages.members.packages = Array.isArray(this.packagesCache) ? this.packagesCache : [];
            AgenPages.members.resellers = Array.isArray(this.resellersCache) ? this.resellersCache : [];
            AgenPages.members.showForm(memberId);
        },

        deleteMember(memberId) {
            const id = Number(memberId || 0);
            if (id <= 0) {
                RajaUI.error('ID anggota tidak valid');
                return;
            }

            const targetMember = (this.membersCache || []).find((item) => Number(item.id) === id);
            const memberName = targetMember?.name || 'anggota ini';

            RajaUI.confirm(
                `Yakin ingin menghapus ${memberName}? Tindakan ini permanen, termasuk riwayat pembayaran anggota.`,
                async () => {
                    const result = await API.post('/members/delete.php', { id });
                    if (!result.success) {
                        RajaUI.error(result.message || 'Gagal menghapus anggota');
                        return;
                    }

                    RajaUI.toast(result.message || 'Anggota berhasil dihapus', 'success');
                    this.load();
                },
                'Hapus Anggota'
            );
        },

        showAddMemberForm(packages = [], options = {}) {
            const isResellerMode = !!options.resellerOnly;
            const defaultReseller = String(options.defaultReseller || '').trim();
            const packageOptions = (packages || []).map((pkg) => ({
                value: pkg.id,
                label: `${pkg.name} (${formatRupiah(pkg.price || 0)})`
            }));

            if (packageOptions.length === 0) {
                RajaUI.warning('Belum ada paket aktif. Hubungi owner untuk menyiapkan paket dulu.');
                return;
            }

            const modal = RajaUI.formModal({
                title: isResellerMode ? 'Tambah Anggota Reseller' : 'Tambah Anggota',
                submitText: isResellerMode ? 'Simpan Anggota Reseller' : 'Simpan Anggota',
                fields: [
                    {
                        name: 'reseller_name',
                        label: isResellerMode ? 'Nama Reseller' : 'Nama Reseller (Opsional)',
                        type: 'text',
                        value: defaultReseller,
                        required: isResellerMode,
                        placeholder: isResellerMode ? 'Masukkan nama reseller' : 'Kosongkan jika anggota langsung'
                    },
                    { name: 'name', label: 'Nama', type: 'text', required: true, placeholder: 'Nama anggota' },
                    { name: 'phone', label: 'No HP', type: 'text', required: true, placeholder: '08xxxxxxxxxx' },
                    { name: 'package_id', label: 'Jenis Paket', type: 'select', required: true, options: packageOptions }
                ],
                onSubmit: async (data, btn) => {
                    const payload = {
                        name: String(data.name || '').trim(),
                        reseller_name: String(data.reseller_name || '').trim(),
                        phone: String(data.phone || '').trim(),
                        package_id: parseInt(data.package_id || '0', 10)
                    };

                    if (isResellerMode && !payload.reseller_name) {
                        RajaUI.error('Nama reseller wajib diisi');
                        return false;
                    }

                    if (!payload.name || !payload.phone || payload.package_id <= 0) {
                        RajaUI.error('Nama, No HP, dan Jenis Paket wajib diisi');
                        return false;
                    }

                    const result = await API.post('/members/create.php', payload, btn);
                    if (!result.success) {
                        RajaUI.error(result.message || 'Gagal menambah anggota');
                        return false;
                    }

                    RajaUI.toast(result.message || 'Anggota berhasil ditambahkan', 'success');
                    this.load();
                }
            });

            this.attachResellerDatalist(modal?.element, this.resellersCache);
        },

        renderResellerFilterBar() {
            const wrap = document.getElementById('homeResellerFilterWrap');
            if (!wrap) return;

            if (this.activeTab !== 'reseller') {
                wrap.style.display = 'none';
                wrap.innerHTML = '';
                return;
            }

            const resellers = Array.isArray(this.resellersCache) ? this.resellersCache : [];
            if (this.selectedReseller && !resellers.includes(this.selectedReseller)) {
                this.selectedReseller = '';
            }

            const optionsHtml = resellers.map((r) => {
                const count = (this.membersCache || []).filter(m => String(m.reseller_name || '').trim() === r).length;
                return `<option value="${r.replace(/"/g, '&quot;')}" ${this.selectedReseller === r ? 'selected' : ''}>${r} (${count} anggota)</option>`;
            }).join('');

            wrap.style.display = 'flex';
            wrap.innerHTML = `
                <select id="selectHomeResellerFilter" class="agen-form-input" style="flex:1;min-width:180px;padding:0.55rem 0.85rem;min-height:40px;font-size:0.84rem">
                    <option value="">Semua Reseller (${resellers.length})</option>
                    ${optionsHtml}
                </select>
                <button type="button" id="btnAddResellerMember" class="agen-btn agen-btn-primary" style="width:auto;min-height:40px;padding:0.5rem 0.85rem;font-size:0.8rem;white-space:nowrap">
                    + Anggota Reseller
                </button>
            `;

            const selectEl = document.getElementById('selectHomeResellerFilter');
            if (selectEl) {
                selectEl.addEventListener('change', (e) => {
                    this.selectedReseller = e.target.value || '';
                    this.renderTableRows();
                });
            }

            const addResellerBtn = document.getElementById('btnAddResellerMember');
            if (addResellerBtn) {
                addResellerBtn.addEventListener('click', () => {
                    this.showAddMemberForm(this.packagesCache, {
                        resellerOnly: true,
                        defaultReseller: this.selectedReseller
                    });
                });
            }
        },

        renderTableRows() {
            const tbody = document.getElementById('homeMembersBody');
            const metaEl = document.getElementById('homeMembersSearchMeta');
            const titleEl = document.getElementById('homeMembersSectionTitle');
            if (!tbody) return;

            if (titleEl) {
                titleEl.textContent = this.activeTab === 'reseller'
                    ? 'Data Anggota Reseller'
                    : (this.activeTab === 'direct' ? 'Data Anggota Langsung' : 'Data Anggota Agen');
            }

            const allMembers = (Array.isArray(this.membersCache) ? [...this.membersCache] : []).sort((a, b) =>
                String(a.name || '').trim().localeCompare(String(b.name || '').trim(), 'id', { sensitivity: 'base' })
            );

            let scopedMembers = allMembers;
            if (this.activeTab === 'reseller') {
                scopedMembers = allMembers.filter((m) => String(m.reseller_name || '').trim() !== '');
                if (this.selectedReseller) {
                    scopedMembers = scopedMembers.filter((m) => String(m.reseller_name || '').trim() === this.selectedReseller);
                }
            } else if (this.activeTab === 'direct') {
                scopedMembers = allMembers.filter((m) => String(m.reseller_name || '').trim() === '');
            }

            if (!scopedMembers.length) {
                const tfootEl = document.getElementById('homeMembersFoot');
                if (tfootEl) tfootEl.innerHTML = '';
                if (metaEl) metaEl.textContent = '0 anggota';
                const emptyMsg = this.activeTab === 'reseller'
                    ? 'Belum ada data anggota reseller. Klik "+ Anggota Reseller" untuk menambah.'
                    : 'Belum ada data anggota.';
                tbody.innerHTML = `<tr><td colspan="10" style="padding:1rem;text-align:center;color:#9CA3AF">${emptyMsg}</td></tr>`;
                return;
            }

            const keyword = (this.searchQuery || '').trim().toLowerCase();
            const filtered = keyword
                ? scopedMembers.filter((member) => {
                    const paidDays = Number(member.paid_days || 0);
                    const targetDays = Number(member.target_days || 0);
                    const safePoint = Number(member.package_safe_point || 70);
                    const isUang = (member.package_type || 'barang') === 'uang';
                    const cutPct = Number(member.package_cut_percent || 0);
                    const isLunas = targetDays > 0 && paidDays >= targetDays;
                    const safeText = isLunas
                        ? 'lunas'
                        : (isUang ? `paket uang potongan ${cutPct}%` : (paidDays >= safePoint ? 'aman' : 'belum aman'));
                    const haystack = [member.name, member.reseller_name, member.package_name, member.phone, safeText]
                        .filter(Boolean).join(' ').toLowerCase();
                    return haystack.includes(keyword);
                })
                : scopedMembers;

            if (metaEl) {
                metaEl.textContent = keyword
                    ? `Menampilkan ${filtered.length} dari ${scopedMembers.length} anggota`
                    : `Total ${scopedMembers.length} anggota`;
            }

            if (!filtered.length) {
                const tfootEl = document.getElementById('homeMembersFoot');
                if (tfootEl) tfootEl.innerHTML = '';
                tbody.innerHTML = `<tr><td colspan="10" style="padding:1rem;text-align:center;color:#9CA3AF">Anggota tidak ditemukan untuk kata kunci tersebut.</td></tr>`;
                return;
            }

            let sumTargetTotal = 0;
            let sumRemaining = 0;
            let sumSafeExtra = 0;
            let sumLunasCashback = 0;
            let sumLunasCount = 0;

            tbody.innerHTML = filtered.map((member, index) => {
                const targetTotal = Number(member.target_total || 0);
                const totalPaid = Number(member.total_paid || 0);
                const remainingAmount = Number(member.remaining_amount || Math.max(0, targetTotal - totalPaid));
                const paidDays = Number(member.paid_days || 0);
                const targetDays = Number(member.target_days || 0);
                const safePoint = Number(member.package_safe_point || 70);
                const dailyAmount = Number(member.daily_amount || 0);
                const isUang = (member.package_type || 'barang') === 'uang';
                const cutPct = Number(member.package_cut_percent || 0);
                const cashbackAmount = Number(member.package_cashback_amount || 0);
                const isLunas = typeof member.is_lunas === 'boolean' ? member.is_lunas : (targetDays > 0 && paidDays >= targetDays);
                const isSafe = typeof member.is_safe === 'boolean' ? member.is_safe : (isUang ? totalPaid > 0 : paidDays >= safePoint);
                const safeExtraDays = (!isUang && !isLunas && isSafe) ? Math.max(0, paidDays - safePoint) : 0;
                const cutAmount = (isUang && !isLunas && totalPaid > 0)
                    ? Number(member.cut_amount ?? Math.round((totalPaid * cutPct / 100) * 100) / 100)
                    : 0;
                const safeExtraAmount = isLunas
                    ? 0
                    : (isUang
                        ? (totalPaid > 0 ? Number(member.safe_extra_amount ?? Math.max(0, totalPaid - cutAmount)) : 0)
                        : (isSafe ? Number(member.safe_extra_amount ?? (safeExtraDays * dailyAmount)) : 0));

                sumTargetTotal += targetTotal;
                sumRemaining += remainingAmount;
                sumSafeExtra += safeExtraAmount;
                if (isLunas) {
                    sumLunasCount += 1;
                    sumLunasCashback += cashbackAmount;
                }

                const lunasCheckSvg = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
                const lunasBadge = `<span style="display:inline-flex;align-items:center;gap:0.25rem;padding:0.24rem 0.6rem;border-radius:999px;background:#16A34A;color:#FFFFFF;font-size:0.72rem;font-weight:800;box-shadow:0 2px 6px rgba(22,163,74,0.25)">${lunasCheckSvg} Lunas</span>`;

                const safeMoneyCell = isLunas
                    ? `${lunasBadge}${cashbackAmount > 0 ? `<div style="font-size:0.69rem;color:#0F766E;font-weight:700;margin-top:0.2rem">Cashback ${formatRupiah(cashbackAmount)}</div>` : ''}`
                    : (isUang
                        ? (totalPaid > 0
                            ? `<div style="font-weight:800;color:#166534">${formatRupiah(safeExtraAmount)}</div><div style="font-size:0.69rem;color:#B45309">Potongan ${cutPct}% (-${formatRupiah(cutAmount)})</div>`
                            : '<span style="color:#9CA3AF">-</span>')
                        : (isSafe
                            ? (safeExtraDays > 0
                                ? `<div style="font-weight:800;color:#166534">${formatRupiah(safeExtraAmount)}</div><div style="font-size:0.69rem;color:#64748B">${safeExtraDays} nomer &times; ${formatRupiah(dailyAmount)}</div>`
                                : '<div style="font-weight:700;color:#475569">Rp 0</div><div style="font-size:0.69rem;color:#9CA3AF">Pas titik aman</div>')
                            : '<span style="color:#9CA3AF">-</span>'));

                const safeStatusBadge = isLunas
                    ? lunasBadge
                    : (isUang
                        ? `<span style="display:inline-flex;align-items:center;padding:0.22rem 0.5rem;border-radius:999px;background:#FEF3C7;border:1px solid #FDE68A;color:#92400E;font-size:0.7rem;font-weight:800">Potongan ${cutPct}%</span>`
                        : (isSafe
                            ? '<span style="display:inline-flex;align-items:center;padding:0.22rem 0.5rem;border-radius:999px;background:#ECFDF5;border:1px solid #BBF7D0;color:#166534;font-size:0.7rem;font-weight:800">Aman</span>'
                            : '<span style="display:inline-flex;align-items:center;padding:0.22rem 0.5rem;border-radius:999px;background:#FEF2F2;border:1px solid #FECACA;color:#B91C1C;font-size:0.7rem;font-weight:800">Belum Aman</span>'));
                const progressText = isUang
                    ? `${paidDays}/${targetDays} hari (pot. ${cutPct}%)`
                    : `${paidDays}/${targetDays} hari (aman: ${safePoint})`;
                const resellerText = String(member.reseller_name || '').trim();
                const resellerBadge = resellerText
                    ? `<span style="display:inline-flex;align-items:center;padding:0.2rem 0.55rem;border-radius:999px;background:#EEF2FF;border:1px solid #C7D2FE;color:#3730A3;font-size:0.71rem;font-weight:700">${resellerText}</span>`
                    : '<span style="color:#9CA3AF">-</span>';
                return `
                    <tr>
                        <td style="padding:0.6rem 0.5rem;border-bottom:1px solid #F1F5F9;text-align:center">${index + 1}</td>
                        <td style="padding:0.6rem 0.5rem;border-bottom:1px solid #F1F5F9;font-weight:700;color:#111827">${member.name || '-'}</td>
                        <td style="padding:0.6rem 0.5rem;border-bottom:1px solid #F1F5F9">${resellerBadge}</td>
                        <td style="padding:0.6rem 0.5rem;border-bottom:1px solid #F1F5F9">${member.package_name || '-'}</td>
                        <td style="padding:0.6rem 0.5rem;border-bottom:1px solid #F1F5F9;color:#1E3A8A;font-weight:700">${progressText}</td>
                        <td style="padding:0.6rem 0.5rem;border-bottom:1px solid #F1F5F9">${safeMoneyCell}</td>
                        <td style="padding:0.6rem 0.5rem;border-bottom:1px solid #F1F5F9;font-weight:700;color:#1E3A8A">${formatRupiah(targetTotal)}</td>
                        <td style="padding:0.6rem 0.5rem;border-bottom:1px solid #F1F5F9;font-weight:700;color:#B91C1C">${formatRupiah(remainingAmount)}</td>
                        <td style="padding:0.6rem 0.5rem;border-bottom:1px solid #F1F5F9">
                            ${safeStatusBadge}
                        </td>
                        <td style="padding:0.6rem 0.5rem;border-bottom:1px solid #F1F5F9">
                            <div style="display:flex;gap:0.4rem;align-items:center;flex-wrap:wrap">
                                <button type="button" class="agen-btn" style="width:auto;min-height:30px;padding:0.34rem 0.58rem;background:#FEF3C7;color:#92400E;font-size:0.73rem;font-weight:800;border-radius:8px" onclick="AgenPages.dashboard.openMemberEdit(${Number(member.id)})">
                                    Edit
                                </button>
                                <button type="button" class="agen-btn" style="width:auto;min-height:30px;padding:0.34rem 0.58rem;background:#FEE2E2;color:#B91C1C;font-size:0.73rem;font-weight:800;border-radius:8px" onclick="AgenPages.dashboard.deleteMember(${Number(member.id)})">
                                    Hapus
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('');

            const sumTotalPayout = sumSafeExtra + sumLunasCashback;
            const tfootEl = document.getElementById('homeMembersFoot');
            if (tfootEl) {
                tfootEl.innerHTML = `
                    <tr style="background:#F8FAFC;border-top:2px solid #E2E8F0">
                        <td colspan="5" style="padding:0.65rem 0.5rem;font-weight:800;color:#111827">Total (${filtered.length} anggota)</td>
                        <td style="padding:0.65rem 0.5rem">
                            <div style="font-weight:900;color:#1E40AF">${formatRupiah(sumTotalPayout)}</div>
                            ${sumLunasCashback > 0
                                ? `<div style="font-size:0.68rem;color:#64748B;font-weight:600">Titik aman: ${formatRupiah(sumSafeExtra)}</div><div style="font-size:0.68rem;color:#0F766E;font-weight:700">Cashback: ${formatRupiah(sumLunasCashback)}</div>`
                                : (sumLunasCount > 0 ? `<div style="font-size:0.69rem;color:#166534;font-weight:700">Di luar ${sumLunasCount} lunas</div>` : '')}
                        </td>
                        <td style="padding:0.65rem 0.5rem;font-weight:800;color:#1E3A8A">${formatRupiah(sumTargetTotal)}</td>
                        <td style="padding:0.65rem 0.5rem;font-weight:800;color:#B91C1C">${formatRupiah(sumRemaining)}</td>
                        <td style="padding:0.65rem 0.5rem;font-size:0.72rem;font-weight:800;color:#166534">${sumLunasCount > 0 ? `${sumLunasCount} Lunas` : '-'}</td>
                        <td style="padding:0.65rem 0.5rem;color:#9CA3AF">-</td>
                    </tr>
                `;
            }
        },

        async load() {
            const dashboardPage = this;
            const content = document.getElementById('appContent');
            content.innerHTML = '<div class="animate-fade-in"><p style="color:#9CA3AF;text-align:center;padding:2rem">Memuat dashboard...</p></div>';

            const result = await API.get('/members/list.php?all=1');
            if (!result.success) {
                content.innerHTML = RajaUI.emptyState('Gagal memuat data');
                return;
            }

            const members = Array.isArray(result.data?.members) ? result.data.members : [];
            const activePackages = Array.isArray(result.data?.packages) ? result.data.packages : [];
            const resellers = Array.isArray(result.data?.resellers) ? result.data.resellers : [];
            this.membersCache = members;
            this.packagesCache = activePackages;
            this.resellersCache = resellers;

            const resellerMemberCount = members.filter(m => String(m.reseller_name || '').trim() !== '').length;
            const directMemberCount = members.length - resellerMemberCount;

            content.innerHTML = `
                <div class="animate-fade-in">
                    <div class="section-card">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.6rem;flex-wrap:wrap;margin-bottom:0.85rem">
                            <h3 class="section-title" id="homeMembersSectionTitle" style="margin:0">Data Anggota Agen</h3>
                            <span id="homeMembersSearchMeta" class="rp-search-meta"></span>
                        </div>
                        <div class="deposit-status-tabs" style="margin-bottom:0.85rem" id="homeMemberScopeTabs">
                            <button type="button" class="deposit-status-tab${this.activeTab === 'all' ? ' active' : ''}" data-home-tab="all">
                                <span>Semua</span>
                                <strong>${members.length}</strong>
                            </button>
                            <button type="button" class="deposit-status-tab${this.activeTab === 'direct' ? ' active' : ''}" data-home-tab="direct">
                                <span>Anggota Langsung</span>
                                <strong>${directMemberCount}</strong>
                            </button>
                            <button type="button" class="deposit-status-tab${this.activeTab === 'reseller' ? ' active' : ''}" data-home-tab="reseller">
                                <span>Reseller</span>
                                <strong>${resellerMemberCount}</strong>
                            </button>
                        </div>
                        <div id="homeResellerFilterWrap" style="display:none;gap:0.55rem;align-items:center;flex-wrap:wrap;margin-bottom:0.85rem"></div>
                        <div class="rp-search-wrap full" style="margin-bottom:0.85rem">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            <input type="search" id="searchHomeMembers" class="rp-search-input" placeholder="Cari nama anggota, reseller, jenis paket, atau status...">
                        </div>
                        <div style="width:100%;max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;border:1px solid #E5E7EB;border-radius:12px">
                            <table style="width:100%;border-collapse:collapse;min-width:1060px;font-size:0.8rem;background:#fff">
                                <thead>
                                    <tr style="background:#F8FAFC;color:#475569;text-transform:uppercase;font-size:0.72rem;letter-spacing:0.04em">
                                        <th style="padding:0.65rem 0.5rem;border-bottom:1px solid #E2E8F0;text-align:center">No</th>
                                        <th style="padding:0.65rem 0.5rem;border-bottom:1px solid #E2E8F0;text-align:left">Nama</th>
                                        <th style="padding:0.65rem 0.5rem;border-bottom:1px solid #E2E8F0;text-align:left">Reseller</th>
                                        <th style="padding:0.65rem 0.5rem;border-bottom:1px solid #E2E8F0;text-align:left">Jenis Paket</th>
                                        <th style="padding:0.65rem 0.5rem;border-bottom:1px solid #E2E8F0;text-align:left">Titik Aman</th>
                                        <th style="padding:0.65rem 0.5rem;border-bottom:1px solid #E2E8F0;text-align:left">Uang Setelah Titik Aman</th>
                                        <th style="padding:0.65rem 0.5rem;border-bottom:1px solid #E2E8F0;text-align:left">Total Harus Dibayar</th>
                                        <th style="padding:0.65rem 0.5rem;border-bottom:1px solid #E2E8F0;text-align:left">Sisa Pembayaran</th>
                                        <th style="padding:0.65rem 0.5rem;border-bottom:1px solid #E2E8F0;text-align:left">Status</th>
                                        <th style="padding:0.65rem 0.5rem;border-bottom:1px solid #E2E8F0;text-align:left">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody id="homeMembersBody"></tbody>
                                <tfoot id="homeMembersFoot"></tfoot>
                            </table>
                        </div>
                    </div>
                </div>
                <button id="btnAddMemberHome" type="button" class="home-fab" aria-label="Tambah Anggota">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round">
                        <path d="M12 5v14"/>
                        <path d="M5 12h14"/>
                    </svg>
                </button>
            `;

            document.querySelectorAll('[data-home-tab]').forEach((tabBtn) => {
                tabBtn.addEventListener('click', () => {
                    this.activeTab = tabBtn.getAttribute('data-home-tab') || 'all';
                    document.querySelectorAll('[data-home-tab]').forEach((b) => b.classList.remove('active'));
                    tabBtn.classList.add('active');
                    this.renderResellerFilterBar();
                    this.renderTableRows();
                });
            });

            const searchInput = document.getElementById('searchHomeMembers');
            if (searchInput) {
                searchInput.value = this.searchQuery || '';
                searchInput.addEventListener('input', (e) => {
                    this.searchQuery = e.target.value || '';
                    this.renderTableRows();
                });
            }
            this.renderResellerFilterBar();
            this.renderTableRows();

            const addButton = document.getElementById('btnAddMemberHome');
            if (addButton) {
                addButton.addEventListener('click', () => {
                    dashboardPage.showAddMemberForm(result.data?.packages || [], {
                        resellerOnly: this.activeTab === 'reseller',
                        defaultReseller: this.activeTab === 'reseller' ? this.selectedReseller : ''
                    });
                });
            }
        }
    },

    // ==========================================
    // DEPOSIT (SETOR)
    // ==========================================
    deposit: {
        readyMembers: [],
        selectedMemberIds: [],
        selectedMemberDays: {},
        historyDeposits: [],
        historyStatusTab: 'verified',
        composerSearchQuery: '',
        summary: {
            totalReceivedByAgent: 0,
            verifiedDeposits: 0,
            remainingToDeposit: 0,
            pendingCount: 0,
            pendingAmount: 0
        },
        filters: {
            startDate: '',
            endDate: ''
        },
        getMemberById(memberId) {
            return (this.readyMembers || []).find(member => String(member.member_id) === String(memberId)) || null;
        },
        getMemberMaxDays(member) {
            return Math.max(1, Number(member?.unpaid_days || 0));
        },
        getMemberUnitAmount(member) {
            const unpaidDays = Number(member?.unpaid_days || 0);
            const unpaidAmount = Number(member?.unpaid_amount || 0);
            if (unpaidDays > 0 && unpaidAmount > 0) {
                return unpaidAmount / unpaidDays;
            }
            const dailyAmount = Number(member?.daily_amount || 0);
            return dailyAmount > 0 ? dailyAmount : 0;
        },
        getSelectedDayCount(memberId) {
            const member = this.getMemberById(memberId);
            if (!member) return 0;
            const maxDays = this.getMemberMaxDays(member);
            const raw = Number(this.selectedMemberDays?.[String(memberId)] || maxDays);
            return Math.min(maxDays, Math.max(1, raw));
        },
        setSelectedDayCount(memberId, dayCount) {
            const member = this.getMemberById(memberId);
            if (!member) return;
            const maxDays = this.getMemberMaxDays(member);
            const safe = Math.min(maxDays, Math.max(1, Number(dayCount || 1)));
            this.selectedMemberDays[String(memberId)] = safe;
        },
        ensureMemberSelected(memberId) {
            const numericId = Number(memberId);
            if (!this.selectedMemberIds.includes(numericId)) {
                this.selectedMemberIds.push(numericId);
            }
        },
        toggleMemberSelection(memberId, checked) {
            const numericId = Number(memberId);
            if (checked) {
                this.ensureMemberSelected(numericId);
                this.setSelectedDayCount(numericId, this.getSelectedDayCount(numericId));
                return;
            }
            this.selectedMemberIds = (this.selectedMemberIds || []).filter(id => Number(id) !== numericId);
        },
        changeSelectedDayCount(memberId, delta = 0) {
            const current = this.getSelectedDayCount(memberId);
            this.setSelectedDayCount(memberId, current + Number(delta || 0));
            this.ensureMemberSelected(memberId);
        },
        getSelectedReadyMembers() {
            const selectedSet = new Set((this.selectedMemberIds || []).map(id => String(id)));
            return (this.readyMembers || [])
                .filter(member => selectedSet.has(String(member.member_id)))
                .map(member => {
                    const selectedDays = this.getSelectedDayCount(member.member_id);
                    const unitAmount = this.getMemberUnitAmount(member);
                    return {
                        ...member,
                        selected_days: selectedDays,
                        selected_amount: Math.round((unitAmount * selectedDays) * 100) / 100
                    };
                });
        },
        getComposerFilteredMembers() {
            const keyword = (this.composerSearchQuery || '').trim().toLowerCase();
            if (!keyword) return this.readyMembers || [];
            return (this.readyMembers || []).filter(member => {
                const haystack = [
                    member.member_name,
                    member.package_name,
                    member.phone
                ].filter(Boolean).join(' ').toLowerCase();
                return haystack.includes(keyword);
            });
        },
        getSelectedSummary(selectedMembers = null) {
            const rows = Array.isArray(selectedMembers) ? selectedMembers : this.getSelectedReadyMembers();
            return rows.reduce((acc, member) => {
                acc.memberCount += 1;
                acc.paymentCount += Number(member.payment_count || 0);
                acc.totalDays += Number(member.selected_days ?? member.unpaid_days ?? 0);
                acc.totalAmount += Number(member.selected_amount ?? member.unpaid_amount ?? 0);
                return acc;
            }, {
                memberCount: 0,
                paymentCount: 0,
                totalDays: 0,
                totalAmount: 0
            });
        },
        async fetchReadyMembers() {
            const result = await API.get('/deposits/ready-members.php');
            if (result.success) {
                this.readyMembers = result.data?.members || [];
                const validIds = new Set(this.readyMembers.map(member => String(member.member_id)));
                this.selectedMemberIds = (this.selectedMemberIds || []).filter(id => validIds.has(String(id)));
                const normalizedDays = {};
                this.readyMembers.forEach(member => {
                    const key = String(member.member_id);
                    const maxDays = this.getMemberMaxDays(member);
                    const existing = Number(this.selectedMemberDays?.[key] || maxDays);
                    normalizedDays[key] = Math.min(maxDays, Math.max(1, existing));
                });
                this.selectedMemberDays = normalizedDays;
            }
            return result;
        },
        renderDepositList(deposits) {
            if (!deposits.length) {
                const emptyMessage = (this.filters.startDate || this.filters.endDate)
                    ? 'Belum ada setoran untuk filter tanggal ini.'
                    : 'Belum ada setoran. Ketuk + untuk setor.';
                return RajaUI.emptyState(emptyMessage);
            }

            return deposits.map(dep => {
                const statusClassMap = { verified: 'verified', pending: 'pending', rejected: 'rejected' };
                const statusClass = statusClassMap[dep.status] || 'pending';

                return `
                    <div class="deposit-history-card" data-deposit-id="${dep.id}" style="cursor:pointer">
                        <div class="deposit-history-head">
                            <div class="deposit-history-title-wrap">
                                <div class="deposit-history-icon ${statusClass}">
                                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                                </div>
                                <div>
                                    <div class="deposit-history-package">${dep.package_name || '-'}</div>
                                    <div class="deposit-history-date">${formatDate(dep.created_at)}</div>
                                </div>
                            </div>
                            <div>${RajaUI.statusBadge(dep.status)}</div>
                        </div>

                        <div class="deposit-history-grid">
                            <div class="deposit-history-item">
                                <span>Jumlah Setor</span>
                                <strong class="${statusClass}">${formatRupiah(dep.amount)}</strong>
                            </div>
                            <div class="deposit-history-item">
                                <span>Total Hari</span>
                                <strong>${dep.total_days || 0} hari</strong>
                            </div>
                            <div class="deposit-history-item">
                                <span>Anggota Dipilih</span>
                                <strong>${dep.member_names || '-'}</strong>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');
        },
        getDepositsByStatus(status) {
            return (this.historyDeposits || []).filter(dep => dep.status === status);
        },
        renderHistoryTabs() {
            const tabs = [
                { key: 'verified', label: 'Setoran Diterima', page: 'depositReceived' },
                { key: 'pending', label: 'Setoran Pending', page: 'depositPending' },
                { key: 'rejected', label: 'Setoran Ditolak', page: 'depositRejected' }
            ];
            return `
                <div class="deposit-status-tabs">
                    ${tabs.map(tab => {
                        const isActive = this.historyStatusTab === tab.key;
                        const count = this.getDepositsByStatus(tab.key).length;
                        return `
                            <button type="button" class="deposit-status-tab${isActive ? ' active' : ''}" onclick="navigateAgent('${tab.page}')">
                                <span>${tab.label}</span>
                                <strong>${count}</strong>
                            </button>
                        `;
                    }).join('')}
                </div>
            `;
        },
        renderHistoryByActiveTab() {
            const rows = this.getDepositsByStatus(this.historyStatusTab);
            if (!rows.length) {
                return `<div style="padding:1rem 0.4rem;color:#6B7280;font-weight:600">Belum ada data ${this.historyStatusTab === 'verified' ? 'setoran diterima' : this.historyStatusTab === 'pending' ? 'setoran pending' : 'setoran ditolak'}.</div>`;
            }
            return this.renderDepositList(rows);
        },
        showDepositDetail(depId) {
            const dep = (this.historyDeposits || []).find(row => String(row.id) === String(depId));
            if (!dep) return;
            const methodLabel = dep.payment_method === 'tunai' ? 'Tunai' : 'Transfer';
            const proofHtml = dep.proof_photo
                ? `<a href="${dep.proof_photo}" target="_blank" rel="noopener noreferrer" class="deposit-proof-link">Lihat Bukti Transfer</a>`
                : '<span style="color:#6B7280">-</span>';

            RajaUI.modal({
                title: 'Detail Setoran',
                icon: 'info',
                confirmText: 'Tutup',
                html: `
                    <div style="text-align:left;display:grid;gap:0.55rem">
                        <div><strong>Tanggal:</strong> ${formatDate(dep.created_at)}</div>
                        <div><strong>Paket:</strong> ${dep.package_name || '-'}</div>
                        <div><strong>Jumlah Setor:</strong> ${formatRupiah(dep.amount || 0)}</div>
                        <div><strong>Total Hari:</strong> ${dep.total_days || 0} hari</div>
                        <div><strong>Anggota:</strong> ${dep.member_names || '-'}</div>
                        <div><strong>Metode:</strong> ${methodLabel}</div>
                        <div><strong>Status:</strong> ${dep.status || '-'}</div>
                        <div><strong>Keterangan:</strong> ${dep.description || '-'}</div>
                        <div><strong>Bukti:</strong> ${proofHtml}</div>
                    </div>
                `
            });
        },
        bindHistoryInteractions(rootElement) {
            if (!rootElement) return;
            rootElement.querySelectorAll('[data-deposit-id]').forEach(card => {
                if (card.dataset.bound === '1') return;
                card.dataset.bound = '1';
                card.addEventListener('click', () => {
                    this.showDepositDetail(card.dataset.depositId);
                });
            });
        },
        async renderStatusPage(status, title) {
            const content = document.getElementById('appContent');
            content.innerHTML = '<div class="animate-fade-in"><p style="color:#9CA3AF;text-align:center;padding:2rem">Memuat data setoran...</p></div>';

            const depositsRes = await this.fetchDeposits();
            const deposits = depositsRes.success ? (depositsRes.data || []) : [];
            this.historyDeposits = deposits;
            const statusRows = deposits.filter(dep => dep.status === status);

            const emptyText = status === 'verified'
                ? 'Belum ada setoran diterima.'
                : status === 'pending'
                    ? 'Belum ada setoran pending.'
                    : 'Belum ada setoran ditolak.';

            content.innerHTML = `
                <div class="animate-fade-in">
                    <div class="section-card">
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.7rem;margin-bottom:0.85rem">
                            <h3 class="section-title" style="margin:0">${title}</h3>
                            <button type="button" class="agen-btn" onclick="navigateAgent('deposit')" style="width:auto;min-height:38px;padding:0.45rem 0.85rem;background:#F3F4F6;color:#374151;font-size:0.82rem">Kembali</button>
                        </div>
                        <div class="rp-search-wrap full" style="margin-bottom:0.85rem">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            <input type="search" id="searchDepositStatusList" class="rp-search-input" placeholder="Cari paket, nama anggota, metode, atau keterangan...">
                        </div>
                        <div id="depositStatusListWrap" class="deposit-history-list"></div>
                    </div>
                </div>
            `;

            const listWrap = document.getElementById('depositStatusListWrap');
            const searchInput = document.getElementById('searchDepositStatusList');

            const renderFilteredStatusList = (query = '') => {
                if (!listWrap) return;
                const keyword = (query || '').trim().toLowerCase();
                const filtered = keyword
                    ? statusRows.filter((dep) => {
                        const methodLabel = dep.payment_method === 'tunai' ? 'tunai' : 'transfer';
                        const haystack = [
                            dep.package_name,
                            dep.member_names,
                            dep.description,
                            methodLabel,
                            formatDate(dep.created_at)
                        ].filter(Boolean).join(' ').toLowerCase();
                        return haystack.includes(keyword);
                    })
                    : statusRows;

                if (!statusRows.length) {
                    listWrap.innerHTML = `<div style="padding:1rem 0.4rem;color:#6B7280;font-weight:600">${emptyText}</div>`;
                    return;
                }

                if (!filtered.length) {
                    listWrap.innerHTML = `<div style="padding:1rem 0.4rem;color:#6B7280;font-weight:600">Setoran tidak ditemukan untuk kata kunci tersebut.</div>`;
                    return;
                }

                listWrap.innerHTML = this.renderDepositList(filtered);
                this.bindHistoryInteractions(listWrap);
            };

            if (searchInput) {
                searchInput.addEventListener('input', (e) => {
                    renderFilteredStatusList(e.target.value || '');
                });
            }
            renderFilteredStatusList('');
        },
        renderReadyMemberCards(interactive = false, memberRows = null) {
            const rows = Array.isArray(memberRows)
                ? memberRows
                : (interactive ? this.getComposerFilteredMembers() : (this.readyMembers || []));

            if (!rows.length) {
                return RajaUI.emptyState(
                    interactive && this.composerSearchQuery
                        ? 'Anggota tidak ditemukan. Coba kata kunci lain.'
                        : 'Belum ada pembayaran anggota yang siap disetorkan'
                );
            }

            const selectedSet = new Set((this.selectedMemberIds || []).map(id => String(id)));
            return rows.map(member => {
                const isChecked = selectedSet.has(String(member.member_id));
                const cardClass = interactive
                    ? `deposit-ready-card deposit-ready-card--selectable${isChecked ? ' is-selected' : ''}`
                    : 'deposit-ready-card';
                const startTag = interactive
                    ? `<div class="${cardClass}" data-member-card="${member.member_id}">`
                    : `<div class="${cardClass}">`;
                const endTag = '</div>';
                const selectedDays = this.getSelectedDayCount(member.member_id);
                const maxDays = this.getMemberMaxDays(member);
                const selectedAmount = Math.round((this.getMemberUnitAmount(member) * selectedDays) * 100) / 100;

                if (interactive) {
                    return `
                        ${startTag}
                            <div class="deposit-ready-main">
                                <input type="checkbox" class="deposit-member-check deposit-ready-checkbox" value="${member.member_id}" ${isChecked ? 'checked' : ''}>
                                <div class="deposit-ready-body">
                                    <div class="deposit-ready-headline" style="margin-bottom:0.55rem">
                                        <div style="min-width:0;flex:1">
                                            <strong class="deposit-ready-name">${member.member_name}</strong>
                                        </div>
                                        <div class="deposit-ready-amount-wrap">
                                            <div class="deposit-ready-amount-label">Nominal Setor</div>
                                            <div class="deposit-ready-amount">${formatRupiah(selectedAmount)}</div>
                                        </div>
                                    </div>
                                    <div class="deposit-day-picker" data-stop-toggle="1" style="margin-bottom:0">
                                        <div class="deposit-day-picker-left">
                                            <div class="deposit-day-picker-label">Jumlah hari setor</div>
                                            <div class="deposit-day-picker-sub">${selectedDays} / ${maxDays} hari</div>
                                        </div>
                                        <div class="deposit-day-stepper">
                                            <button type="button" class="deposit-day-btn" data-member-id="${member.member_id}" data-day-action="minus" aria-label="Kurangi hari">-</button>
                                            <div class="deposit-day-value">${selectedDays}</div>
                                            <button type="button" class="deposit-day-btn" data-member-id="${member.member_id}" data-day-action="plus" aria-label="Tambah hari">+</button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ${endTag}
                    `;
                }

                return `
                    ${startTag}
                        <div class="deposit-ready-main">
                            <div class="deposit-ready-body">
                                <div class="deposit-ready-headline">
                                    <div style="min-width:0;flex:1">
                                        <div class="deposit-ready-name-wrap">
                                            <strong class="deposit-ready-name">${member.member_name}</strong>
                                            <span class="deposit-ready-package">${member.package_name || 'Tanpa paket'}</span>
                                        </div>
                                        <div class="deposit-ready-sub">${member.payment_count || 0} pembayaran tercatat</div>
                                    </div>
                                    <div class="deposit-ready-amount-wrap">
                                        <div class="deposit-ready-amount-label">Nominal Setor</div>
                                        <div class="deposit-ready-amount">${formatRupiah(member.unpaid_amount || 0)}</div>
                                    </div>
                                </div>
                                <div class="deposit-ready-sub">${member.unpaid_days || 0} hari siap setor</div>
                            </div>
                        </div>
                    ${endTag}
                `;
            }).join('');
        },
        updateComposerSummary(modalElement) {
            if (!modalElement) return;
            const summaryEl = modalElement.querySelector('#depositSelectedSummary');
            const submitBtn = modalElement.querySelector('#rp-form-submit') || modalElement.querySelector('#btnSubmitDepositCheckout');
            const metaEl = modalElement.querySelector('#depositComposerMeta');
            const countEl = modalElement.querySelector('#depositComposerCount');
            const selectedMembers = this.getSelectedReadyMembers();
            const summary = this.getSelectedSummary(selectedMembers);
            const filteredMembers = this.getComposerFilteredMembers();
            const availableSummary = this.getSelectedSummary(this.readyMembers || []);

            if (metaEl) {
                metaEl.textContent = `${filteredMembers.length} anggota tampil • ${formatRupiah(availableSummary.totalAmount)} siap disetor`;
            }

            if (countEl) {
                countEl.textContent = `${selectedMembers.length} dipilih`;
            }

            if (summaryEl) {
                summaryEl.innerHTML = summary.memberCount > 0
                    ? `
                        <div class="deposit-composer-summary-grid">
                            <div>
                                <div class="deposit-composer-summary-title">Ringkasan Setoran</div>
                                <div class="deposit-composer-summary-amount">${formatRupiah(summary.totalAmount)}</div>
                                <div class="deposit-composer-summary-meta">${summary.memberCount} anggota • ${summary.totalDays} hari dipilih</div>
                            </div>
                            <div class="deposit-composer-summary-status">
                                <div class="label">Status</div>
                                <div class="value">Siap dikirim</div>
                                <div class="note">Periksa metode dan bukti sebelum submit.</div>
                            </div>
                        </div>
                    `
                    : `
                        <div class="deposit-composer-empty">
                            <div>
                                <div class="title">Belum ada anggota dipilih</div>
                                <div class="desc">Centang anggota yang pembayarannya ingin disetorkan.</div>
                            </div>
                            <div class="available">
                                <div class="label">Tersedia</div>
                                <div class="value">${formatRupiah(availableSummary.totalAmount)}</div>
                            </div>
                        </div>
                    `;
            }

            if (submitBtn) {
                submitBtn.disabled = summary.memberCount === 0;
                submitBtn.style.opacity = summary.memberCount === 0 ? '0.65' : '1';
                submitBtn.style.cursor = summary.memberCount === 0 ? 'not-allowed' : 'pointer';
            }
        },
        bindComposerEvents(modalElement) {
            if (!modalElement) return;

            modalElement.querySelectorAll('.deposit-member-check').forEach(input => {
                if (input.dataset.bound === '1') return;
                input.dataset.bound = '1';
                input.addEventListener('change', (e) => {
                    const memberId = Number(e.target.value);
                    this.toggleMemberSelection(memberId, !!e.target.checked);
                    this.refreshComposerList(modalElement);
                });
            });

            modalElement.querySelectorAll('[data-member-card]').forEach(card => {
                if (card.dataset.bound === '1') return;
                card.dataset.bound = '1';
                card.addEventListener('click', (e) => {
                    if (e.target.closest('[data-stop-toggle="1"]') || e.target.closest('.deposit-member-check')) {
                        return;
                    }
                    const checkbox = card.querySelector('.deposit-member-check');
                    if (!checkbox) return;
                    checkbox.checked = !checkbox.checked;
                    this.toggleMemberSelection(Number(checkbox.value), checkbox.checked);
                    this.refreshComposerList(modalElement);
                });
            });

            modalElement.querySelectorAll('.deposit-day-btn').forEach(btn => {
                if (btn.dataset.bound === '1') return;
                btn.dataset.bound = '1';
                btn.addEventListener('click', (e) => {
                    const memberId = Number(e.currentTarget.dataset.memberId || 0);
                    if (memberId <= 0) return;
                    const action = e.currentTarget.dataset.dayAction;
                    this.changeSelectedDayCount(memberId, action === 'minus' ? -1 : 1);
                    this.refreshComposerList(modalElement);
                });
            });

            const selectAllBtn = modalElement.querySelector('#btnDepositSelectAll');
            if (selectAllBtn && selectAllBtn.dataset.bound !== '1') {
                selectAllBtn.dataset.bound = '1';
                selectAllBtn.addEventListener('click', () => {
                    this.selectedMemberIds = this.readyMembers.map(member => Number(member.member_id));
                    (this.readyMembers || []).forEach(member => {
                        this.setSelectedDayCount(member.member_id, this.getMemberMaxDays(member));
                    });
                    this.refreshComposerList(modalElement);
                });
            }

            const clearBtn = modalElement.querySelector('#btnDepositClear');
            if (clearBtn && clearBtn.dataset.bound !== '1') {
                clearBtn.dataset.bound = '1';
                clearBtn.addEventListener('click', () => {
                    this.selectedMemberIds = [];
                    this.refreshComposerList(modalElement);
                });
            }

            const searchInput = modalElement.querySelector('#depositMemberSearch');
            if (searchInput && searchInput.dataset.bound !== '1') {
                searchInput.dataset.bound = '1';
                searchInput.addEventListener('input', (e) => {
                    this.composerSearchQuery = e.target.value || '';
                    this.refreshComposerList(modalElement);
                });
            }
        },
        refreshComposerList(modalElement) {
            const listEl = modalElement?.querySelector('#depositReadyMemberList');
            if (listEl) {
                listEl.innerHTML = this.renderReadyMemberCards(true, this.getComposerFilteredMembers());
            }
            this.updateComposerSummary(modalElement);
            this.bindComposerEvents(modalElement);
        },
        async fetchDeposits() {
            const params = new URLSearchParams();
            if (this.filters.startDate) params.set('start_date', this.filters.startDate);
            if (this.filters.endDate) params.set('end_date', this.filters.endDate);

            const query = params.toString();
            return API.get(`/deposits/list.php${query ? `?${query}` : ''}`);
        },
        bindFilterEvents() {
            const startInput = document.getElementById('depositStartDate');
            const endInput = document.getElementById('depositEndDate');
            const applyBtn = document.getElementById('btnApplyDepositFilter');
            const resetBtn = document.getElementById('btnResetDepositFilter');

            if (!startInput || !endInput || !applyBtn || !resetBtn) return;

            applyBtn.addEventListener('click', async () => {
                if (startInput.value && endInput.value && startInput.value > endInput.value) {
                    RajaUI.error('Tanggal awal tidak boleh lebih besar dari tanggal akhir');
                    return;
                }

                this.filters.startDate = startInput.value;
                this.filters.endDate = endInput.value;

                const listWrap = document.getElementById('depositList');
                if (listWrap) {
                    listWrap.innerHTML = '<p class="deposit-loading-state">Memuat riwayat setoran...</p>';
                }

                const depositsRes = await this.fetchDeposits();
                const deposits = depositsRes.success ? depositsRes.data : [];
                if (listWrap) {
                    listWrap.innerHTML = this.renderDepositList(deposits);
                }
            });

            resetBtn.addEventListener('click', async () => {
                this.filters.startDate = '';
                this.filters.endDate = '';
                startInput.value = '';
                endInput.value = '';

                const listWrap = document.getElementById('depositList');
                if (listWrap) {
                    listWrap.innerHTML = '<p class="deposit-loading-state">Memuat semua setoran...</p>';
                }

                const depositsRes = await this.fetchDeposits();
                const deposits = depositsRes.success ? depositsRes.data : [];
                if (listWrap) {
                    listWrap.innerHTML = this.renderDepositList(deposits);
                }
            });
        },
        async load() {
            const content = document.getElementById('appContent');
            content.innerHTML = '<div class="animate-fade-in"><p style="color:#9CA3AF;text-align:center;padding:2rem">Memuat checkout setoran...</p></div>';

            const [readyRes, depositsRes] = await Promise.all([
                this.fetchReadyMembers(),
                this.fetchDeposits()
            ]);

            if (!readyRes.success) {
                content.innerHTML = RajaUI.emptyState(readyRes.message || 'Gagal memuat data setoran');
                return;
            }

            const deposits = depositsRes.success ? depositsRes.data : [];
            this.historyDeposits = deposits;
            const readyMembers = readyRes.data?.members || [];
            const readySummary = readyRes.data?.summary || {
                member_count: 0,
                payment_count: 0,
                total_days: 0,
                total_amount: 0
            };
            const hasReadyMembers = readyMembers.length > 0;

            this.composerSearchQuery = '';
            this.selectedMemberIds = [];
            (readyMembers || []).forEach(member => {
                this.setSelectedDayCount(member.member_id, this.getMemberMaxDays(member));
            });

            const checkoutFormHtml = hasReadyMembers
                ? `
                        <div style="margin-top:1rem;display:grid;gap:0.72rem">
                            <div class="rp-form-group">
                                <label class="rp-form-label">Metode Setor</label>
                                <select id="depositCheckoutMethod" class="rp-form-input">
                                    <option value="transfer">Transfer</option>
                                    <option value="tunai">Tunai</option>
                                </select>
                                <div id="depositMethodInfo" class="deposit-method-info" style="margin-top:0.45rem"></div>
                            </div>
                            <div class="rp-form-group">
                                <label class="rp-form-label">Tgl Setor</label>
                                <input type="date" id="depositCheckoutDate" class="rp-form-input" value="${new Date().toISOString().slice(0, 10)}">
                            </div>
                            <div class="rp-form-group">
                                <label class="rp-form-label">Keterangan (Opsional)</label>
                                <textarea id="depositCheckoutDesc" class="rp-form-input" rows="3" placeholder="Contoh: Setoran harian anggota"></textarea>
                            </div>
                            <div class="rp-form-group">
                                <label class="rp-form-label" id="depositCheckoutProofLabel">Bukti Transfer <span class="text-red-400">*</span></label>
                                <input type="file" id="depositCheckoutProof" class="rp-form-input" accept="image/*">
                            </div>
                            <button type="button" id="btnSubmitDepositCheckout" class="agen-btn agen-btn-primary" style="width:100%;min-height:46px">
                                Kirim Setoran
                            </button>
                        </div>
                `
                : `
                        <div style="margin-top:0.4rem;padding:1.2rem 0.4rem;color:#6B7280;font-size:0.96rem;font-weight:700;text-align:center">
                            Belum ada uang yang bisa di setorkan
                        </div>
                `;
            const checkoutBodyHtml = hasReadyMembers
                ? `
                        <div class="deposit-ready-summary-grid">
                            <div class="deposit-ready-summary-item">
                                <div class="label">Siap Setor</div>
                                <div class="value">${Number(readySummary.member_count || 0)} anggota</div>
                            </div>
                            <div class="deposit-ready-summary-item blue">
                                <div class="label">Total Hari Siap</div>
                                <div class="value">${Number(readySummary.total_days || 0)} hari</div>
                            </div>
                            <div class="deposit-ready-summary-item green">
                                <div class="label">Total Nominal Siap</div>
                                <div class="value">${formatRupiah(Number(readySummary.total_amount || 0))}</div>
                            </div>
                            <div class="deposit-ready-summary-item amber">
                                <div class="label">Transaksi Bayar</div>
                                <div class="value">${Number(readySummary.payment_count || 0)} transaksi</div>
                            </div>
                        </div>

                        <div class="deposit-composer" style="margin-top:0.9rem">
                            <div class="deposit-composer-head">
                                <div class="deposit-composer-main">
                                    <div class="deposit-composer-title-row">
                                        <div class="deposit-composer-title">Pilih Anggota Setoran</div>
                                        <span id="depositComposerCount" class="deposit-composer-count">0 dipilih</span>
                                    </div>
                                    <div class="deposit-composer-desc">Bisa pilih semua atau satu-satu, lalu atur jumlah hari setor per anggota.</div>
                                    <div id="depositComposerMeta" class="deposit-composer-meta"></div>
                                </div>
                                <div class="deposit-composer-actions">
                                    <button type="button" id="btnDepositSelectAll" class="agen-btn deposit-composer-btn select-all">Pilih Semua</button>
                                    <button type="button" id="btnDepositClear" class="agen-btn deposit-composer-btn clear">Kosongkan</button>
                                </div>
                            </div>
                            <div class="deposit-composer-search">
                                <input type="search" id="depositMemberSearch" class="rp-form-input" placeholder="Cari nama anggota atau paket...">
                            </div>
                            <div id="depositSelectedSummary" class="deposit-composer-summary"></div>
                            <div id="depositReadyMemberList" class="deposit-composer-list"></div>
                        </div>
                `
                : '';

            content.innerHTML = `
                <div class="animate-fade-in">
                    <div class="section-card">
                        <h3 class="section-title">Riwayat Setoran</h3>
                        <div id="depositHistoryTabs">${this.renderHistoryTabs()}</div>
                    </div>

                    <div class="section-card">
                        <div class="deposit-ready-head">
                            <div>
                                <h3 class="section-title deposit-ready-title">Checkout Setoran</h3>
                                <p class="deposit-ready-desc">Centang anggota yang mau disetor, atur jumlah hari, lalu kirim seperti checkout.</p>
                            </div>
                        </div>

                        ${checkoutBodyHtml}

                        ${checkoutFormHtml}
                    </div>
                </div>
            `;

            if (hasReadyMembers) {
                this.refreshComposerList(content);
            }

            const methodInput = content.querySelector('#depositCheckoutMethod');
            const proofInput = content.querySelector('#depositCheckoutProof');
            const proofLabel = content.querySelector('#depositCheckoutProofLabel');
            const methodInfo = content.querySelector('#depositMethodInfo');
            const submitBtn = content.querySelector('#btnSubmitDepositCheckout');

            const syncProofField = () => {
                if (!methodInput || !proofInput || !proofLabel || !methodInfo) return;
                const isTransfer = methodInput.value === 'transfer';
                proofInput.required = isTransfer;
                proofLabel.innerHTML = isTransfer
                    ? 'Bukti Transfer <span class="text-red-400">*</span>'
                    : 'Bukti Setor (Opsional)';
                methodInfo.innerHTML = isTransfer
                    ? '<strong style="color:#1D4ED8">Transfer:</strong> upload bukti transfer agar owner cepat verifikasi.'
                    : '<strong style="color:#166534">Tunai:</strong> bukti foto opsional, boleh tetap diupload untuk dokumentasi.';
            };

            if (methodInput) {
                methodInput.addEventListener('change', syncProofField);
                syncProofField();
            }

            if (submitBtn) {
                submitBtn.addEventListener('click', async () => {
                    if (!this.selectedMemberIds.length) {
                        RajaUI.error('Pilih minimal 1 anggota yang mau disetor');
                        return;
                    }

                    const selectedMembers = this.getSelectedReadyMembers();
                    const selectedDayMap = {};
                    selectedMembers.forEach(member => {
                        selectedDayMap[String(member.member_id)] = Number(member.selected_days || member.unpaid_days || 1);
                    });

                    const formData = new FormData();
                    formData.set('member_ids', JSON.stringify(this.selectedMemberIds));
                    formData.set('member_day_counts', JSON.stringify(selectedDayMap));
                    formData.set('payment_method', methodInput?.value || 'transfer');
                    formData.set('deposit_date', content.querySelector('#depositCheckoutDate')?.value || new Date().toISOString().slice(0, 10));
                    formData.set('description', content.querySelector('#depositCheckoutDesc')?.value || '');

                    const file = proofInput?.files?.[0];
                    if (file) {
                        try {
                            const compressed = await RajaUI.compressImage(file);
                            formData.set('proof_photo', compressed);
                        } catch (err) {
                            formData.set('proof_photo', file);
                        }
                    }

                    const result = await API.upload('/deposits/create.php', formData, submitBtn);
                    if (!result.success) {
                        RajaUI.error(result.message || 'Gagal mengirim setoran');
                        return;
                    }

                    RajaUI.success(`${result.message}. Total setor ${formatRupiah(result.data?.total_amount || 0)}.`);
                    this.selectedMemberIds = [];
                    this.selectedMemberDays = {};
                    this.load();
                });
            }
        },

        async showDepositForm() {
            const self = this;
            if (!self.readyMembers.length) {
                const readyRes = await self.fetchReadyMembers();
                if (!readyRes.success) {
                    RajaUI.error(readyRes.message || 'Gagal memuat daftar anggota siap setor');
                    return;
                }
            }

            if (self.readyMembers.length === 0) {
                RajaUI.warning('Belum ada pembayaran anggota yang siap disetorkan.');
                return;
            }

            const fields = [
                { name: 'payment_method', label: 'Metode Setor', type: 'select', required: true, value: 'transfer', options: [
                    { value: 'tunai', label: 'Tunai' },
                    { value: 'transfer', label: 'Transfer' }
                ] },
                { name: 'deposit_date', label: 'Tgl Setor', type: 'date', required: true, value: new Date().toISOString().slice(0, 10) },
                { name: 'description', label: 'Keterangan (Opsional)', type: 'textarea', placeholder: 'Keterangan setoran...' },
                { name: 'proof_photo', label: 'Bukti Transfer', type: 'file', required: true }
            ];

            const modal = RajaUI.formModal({
                title: 'Input Setoran',
                size: 'lg',
                submitText: 'Kirim Setoran',
                fields,
                onSubmit: async (data, btn, formData) => {
                    if (!self.selectedMemberIds.length) {
                        RajaUI.error('Pilih minimal 1 anggota yang mau disetorkan');
                        return false;
                    }

                    formData.set('member_ids', JSON.stringify(self.selectedMemberIds));
                    const selectedDayMap = {};
                    self.getSelectedReadyMembers().forEach(member => {
                        selectedDayMap[String(member.member_id)] = Number(member.selected_days || member.unpaid_days || 1);
                    });
                    formData.set('member_day_counts', JSON.stringify(selectedDayMap));

                    const methodInput = modal.element.querySelector('[name="payment_method"]');
                    const selectedMethod = methodInput ? methodInput.value : 'transfer';
                    formData.set('payment_method', selectedMethod);

                    const fileInput = document.querySelector('#rp-form-modal input[type="file"]');
                    if (fileInput && fileInput.files[0]) {
                        try {
                            const compressed = await RajaUI.compressImage(fileInput.files[0]);
                            formData.set('proof_photo', compressed);
                        } catch (err) {
                            formData.set('proof_photo', fileInput.files[0]);
                        }
                    } else if (selectedMethod !== 'transfer') {
                        formData.delete('proof_photo');
                    }

                    const result = await API.upload('/deposits/create.php', formData, btn);
                    if (result.success) {
                        const totalAmount = result.data?.total_amount || self.getSelectedSummary().totalAmount || 0;
                        RajaUI.success(`${result.message}. Total setor ${formatRupiah(totalAmount)}.`);
                        await RajaUI.requestNotificationPermission();
                        await RajaUI.notify({
                            title: 'Setoran Berhasil Dikirim',
                            body: 'Setoran Anda sudah masuk dan sedang menunggu verifikasi admin.',
                            tag: 'agent-deposit-created',
                            data: { url: API.path('/agen/index.html#deposit') }
                        });
                        self.selectedMemberIds = [];
                        self.selectedMemberDays = {};
                        self.load();
                    } else {
                        RajaUI.error(result.message);
                        return false;
                    }
                }
            });

            const formEl = modal.element.querySelector('#rp-modal-form');
            if (formEl) {
                self.composerSearchQuery = '';
                const picker = document.createElement('div');
                picker.className = 'deposit-composer';
                picker.innerHTML = `
                    <div class="deposit-composer-head">
                        <div class="deposit-composer-main">
                            <div class="deposit-composer-title-row">
                                <div class="deposit-composer-title">Pilih Pembayaran Anggota</div>
                                <span id="depositComposerCount" class="deposit-composer-count">0 dipilih</span>
                            </div>
                            <div class="deposit-composer-desc">Centang anggota yang pembayarannya ingin dimasukkan ke setoran ini, lalu sistem akan menghitung total setor otomatis.</div>
                            <div id="depositComposerMeta" class="deposit-composer-meta"></div>
                        </div>
                        <div class="deposit-composer-actions">
                            <button type="button" id="btnDepositSelectAll" class="agen-btn deposit-composer-btn select-all">Pilih Semua</button>
                            <button type="button" id="btnDepositClear" class="agen-btn deposit-composer-btn clear">Kosongkan</button>
                        </div>
                    </div>
                    <div class="deposit-composer-search">
                        <input type="search" id="depositMemberSearch" class="rp-form-input" placeholder="Cari nama anggota atau paket...">
                    </div>
                    <div id="depositSelectedSummary" class="deposit-composer-summary"></div>
                    <div id="depositReadyMemberList" class="deposit-composer-list"></div>
                `;
                formEl.insertBefore(picker, formEl.firstChild);
                self.refreshComposerList(modal.element);
            }

            const methodInput = modal.element.querySelector('[name="payment_method"]');
            const methodGroup = methodInput ? methodInput.closest('.rp-form-group') : null;
            const proofInput = modal.element.querySelector('input[name="proof_photo"]');
            const proofGroup = proofInput ? proofInput.closest('.rp-form-group') : null;
            const proofLabel = proofGroup ? proofGroup.querySelector('.rp-form-label') : null;
            let methodInfo = modal.element.querySelector('#depositMethodInfo');

            if (methodGroup && !methodInfo) {
                methodInfo = document.createElement('div');
                methodInfo.id = 'depositMethodInfo';
                methodInfo.className = 'deposit-method-info';
                methodGroup.appendChild(methodInfo);
            }

            const syncProofField = () => {
                if (!methodInput || !proofInput || !proofGroup || !proofLabel) return;
                const isTransfer = methodInput.value === 'transfer';
                proofInput.required = isTransfer;
                proofLabel.innerHTML = isTransfer
                    ? 'Bukti Transfer <span class="text-red-400">*</span>'
                    : 'Bukti Setor (Opsional)';
                proofGroup.style.display = 'block';
                if (methodInfo) {
                    methodInfo.innerHTML = isTransfer
                        ? '<strong style="color:#1D4ED8">Transfer:</strong> upload bukti transfer agar owner bisa memverifikasi setoran lebih cepat.'
                        : '<strong style="color:#166534">Tunai:</strong> bukti foto opsional. Anda tetap bisa menambahkan foto jika perlu dokumentasi.';
                }
            };

            if (methodInput) {
                methodInput.addEventListener('change', syncProofField);
                syncProofField();
            }
        }
    },

    // ==========================================
    // FINANCE (KEUANGAN)
    // ==========================================
    finance: {
        async load() {
            const content = document.getElementById('appContent');
            content.innerHTML = '<div class="animate-fade-in"><p style="color:#9CA3AF;text-align:center;padding:2rem">Memuat data keuangan...</p></div>';

            const result = await API.get('/dashboard/agent.php');
            if (!result.success) {
                content.innerHTML = RajaUI.emptyState(result.message || 'Gagal memuat data keuangan');
                return;
            }

            const data = result.data || {};
            const membersSummary = data.members?.summary_all || {};
            const depositSummary = data.deposits || {};
            const syncSummary = data.sync || {};

            const totalMustDeposit = Number(
                syncSummary.member_total_paid
                ?? membersSummary.total_paid
                ?? 0
            );
            const totalDeposited = Number(
                syncSummary.verified_deposit_total
                ?? depositSummary.total_verified_all
                ?? data.total_deposits_all
                ?? 0
            );
            const remainingPayment = Number(
                syncSummary.remaining_to_deposit
                ?? Math.max(0, totalMustDeposit - totalDeposited)
            );

            content.innerHTML = `
                <div class="animate-fade-in">
                    <div class="section-card">
                        <h3 class="section-title">Keuangan Setoran</h3>
                        <div style="display:grid;gap:0.75rem">
                            <div style="padding:0.9rem 1rem;border-radius:14px;background:#EFF6FF;border:1px solid #BFDBFE">
                                <div style="font-size:0.78rem;color:#1D4ED8;margin-bottom:0.2rem;font-weight:700">Total Uang yang Harus Disetorkan</div>
                                <div style="font-size:1.24rem;line-height:1.2;color:#1E3A8A;font-weight:900">${formatRupiah(totalMustDeposit)}</div>
                            </div>
                            <div style="padding:0.9rem 1rem;border-radius:14px;background:#ECFDF5;border:1px solid #BBF7D0">
                                <div style="font-size:0.78rem;color:#166534;margin-bottom:0.2rem;font-weight:700">Uang yang Sudah Disetorkan</div>
                                <div style="font-size:1.24rem;line-height:1.2;color:#166534;font-weight:900">${formatRupiah(totalDeposited)}</div>
                            </div>
                            <div style="padding:0.9rem 1rem;border-radius:14px;background:#FEF2F2;border:1px solid #FECACA">
                                <div style="font-size:0.78rem;color:#B91C1C;margin-bottom:0.2rem;font-weight:700">Sisa Pembayaran</div>
                                <div style="font-size:1.24rem;line-height:1.2;color:#991B1B;font-weight:900">${formatRupiah(remainingPayment)}</div>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }
    },

    // ==========================================
    // DEPOSIT STATUS PAGES
    // ==========================================
    depositReceived: {
        async load() {
            await AgenPages.deposit.renderStatusPage('verified', 'Setoran Diterima');
        }
    },
    depositPending: {
        async load() {
            await AgenPages.deposit.renderStatusPage('pending', 'Setoran Pending');
        }
    },
    depositRejected: {
        async load() {
            await AgenPages.deposit.renderStatusPage('rejected', 'Setoran Ditolak');
        }
    },

    // ==========================================
    // MEMBERS (ANGGOTA)
    // ==========================================
    members: {
        members: [],
        packages: [],
        resellers: [],
        summary: null,
        showAll: false,
        searchQuery: '',

        getMemberById(memberId) {
            return this.members.find(m => String(m.id) === String(memberId)) || null;
        },

        getFilteredMembers() {
            const keyword = (this.searchQuery || '').trim().toLowerCase();
            if (!keyword) return this.members;
            return this.members.filter(member => {
                const haystack = [member.name, member.package_name, member.phone]
                    .filter(Boolean).join(' ').toLowerCase();
                return haystack.includes(keyword);
            });
        },

        async fetchData() {
            const endpoint = this.showAll ? '/members/list.php?all=1' : '/members/list.php';
            const result = await API.get(endpoint);
            if (!result.success) return result;

            this.members = result.data?.members || [];
            this.packages = result.data?.packages || [];
            this.resellers = result.data?.resellers || [];
            this.summary = result.data?.summary || {
                total_members: 0,
                total_paid: 0,
                total_undeposited: 0,
                total_deposited: 0,
                total_target: 0,
                total_remaining: 0,
                percentage: 0
            };

            return result;
        },

        renderMemberCards() {
            const filteredMembers = this.getFilteredMembers();

            if (!this.members.length) {
                return RajaUI.emptyState('Belum ada anggota. Tambahkan anggota pertama Anda.');
            }

            if (!filteredMembers.length) {
                return RajaUI.emptyState('Anggota tidak ditemukan. Coba kata kunci lain.');
            }

            return filteredMembers.map(member => {
                const percentage = Number(member.percentage || 0);
                const pct = Math.min(percentage, 100);
                const color = pct >= 100 ? '#16A34A' : pct >= 50 ? '#F59E0B' : '#DC2626';
                const canPay = member.status === 'active';
                const progressBg = pct >= 100 ? '#ECFDF5' : pct >= 50 ? '#FFF7ED' : '#FEF2F2';
                const remainingAmount = Number(member.remaining_amount || 0);
                const remainingDays = Number(member.remaining_days || 0);
                const paidDays = Number(member.paid_days || 0);
                const targetDays = Number(member.target_days || 0);
                const undepositedDays = Number(member.undeposited_days || 0);
                const undepositedAmount = Number(member.undeposited_amount || 0);
                const lastPaymentText = member.last_payment_date ? formatDate(member.last_payment_date) : 'Belum ada pembayaran';
                const progressNote = pct >= 100
                    ? 'Target selesai'
                    : `${remainingDays} hari lagi &middot; ${formatRupiah(remainingAmount)} tersisa`;
                const undepositedBg = undepositedAmount > 0 ? '#FEF2F2' : '#ECFDF5';
                const undepositedBorder = undepositedAmount > 0 ? '#FECACA' : '#BBF7D0';
                const undepositedTitleColor = undepositedAmount > 0 ? '#B91C1C' : '#166534';
                const undepositedValueColor = undepositedAmount > 0 ? '#991B1B' : '#166534';
                const memberMeta = [
                    member.start_date ? `Mulai ${formatDate(member.start_date)}` : '',
                    member.phone ? member.phone : ''
                ].filter(Boolean).join(' &middot; ');

                return `
                    <div class="section-card" style="margin-bottom:0.85rem;padding:1rem;border:1px solid #EEF2F7;box-shadow:0 8px 24px rgba(15,23,42,0.06)">
                        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.75rem;margin-bottom:0.75rem">
                            <div style="min-width:0;flex:1">
                                <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;margin-bottom:0.35rem">
                                    <h4 style="font-size:1rem;font-weight:800;color:#111827;margin:0">${member.name}</h4>
                                    ${RajaUI.statusBadge(member.status)}
                                </div>
                                <div style="display:flex;flex-wrap:wrap;gap:0.4rem;align-items:center">
                                    <span style="display:inline-flex;align-items:center;padding:0.28rem 0.6rem;border-radius:999px;background:#F8FAFC;border:1px solid #E2E8F0;font-size:0.73rem;font-weight:700;color:#475569">${member.package_name || 'Tanpa paket'}</span>
                                    <span style="font-size:0.74rem;color:#64748B">${memberMeta}</span>
                                </div>
                            </div>
                            <div style="min-width:102px;padding:0.7rem 0.8rem;border-radius:16px;background:${progressBg};text-align:right;border:1px solid rgba(15,23,42,0.06)">
                                <div style="font-size:0.7rem;color:#6B7280">Progress</div>
                                <div style="font-size:1.35rem;line-height:1.05;font-weight:800;color:${color}">${percentage}%</div>
                                <div style="font-size:0.7rem;color:#6B7280;margin-top:0.2rem">${paidDays}/${targetDays} hari</div>
                            </div>
                        </div>

                        <div class="progress-bar" style="height:10px;margin-bottom:0.45rem;background:#E5E7EB">
                            <div class="progress-fill" style="width:${pct}%;background:${color}"></div>
                        </div>
                        <div style="font-size:0.74rem;color:${pct >= 100 ? '#166534' : '#6B7280'};margin-bottom:0.85rem">${progressNote}</div>

                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.55rem;margin-bottom:0.8rem">
                            <div style="padding:0.75rem;border-radius:14px;background:#F8FAFC;border:1px solid #E2E8F0">
                                <div style="font-size:0.71rem;color:#64748B;margin-bottom:0.2rem">Total Bayar (Semua)</div>
                                <div style="font-size:0.92rem;font-weight:800;color:#111827">${formatRupiah(member.total_paid || 0)}</div>
                            </div>
                            <div style="padding:0.75rem;border-radius:14px;background:#FFF7ED;border:1px solid #FED7AA">
                                <div style="font-size:0.71rem;color:#9A3412;margin-bottom:0.2rem">Sisa Bayar</div>
                                <div style="font-size:0.92rem;font-weight:800;color:#C2410C">${formatRupiah(remainingAmount)}</div>
                            </div>
                            <div style="padding:0.75rem;border-radius:14px;background:#EFF6FF;border:1px solid #BFDBFE">
                                <div style="font-size:0.71rem;color:#1D4ED8;margin-bottom:0.2rem">Setor / Hari</div>
                                <div style="font-size:0.9rem;font-weight:800;color:#1E3A8A">${formatRupiah(member.daily_amount || 0)}</div>
                            </div>
                            <div style="padding:0.75rem;border-radius:14px;background:#F0FDF4;border:1px solid #BBF7D0">
                                <div style="font-size:0.71rem;color:#166534;margin-bottom:0.2rem">Target</div>
                                <div style="font-size:0.9rem;font-weight:800;color:#166534">${formatRupiah(member.target_total || 0)}</div>
                            </div>
                        </div>

                        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.65rem;flex-wrap:wrap;margin-bottom:0.85rem;padding:0.7rem 0.85rem;border-radius:14px;background:${undepositedBg};border:1px solid ${undepositedBorder}">
                            <div>
                                <div style="font-size:0.72rem;color:${undepositedTitleColor};margin-bottom:0.16rem">Belum Disetor ke Owner</div>
                                <div style="font-size:0.84rem;font-weight:700;color:${undepositedValueColor}">
                                    ${undepositedDays} hari &middot; ${formatRupiah(undepositedAmount)}
                                </div>
                            </div>
                            <div style="font-size:0.72rem;color:${undepositedTitleColor};font-weight:800">
                                ${undepositedAmount > 0 ? 'Perlu disetor' : 'Sudah tersetor semua'}
                            </div>
                        </div>

                        <div style="display:flex;justify-content:space-between;gap:0.65rem;flex-wrap:wrap;align-items:center;margin-bottom:0.85rem;padding:0.8rem 0.85rem;border-radius:14px;background:#FCFCFD;border:1px solid #F1F5F9">
                            <div>
                                <div style="font-size:0.71rem;color:#64748B;margin-bottom:0.2rem">Bayar Terakhir</div>
                                <div style="font-size:0.82rem;font-weight:700;color:#0F172A">${lastPaymentText}</div>
                            </div>
                            <div style="text-align:right">
                                <div style="font-size:0.71rem;color:#64748B;margin-bottom:0.2rem">Sisa Hari</div>
                                <div style="font-size:0.82rem;font-weight:700;color:${remainingDays === 0 ? '#166534' : '#B45309'}">${remainingDays} hari</div>
                            </div>
                        </div>

                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.45rem">
                            <button type="button" class="agen-btn" style="grid-column:1 / -1;width:100%;padding:0.65rem 0.75rem;background:${canPay ? 'linear-gradient(135deg,#DC2626,#B91C1C)' : '#E5E7EB'};color:${canPay ? 'white' : '#6B7280'}" onclick="AgenPages.members.showPaymentForm(${member.id})" ${canPay ? '' : 'disabled'}>
                                Catat Bayar
                            </button>
                            <button type="button" class="agen-btn" style="width:100%;padding:0.65rem 0.75rem;background:#F3F4F6;color:#374151" onclick="AgenPages.members.showHistory(${member.id})">
                                Riwayat
                            </button>
                            <button type="button" class="agen-btn" style="width:100%;padding:0.65rem 0.75rem;background:#FEF3C7;color:#92400E" onclick="AgenPages.members.showForm(${member.id})">
                                Edit
                            </button>
                        </div>
                    </div>
                `;
            }).join('');
        },

        async load() {
            const content = document.getElementById('appContent');
            content.innerHTML = '<div class="animate-fade-in"><p style="color:#9CA3AF;text-align:center;padding:2rem">Memuat data anggota...</p></div>';

            const result = await this.fetchData();
            if (!result.success) {
                content.innerHTML = RajaUI.emptyState(result.message || 'Gagal memuat data anggota');
                return;
            }

            const summary = this.summary || {
                total_members: 0,
                total_paid: 0,
                total_undeposited: 0,
                total_deposited: 0,
                total_target: 0,
                total_remaining: 0,
                percentage: 0
            };

            content.innerHTML = `
                <div class="animate-fade-in">
                    <div class="section-card" style="background:linear-gradient(135deg,#111827,#1F2937);color:white">
                        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.8rem">
                            <h3 style="font-size:1rem;font-weight:800;margin:0;color:white">Rekap Anggota</h3>
                            <span style="font-size:1.15rem;font-weight:800;color:#FCD34D">${summary.percentage || 0}%</span>
                        </div>
                        <div class="progress-bar" style="height:8px;background:rgba(255,255,255,0.2);margin-bottom:0.8rem">
                            <div class="progress-fill" style="width:${Math.min(summary.percentage || 0, 100)}%;background:linear-gradient(90deg,#FCD34D,#F59E0B)"></div>
                        </div>
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.5rem;font-size:0.8rem">
                            <div>Total Anggota: <strong>${summary.total_members || 0}</strong></div>
                            <div>Total Terbayar: <strong>${formatRupiah(summary.total_paid || 0)}</strong></div>
                            <div>Sudah Disetor Owner: <strong>${formatRupiah(summary.total_deposited || 0)}</strong></div>
                            <div>Belum Disetor Owner: <strong>${formatRupiah(summary.total_undeposited || 0)}</strong></div>
                            <div>Total Target: <strong>${formatRupiah(summary.total_target || 0)}</strong></div>
                            <div>Sisa Total: <strong>${formatRupiah(summary.total_remaining || 0)}</strong></div>
                        </div>
                    </div>

                    <div class="section-card">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.6rem;margin-bottom:0.8rem">
                            <h3 class="section-title" style="margin:0">Daftar Anggota</h3>
                            <button type="button" class="agen-btn agen-btn-primary" id="btnAddMember" style="width:auto;padding:0.6rem 0.8rem">+ Anggota</button>
                        </div>

                        <label style="display:flex;align-items:center;gap:0.45rem;font-size:0.78rem;color:#6B7280;margin-bottom:0.8rem;cursor:pointer">
                            <input type="checkbox" id="toggleAllMembers" ${this.showAll ? 'checked' : ''}>
                            Tampilkan anggota nonaktif juga
                        </label>

                        <div class="rp-search-wrap full" style="margin-bottom:0.85rem">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            <input
                                type="search"
                                id="memberSearchInput"
                                class="rp-search-input"
                                placeholder="Cari nama anggota, paket, atau no HP..."
                            >
                        </div>

                        <div id="memberListWrap">
                            ${this.renderMemberCards()}
                        </div>
                    </div>
                </div>
            `;

            document.getElementById('btnAddMember').addEventListener('click', () => this.showForm());
            document.getElementById('toggleAllMembers').addEventListener('change', async (e) => {
                this.showAll = e.target.checked;
                await this.load();
            });

            const memberSearchInput = document.getElementById('memberSearchInput');
            const memberListWrap = document.getElementById('memberListWrap');
            if (memberSearchInput) {
                memberSearchInput.value = this.searchQuery || '';
            }
            memberSearchInput?.addEventListener('input', (e) => {
                this.searchQuery = e.target.value || '';
                if (memberListWrap) {
                    memberListWrap.innerHTML = this.renderMemberCards();
                }
            });
        },

        showForm(memberId = null) {
            const member = memberId ? this.getMemberById(memberId) : null;
            const isEdit = !!member;
            const packageOptions = (this.packages || []).map(p => ({
                value: p.id,
                label: `${p.name} - ${formatRupiah(p.daily_payment || 0)}/hari`
            }));

            if (isEdit && packageOptions.length === 0 && Number(member?.package_id || 0) > 0) {
                packageOptions.push({
                    value: member.package_id,
                    label: member.package_name || `Paket #${member.package_id}`
                });
            }

            if (!isEdit && packageOptions.length === 0) {
                RajaUI.warning('Belum ada paket aktif di akun Anda. Minta owner menambahkan paket terlebih dahulu.');
                return;
            }

            const today = new Date().toISOString().slice(0, 10);
            const requiredProfileFields = !isEdit;
            const fields = [
                { name: 'reseller_name', label: 'Nama Reseller (Opsional)', type: 'text', value: member?.reseller_name || '', required: false, placeholder: 'Kosongkan jika anggota langsung' },
                { name: 'name', label: 'Nama Anggota', type: 'text', value: member?.name || '', required: true, placeholder: 'Masukkan nama anggota' },
                { name: 'phone', label: 'No HP', type: 'text', value: member?.phone || '', required: requiredProfileFields, placeholder: '08xxxxxxxxxx' },
                {
                    name: 'package_id',
                    label: 'Jenis Paket',
                    type: 'select',
                    value: member?.package_id || '',
                    required: true,
                    options: packageOptions
                }
            ];

            if (!isEdit) {
                fields.push({
                    name: 'start_date',
                    label: 'Tanggal Mulai',
                    type: 'date',
                    value: today,
                    required: true
                });
            } else {
                fields.push({
                    name: 'status',
                    label: 'Status',
                    type: 'select',
                    value: member.status || 'active',
                    options: [
                        { value: 'active', label: 'Aktif' },
                        { value: 'inactive', label: 'Nonaktif' }
                    ]
                });
            }

            const modal = RajaUI.formModal({
                title: isEdit ? 'Edit Anggota' : 'Tambah Anggota',
                submitText: isEdit ? 'Perbarui' : 'Simpan',
                fields,
                onSubmit: async (data, btn) => {
                    const endpoint = isEdit ? '/members/update.php' : '/members/create.php';
                    const selectedPackageId = parseInt(data.package_id || '0', 10);
                    if (selectedPackageId <= 0) {
                        RajaUI.error('Paket anggota wajib dipilih');
                        return false;
                    }
                    data.package_id = selectedPackageId;
                    if (isEdit) data.id = member.id;
                    const result = await API.post(endpoint, data, btn);

                    if (result.success) {
                        RajaUI.toast(result.message, 'success', 4500);
                        const activePage = (window.location.hash || '#dashboard').replace('#', '') || 'dashboard';
                        if (AgenPages[activePage] && typeof AgenPages[activePage].load === 'function') {
                            await AgenPages[activePage].load();
                        } else {
                            await this.load();
                        }
                    } else {
                        RajaUI.error(result.message || 'Gagal menyimpan data anggota');
                        return false;
                    }
                }
            });

            AgenPages.dashboard.attachResellerDatalist(modal?.element, this.resellers || AgenPages.dashboard.resellersCache);

            if (isEdit && modal?.element) {
                const pkgSelect = modal.element.querySelector('select[name="package_id"]');
                const pkgGroup = pkgSelect?.closest('.rp-form-group');
                if (pkgSelect && pkgGroup) {
                    const previewBox = document.createElement('div');
                    previewBox.id = 'memberPackageConversionPreview';
                    previewBox.style.cssText = 'display:none;margin-top:0.55rem;padding:0.75rem 0.85rem;border-radius:12px;background:#EFF6FF;border:1px solid #BFDBFE;font-size:0.78rem;line-height:1.5;color:#1E3A8A';
                    pkgGroup.appendChild(previewBox);

                    const updateConversionPreview = () => {
                        const nextPkgId = parseInt(pkgSelect.value || '0', 10);
                        const oldPkgId = parseInt(member.package_id || '0', 10);
                        const totalPaid = Number(member.total_paid || 0);
                        const oldPaidDays = Number(member.paid_days || 0);
                        const oldDaily = Number(member.daily_amount || 0);

                        if (!nextPkgId || nextPkgId === oldPkgId || totalPaid <= 0) {
                            previewBox.style.display = 'none';
                            previewBox.innerHTML = '';
                            return;
                        }

                        const nextPkg = (this.packages || []).find(p => Number(p.id) === nextPkgId);
                        if (!nextPkg) {
                            previewBox.style.display = 'none';
                            return;
                        }

                        const nextDaily = Number(nextPkg.daily_payment || 0) > 0
                            ? Number(nextPkg.daily_payment)
                            : (Number(nextPkg.total_days || 0) > 0 ? Number(nextPkg.price || 0) / Number(nextPkg.total_days) : 0);

                        if (nextDaily <= 0 || Math.abs(nextDaily - oldDaily) <= 0.0001) {
                            previewBox.style.display = 'none';
                            return;
                        }

                        const totalCents = Math.round(totalPaid * 100);
                        const dailyCents = Math.round(nextDaily * 100);
                        const newPaidDays = dailyCents > 0 ? Math.floor(totalCents / dailyCents) : 0;
                        const remainder = dailyCents > 0 ? Math.round((totalCents % dailyCents)) / 100 : 0;
                        const remainderNote = remainder > 0
                            ? `<div style="margin-top:0.2rem;color:#9A3412">Sisa pecahan <strong>${formatRupiah(remainder)}</strong> tetap tersimpan di total bayar (otomatis terhitung saat pembayaran berikutnya).</div>`
                            : '';

                        previewBox.style.display = 'block';
                        previewBox.innerHTML = `
                            <div style="font-weight:800;margin-bottom:0.2rem">Konversi Hari Otomatis</div>
                            <div>Uang sudah masuk: <strong>${formatRupiah(totalPaid)}</strong></div>
                            <div>Tarif baru: <strong>${formatRupiah(nextDaily)}/hari</strong></div>
                            <div>Hari/nomer: <strong>${oldPaidDays} hari</strong> &rarr; <strong style="color:#166534">${newPaidDays} hari</strong></div>
                            ${remainderNote}
                        `;
                    };

                    pkgSelect.addEventListener('change', updateConversionPreview);
                    updateConversionPreview();
                }
            }
        },

        showPaymentForm(memberId) {
            const member = this.getMemberById(memberId);
            if (!member) {
                RajaUI.error('Data anggota tidak ditemukan');
                return;
            }

            if (member.status !== 'active') {
                RajaUI.warning('Anggota nonaktif tidak bisa dicatat pembayarannya');
                return;
            }

            const today = new Date().toISOString().slice(0, 10);
            const modal = RajaUI.formModal({
                title: `Catat Bayar - ${member.name}`,
                submitText: 'Simpan Pembayaran',
                fields: [
                    { name: 'payment_date', label: 'Tanggal Bayar', type: 'date', value: today, required: true },
                    { name: 'amount', label: 'Nominal Pembayaran / Hari (Rp)', type: 'number', value: member.daily_amount || 0, required: true, placeholder: '0' },
                    { name: 'day_count', label: 'Jumlah Hari', type: 'integer', value: 1, required: true, min: 1, step: 1 },
                    { name: 'description', label: 'Keterangan', type: 'textarea', placeholder: 'Opsional' }
                ],
                onSubmit: async (data, btn) => {
                    const dayCount = parseInt(data.day_count || '1', 10);
                    const unitAmount = parseRupiahInput(String(data.amount || 0));

                    if (dayCount <= 0) {
                        RajaUI.error('Jumlah hari minimal 1');
                        return false;
                    }
                    if (unitAmount <= 0) {
                        RajaUI.error('Nominal bayar per hari harus lebih dari 0');
                        return false;
                    }

                    data.member_id = member.id;
                    data.day_count = dayCount;
                    data.amount = unitAmount;
                    const result = await API.post('/members/pay.php', data, btn);
                    if (result.success) {
                        const undepositedDays = Number(result.data?.undeposited_days || 0);
                        const undepositedAmount = Number(result.data?.undeposited_amount || 0);
                        RajaUI.toast(
                            `${result.message}. Input baru: ${formatRupiah(result.data?.amount || 0)}. Belum disetor ke owner: ${undepositedDays} hari (${formatRupiah(undepositedAmount)}).`,
                            'success'
                        );
                        await this.load();
                    } else {
                        RajaUI.error(result.message || 'Gagal menyimpan pembayaran');
                        return false;
                    }
                }
            });

            const dayInput = modal.element.querySelector('input[name="day_count"]');
            const amountInput = modal.element.querySelector('input[name="amount"]');
            const dayGroup = dayInput?.closest('.rp-form-group');
            const dayLabel = dayGroup?.querySelector('.rp-form-label');

            if (!dayInput || !amountInput || !dayGroup) return;

            dayInput.setAttribute('min', '1');
            dayInput.value = String(Math.max(1, parseInt(dayInput.value || '1', 10)));
            dayInput.style.display = 'none';

            if (dayLabel) {
                dayLabel.style.marginBottom = '0.55rem';
            }

            const stepper = document.createElement('div');
            stepper.style.cssText = 'display:grid;grid-template-columns:42px 1fr 42px;align-items:center;gap:0.55rem';
            stepper.innerHTML = `
                <button type="button" id="memberDayMinus" class="agen-btn" style="width:42px;height:42px;padding:0;background:#F3F4F6;color:#111827;font-size:1.35rem;font-weight:800;line-height:1">-</button>
                <div id="memberDayValue" style="height:42px;border:2px solid #E5E7EB;border-radius:12px;background:#F9FAFB;display:flex;align-items:center;justify-content:center;font-size:0.95rem;font-weight:700;color:#111827">1 hari</div>
                <button type="button" id="memberDayPlus" class="agen-btn" style="width:42px;height:42px;padding:0;background:#FEE2E2;color:#B91C1C;font-size:1.35rem;font-weight:800;line-height:1">+</button>
            `;
            dayGroup.appendChild(stepper);

            const totalBox = document.createElement('div');
            totalBox.style.cssText = 'margin-top:0.6rem;padding:0.75rem 0.85rem;background:#F0FDF4;border:1px solid #BBF7D0;border-radius:12px;font-size:0.82rem;line-height:1.5;color:#14532D';
            dayGroup.appendChild(totalBox);

            const getSafeDayCount = () => {
                const parsed = parseInt(dayInput.value || '1', 10);
                return parsed > 0 ? parsed : 1;
            };

            const getSafeUnitAmount = () => {
                const parsed = parseRupiahInput(amountInput.value || '0');
                return parsed > 0 ? parsed : 0;
            };

            const renderTotal = () => {
                const dayCount = getSafeDayCount();
                const unitAmount = getSafeUnitAmount();
                const totalAmount = unitAmount * dayCount;
                dayInput.value = String(dayCount);
                const dayValue = stepper.querySelector('#memberDayValue');
                if (dayValue) {
                    dayValue.textContent = `${dayCount} hari`;
                }
                totalBox.innerHTML = `
                    <div>Nominal Pembayaran / Hari: <strong>${formatRupiah(unitAmount)}</strong></div>
                    <div>Jumlah Hari: <strong>${dayCount} hari</strong></div>
                    <div style="font-weight:800;color:#166534">Total yang Harus Dibayar: ${formatRupiah(totalAmount)}</div>
                `;
            };

            stepper.querySelector('#memberDayMinus')?.addEventListener('click', () => {
                dayInput.value = String(Math.max(1, getSafeDayCount() - 1));
                renderTotal();
            });
            stepper.querySelector('#memberDayPlus')?.addEventListener('click', () => {
                dayInput.value = String(getSafeDayCount() + 1);
                renderTotal();
            });

            dayInput.addEventListener('input', renderTotal);
            amountInput.addEventListener('input', renderTotal);
            renderTotal();
        },

        showEditPaymentForm(memberId, paymentId, currentDayCount = 1, currentAmount = 0, isDeposited = false) {
            if (isDeposited) {
                RajaUI.warning('Pembayaran yang sudah masuk setoran tidak bisa diubah jumlah harinya');
                return;
            }

            const safeDayCount = Math.max(1, parseInt(currentDayCount || 1, 10));
            const safeTotalAmount = Number(currentAmount || 0);
            const unitAmount = safeDayCount > 0 ? (safeTotalAmount / safeDayCount) : 0;

            if (unitAmount <= 0) {
                RajaUI.error('Nominal pembayaran per hari tidak valid');
                return;
            }

            let dayCount = safeDayCount;

            const modalRef = RajaUI.modal({
                title: 'Ubah Hari Pembayaran',
                icon: 'info',
                size: 'md',
                confirmText: 'Tutup',
                html: `
                    <div style="text-align:left">
                        <div style="padding:0.72rem 0.82rem;border:1px solid #E2E8F0;border-radius:12px;background:#F8FAFC;margin-bottom:0.8rem">
                            <div style="font-size:0.78rem;color:#64748B;margin-bottom:0.16rem">Nominal per hari</div>
                            <div style="font-size:0.96rem;font-weight:800;color:#1D4ED8">${formatRupiah(unitAmount)}</div>
                        </div>

                        <div style="margin-bottom:0.8rem">
                            <div style="font-size:0.8rem;font-weight:700;color:#374151;margin-bottom:0.45rem">Jumlah Hari</div>
                            <div style="display:flex;align-items:center;justify-content:center;gap:0.8rem;border:1px solid #E5E7EB;border-radius:12px;padding:0.55rem;background:#FFFFFF">
                                <button type="button" data-step="minus" style="width:34px;height:34px;border:none;border-radius:9px;background:#F3F4F6;color:#374151;font-size:1.25rem;line-height:1;cursor:pointer">-</button>
                                <span id="editPayDayCount" style="min-width:70px;text-align:center;font-size:1.18rem;font-weight:900;color:#111827">${safeDayCount}</span>
                                <button type="button" data-step="plus" style="width:34px;height:34px;border:none;border-radius:9px;background:#FEE2E2;color:#B91C1C;font-size:1.25rem;line-height:1;cursor:pointer">+</button>
                            </div>
                        </div>

                        <div style="padding:0.8rem 0.9rem;border-radius:12px;background:linear-gradient(135deg,#EFF6FF,#F8FAFC);border:1px solid #BFDBFE;margin-bottom:0.85rem">
                            <div style="font-size:0.76rem;color:#1E40AF;margin-bottom:0.2rem">Total pembayaran baru</div>
                            <div id="editPayTotalAmount" style="font-size:1.22rem;font-weight:900;color:#1D4ED8">${formatRupiah(unitAmount * safeDayCount)}</div>
                        </div>

                        <button type="button" id="btnSubmitEditPayDay" class="agen-btn agen-btn-primary" style="margin-top:0">Simpan Perubahan</button>
                    </div>
                `
            });

            const modalEl = document.getElementById('rp-modal');
            if (!modalEl) return;

            const dayCountEl = modalEl.querySelector('#editPayDayCount');
            const totalAmountEl = modalEl.querySelector('#editPayTotalAmount');
            const minusBtn = modalEl.querySelector('[data-step="minus"]');
            const plusBtn = modalEl.querySelector('[data-step="plus"]');
            const submitBtn = modalEl.querySelector('#btnSubmitEditPayDay');

            const updateView = () => {
                const safe = Math.max(1, Math.min(365, dayCount));
                dayCount = safe;
                if (dayCountEl) dayCountEl.textContent = String(safe);
                if (totalAmountEl) totalAmountEl.textContent = formatRupiah(unitAmount * safe);
            };

            if (minusBtn) {
                minusBtn.addEventListener('click', () => {
                    dayCount -= 1;
                    updateView();
                });
            }
            if (plusBtn) {
                plusBtn.addEventListener('click', () => {
                    dayCount += 1;
                    updateView();
                });
            }

            if (submitBtn) {
                submitBtn.addEventListener('click', async () => {
                    submitBtn.disabled = true;
                    const oldText = submitBtn.textContent;
                    submitBtn.textContent = 'Menyimpan...';

                    const result = await API.post('/members/update-payment.php', {
                        payment_id: paymentId,
                        day_count: dayCount
                    });

                    submitBtn.disabled = false;
                    submitBtn.textContent = oldText;

                    if (!result.success) {
                        RajaUI.error(result.message || 'Gagal memperbarui jumlah hari');
                        return;
                    }

                    const oldDay = Number(result.data?.old_day_count || safeDayCount);
                    const changedDay = Number(result.data?.new_day_count || dayCount);
                    const newAmount = Number(result.data?.new_amount || 0);
                    RajaUI.toast(`Jumlah hari diperbarui: ${oldDay} -> ${changedDay}. Total: ${formatRupiah(newAmount)}.`, 'success');

                    modalRef.close();
                    const activePage = (window.location.hash || '#dashboard').replace('#', '') || 'dashboard';
                    if (activePage === 'packages') {
                        await AgenPages.packages.load();
                    } else if (activePage === 'members') {
                        await this.load();
                    } else if (AgenPages[activePage] && typeof AgenPages[activePage].load === 'function') {
                        await AgenPages[activePage].load();
                    }
                });
            }

            updateView();
        },

        async showHistory(memberId) {
            const result = await API.get(`/members/payments.php?member_id=${memberId}`);
            if (!result.success) {
                RajaUI.error(result.message || 'Gagal memuat riwayat pembayaran');
                return;
            }

            const member = result.data.member;
            const payments = result.data.payments || [];

            const historyHtml = payments.length
                ? `
                    <div style="display:grid;gap:0.65rem;max-height:380px;overflow:auto;padding-right:0.15rem">
                        ${payments.map(p => {
                            const depositStatus = p.is_deposited
                                ? (p.deposit_status === 'verified' ? 'Sudah disetor (terverifikasi)' : 'Sudah disetor (menunggu verifikasi)')
                                : 'Belum disetor ke owner';
                            const statusBg = p.is_deposited
                                ? (p.deposit_status === 'verified' ? '#ECFDF5' : '#FEF3C7')
                                : '#FEF2F2';
                            const statusBorder = p.is_deposited
                                ? (p.deposit_status === 'verified' ? '#BBF7D0' : '#FDE68A')
                                : '#FECACA';
                            const statusColor = p.is_deposited
                                ? (p.deposit_status === 'verified' ? '#166534' : '#B45309')
                                : '#B91C1C';
                            const dayCountDisplay = Number(p.day_count ?? 0);
                            const canEditDayCount = !p.is_deposited;
                            const editActionHtml = canEditDayCount
                                ? `<button type="button" class="agen-btn" style="padding:0.7rem 0.8rem;background:#DBEAFE;color:#1D4ED8;font-size:0.86rem;font-weight:800;border-radius:14px" onclick="AgenPages.members.showEditPaymentForm(${member.id}, ${p.id}, ${dayCountDisplay || 1}, ${Number(p.amount || 0)}, false)">Ubah Hari</button>`
                                : '<span style="font-size:0.72rem;color:#6B7280">Hari terkunci karena sudah masuk setoran</span>';
                            return `
                            <div style="border:1px solid #E5E7EB;border-radius:14px;padding:0.95rem;background:#FFFFFF;box-shadow:0 1px 2px rgba(15,23,42,0.04)">
                                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.75rem;margin-bottom:0.38rem">
                                    <div>
                                        <div style="font-size:1rem;font-weight:800;color:#111827">${formatDate(p.payment_date)}</div>
                                        <div style="font-size:0.92rem;color:#6B7280">${dayCountDisplay} hari pembayaran</div>
                                    </div>
                                    <div style="font-size:1.05rem;font-weight:800;color:#16A34A;text-align:right">${formatRupiah(p.amount)}</div>
                                </div>
                                <div style="display:inline-flex;align-items:center;padding:0.32rem 0.7rem;border-radius:999px;background:${statusBg};border:1px solid ${statusBorder};font-size:0.85rem;font-weight:800;color:${statusColor};margin:0.28rem 0 0.48rem">
                                    ${depositStatus}
                                </div>
                                <div style="font-size:0.95rem;color:#4B5563;line-height:1.5">
                                    Keterangan: <strong style="color:#1F2937">${p.description || '-'}</strong>
                                </div>
                                <div style="margin-top:0.72rem;display:flex;justify-content:flex-end">
                                    ${editActionHtml}
                                </div>
                            </div>
                            `;
                        }).join('')}
                    </div>
                `
                : RajaUI.emptyState('Belum ada pembayaran untuk anggota ini');

            RajaUI.modal({
                title: `Riwayat Pembayaran - ${member.name}`,
                icon: 'info',
                size: 'lg',
                confirmText: 'Tutup',
                html: `
                    <div style="text-align:left">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.6rem;margin-bottom:0.7rem">
                            <div style="font-size:1.12rem;font-weight:900;color:#111827">Riwayat Pembayaran</div>
                            <div style="font-size:0.95rem;color:#6B7280">${payments.length} transaksi</div>
                        </div>
                        ${historyHtml}
                    </div>
                `
            });
        }
    },

    // ==========================================
    // PACKAGES
    // ==========================================
    packages: {
        members: [],
        packageProductMap: new Map(),
        searchQuery: '',

        showProductsModal(packageName, productNames) {
            const products = String(productNames || '')
                .split(',')
                .map((p) => p.trim())
                .filter(Boolean);

            const html = products.length > 0
                ? `
                    <ol style="margin:0;padding-left:1.2rem;color:#334155;font-size:0.86rem;line-height:1.65">
                        ${products.map((product) => `<li>${product}</li>`).join('')}
                    </ol>
                `
                : '<p style="margin:0;color:#6B7280;font-size:0.85rem">Produk paket belum diatur oleh admin.</p>';

            RajaUI.modal({
                title: `Produk Paket - ${packageName}`,
                icon: 'info',
                size: 'md',
                confirmText: 'Tutup',
                html: `<div style="text-align:left">${html}</div>`
            });
        },

        showPaymentModal(memberId) {
            const member = (this.members || []).find((m) => Number(m.id) === Number(memberId));
            if (!member) {
                RajaUI.error('Data anggota tidak ditemukan');
                return;
            }

            if ((member.status || 'active') !== 'active') {
                RajaUI.warning('Anggota nonaktif tidak bisa ditambahkan pembayaran');
                return;
            }

            const unitAmount = Number(member.daily_amount || 0);
            if (unitAmount <= 0) {
                RajaUI.warning('Nominal harian anggota belum valid. Periksa data paket/anggota.');
                return;
            }

            let dayCount = 1;
            let paymentMethod = 'tunai';

            const modalRef = RajaUI.modal({
                title: `Tambah Pembayaran - ${member.name}`,
                icon: 'info',
                size: 'md',
                confirmText: 'Tutup',
                html: `
                    <div style="text-align:left">
                        <div style="padding:0.7rem 0.8rem;border:1px solid #E2E8F0;border-radius:12px;background:#F8FAFC;margin-bottom:0.8rem">
                            <div style="font-size:0.8rem;color:#64748B;margin-bottom:0.15rem">Paket</div>
                            <div style="font-size:0.92rem;font-weight:800;color:#111827">${member.package_name || '-'}</div>
                            <div style="font-size:0.78rem;color:#475569;margin-top:0.3rem">Nominal / hari: <strong style="color:#1D4ED8">${formatRupiah(unitAmount)}</strong></div>
                        </div>

                        <div style="margin-bottom:0.8rem">
                            <div style="font-size:0.8rem;font-weight:700;color:#374151;margin-bottom:0.45rem">Metode Pembayaran</div>
                            <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.55rem">
                                <button type="button" data-method="tunai" style="border:1px solid #FCA5A5;background:#FEF2F2;color:#B91C1C;border-radius:10px;padding:0.6rem 0.7rem;font-weight:800;font-size:0.82rem;cursor:pointer">Tunai</button>
                                <button type="button" data-method="transfer" style="border:1px solid #E5E7EB;background:#FFFFFF;color:#64748B;border-radius:10px;padding:0.6rem 0.7rem;font-weight:800;font-size:0.82rem;cursor:pointer">Transfer</button>
                            </div>
                        </div>

                        <div style="margin-bottom:0.8rem">
                            <div style="font-size:0.8rem;font-weight:700;color:#374151;margin-bottom:0.45rem">Jumlah Hari</div>
                            <div style="display:flex;align-items:center;justify-content:center;gap:0.8rem;border:1px solid #E5E7EB;border-radius:12px;padding:0.55rem;background:#FFFFFF">
                                <button type="button" data-step="minus" style="width:34px;height:34px;border:none;border-radius:9px;background:#F3F4F6;color:#374151;font-size:1.25rem;line-height:1;cursor:pointer">-</button>
                                <span id="payDayCount" style="min-width:70px;text-align:center;font-size:1.18rem;font-weight:900;color:#111827">1</span>
                                <button type="button" data-step="plus" style="width:34px;height:34px;border:none;border-radius:9px;background:#FEE2E2;color:#B91C1C;font-size:1.25rem;line-height:1;cursor:pointer">+</button>
                            </div>
                        </div>

                        <div style="padding:0.8rem 0.9rem;border-radius:12px;background:linear-gradient(135deg,#EFF6FF,#F8FAFC);border:1px solid #BFDBFE;margin-bottom:0.85rem">
                            <div style="font-size:0.76rem;color:#1E40AF;margin-bottom:0.2rem">Total yang harus dibayar ke agen</div>
                            <div id="payTotalAmount" style="font-size:1.22rem;font-weight:900;color:#1D4ED8">${formatRupiah(unitAmount)}</div>
                            <div id="payMethodInfo" style="font-size:0.73rem;color:#475569;margin-top:0.2rem">Metode: Tunai</div>
                        </div>

                        <button type="button" id="btnSubmitQuickPay" class="agen-btn agen-btn-primary" style="margin-top:0">Simpan Pembayaran</button>
                    </div>
                `
            });

            const modalEl = document.getElementById('rp-modal');
            if (!modalEl) return;

            const dayCountEl = modalEl.querySelector('#payDayCount');
            const totalAmountEl = modalEl.querySelector('#payTotalAmount');
            const methodInfoEl = modalEl.querySelector('#payMethodInfo');
            const submitBtn = modalEl.querySelector('#btnSubmitQuickPay');
            const methodButtons = Array.from(modalEl.querySelectorAll('[data-method]'));
            const minusBtn = modalEl.querySelector('[data-step="minus"]');
            const plusBtn = modalEl.querySelector('[data-step="plus"]');

            const updateView = () => {
                const total = unitAmount * dayCount;
                if (dayCountEl) dayCountEl.textContent = String(dayCount);
                if (totalAmountEl) totalAmountEl.textContent = formatRupiah(total);
                if (methodInfoEl) methodInfoEl.textContent = `Metode: ${paymentMethod === 'tunai' ? 'Tunai' : 'Transfer'}`;

                methodButtons.forEach((btn) => {
                    const isActive = btn.getAttribute('data-method') === paymentMethod;
                    btn.style.borderColor = isActive ? '#FCA5A5' : '#E5E7EB';
                    btn.style.background = isActive ? '#FEF2F2' : '#FFFFFF';
                    btn.style.color = isActive ? '#B91C1C' : '#64748B';
                });
            };

            if (minusBtn) {
                minusBtn.addEventListener('click', () => {
                    dayCount = Math.max(1, dayCount - 1);
                    updateView();
                });
            }

            if (plusBtn) {
                plusBtn.addEventListener('click', () => {
                    dayCount = Math.min(365, dayCount + 1);
                    updateView();
                });
            }

            methodButtons.forEach((btn) => {
                btn.addEventListener('click', () => {
                    paymentMethod = btn.getAttribute('data-method') === 'transfer' ? 'transfer' : 'tunai';
                    updateView();
                });
            });

            if (submitBtn) {
                submitBtn.addEventListener('click', async () => {
                    submitBtn.disabled = true;
                    const oldText = submitBtn.textContent;
                    submitBtn.textContent = 'Menyimpan...';

                    const methodLabel = paymentMethod === 'tunai' ? 'Tunai' : 'Transfer';
                    const result = await API.post('/members/pay.php', {
                        member_id: Number(member.id),
                        day_count: dayCount,
                        amount: unitAmount,
                        description: `Pembayaran ${methodLabel} (input cepat paket)`
                    });

                    submitBtn.disabled = false;
                    submitBtn.textContent = oldText;

                    if (!result.success) {
                        RajaUI.error(result.message || 'Gagal menyimpan pembayaran');
                        return;
                    }

                    RajaUI.toast(result.message || 'Pembayaran berhasil disimpan', 'success');
                    modalRef.close();
                    this.load();
                });
            }

            updateView();
        },

        renderPackageGroups() {
            const wrap = document.getElementById('agenPackagesListWrap');
            const metaEl = document.getElementById('agenPackagesSearchMeta');
            if (!wrap) return;

            const members = Array.isArray(this.members) ? this.members : [];
            const groupedPackages = {};
            members.forEach((member) => {
                const packageName = member.package_name || '-';
                if (!groupedPackages[packageName]) {
                    groupedPackages[packageName] = {
                        packageId: Number(member.package_id || 0),
                        members: []
                    };
                }
                groupedPackages[packageName].members.push(member);
            });

            const allPackageNames = Object.keys(groupedPackages);
            if (!allPackageNames.length) {
                if (metaEl) metaEl.textContent = '';
                wrap.innerHTML = RajaUI.emptyState('Belum ada data paket anggota.');
                return;
            }

            const keyword = (this.searchQuery || '').trim().toLowerCase();
            const filteredEntries = allPackageNames.map((packageName) => {
                const group = groupedPackages[packageName];
                const productNames = this.packageProductMap.get(Number(group.packageId)) || '';
                if (!keyword) return { packageName, group, productNames };

                const packageMatched = `${packageName} ${productNames}`.toLowerCase().includes(keyword);
                const matchedMembers = packageMatched
                    ? group.members
                    : group.members.filter((m) => `${m.name || ''} ${m.reseller_name || ''}`.toLowerCase().includes(keyword));

                if (!matchedMembers.length) return null;
                return {
                    packageName,
                    group: { ...group, members: matchedMembers },
                    productNames
                };
            }).filter(Boolean);

            const totalShownMembers = filteredEntries.reduce((sum, item) => sum + item.group.members.length, 0);
            if (metaEl) {
                metaEl.textContent = keyword
                    ? `Menampilkan ${totalShownMembers} anggota (${filteredEntries.length} paket)`
                    : `${allPackageNames.length} paket • ${members.length} anggota`;
            }

            if (!filteredEntries.length) {
                wrap.innerHTML = RajaUI.emptyState('Paket atau anggota tidak ditemukan untuk kata kunci tersebut.');
                return;
            }

            wrap.innerHTML = filteredEntries.map(({ packageName, group, productNames }, idx) => `
                <div style="padding:0.9rem;border:1px solid #E2E8F0;border-radius:14px;background:#FFFFFF;margin-bottom:0.75rem">
                    <div style="display:flex;align-items:center;gap:0.48rem;flex-wrap:wrap;margin-bottom:0.5rem">
                        <div style="font-size:0.9rem;font-weight:800;color:#111827">${String.fromCharCode(65 + idx)}. ${packageName} ${group.members.length} orang</div>
                        <button type="button" class="agen-btn" style="width:auto;min-height:28px;padding:0.28rem 0.52rem;background:#EFF6FF;color:#1D4ED8;font-size:0.7rem;font-weight:800;border-radius:7px" onclick='AgenPages.packages.showProductsModal(${JSON.stringify(packageName)}, ${JSON.stringify(productNames)})'>Lihat Produk</button>
                    </div>
                    <ol style="margin:0;padding-left:1.4rem;color:#475569;font-size:0.82rem;line-height:1.6;list-style:decimal">
                        ${group.members.map((member) => `
                            <li style="margin-bottom:0.38rem">
                                <div style="display:flex;justify-content:space-between;align-items:center;gap:0.6rem;flex-wrap:wrap">
                                    <span style="font-weight:600;color:#334155">
                                        ${member.name || '-'}
                                        ${String(member.reseller_name || '').trim() ? `<span style="display:inline-flex;align-items:center;margin-left:0.35rem;padding:0.12rem 0.45rem;border-radius:999px;background:#EEF2FF;border:1px solid #C7D2FE;color:#3730A3;font-size:0.68rem;font-weight:700">Reseller: ${String(member.reseller_name).trim()}</span>` : ''}
                                    </span>
                                    <div style="display:flex;align-items:center;gap:0.45rem">
                                        <button type="button" class="agen-btn" style="width:auto;min-height:34px;padding:0.38rem 0.62rem;background:#FEE2E2;color:#B91C1C;font-size:0.73rem;font-weight:800;border-radius:9px" onclick="AgenPages.packages.showPaymentModal(${Number(member.id)})">Pembayaran..</button>
                                        <button type="button" class="agen-btn" style="width:auto;min-height:34px;padding:0.38rem 0.62rem;background:#EFF6FF;color:#1D4ED8;font-size:0.73rem;font-weight:800;border-radius:9px" onclick="AgenPages.members.showHistory(${Number(member.id)})">Riwayat</button>
                                    </div>
                                </div>
                            </li>
                        `).join('')}
                    </ol>
                </div>
            `).join('');
        },

        async load() {
            const content = document.getElementById('appContent');
            content.innerHTML = '<div class="animate-fade-in"><p style="color:#9CA3AF;text-align:center;padding:2rem">Memuat rekap paket...</p></div>';

            const [memberResult, packageResult] = await Promise.all([
                API.get('/members/list.php?all=1'),
                API.get('/packages/list.php?all=1')
            ]);

            if (!memberResult.success) {
                content.innerHTML = RajaUI.emptyState('Gagal memuat rekap paket');
                return;
            }

            const members = Array.isArray(memberResult.data?.members) ? memberResult.data.members : [];
            const packageList = Array.isArray(packageResult.data) ? packageResult.data : [];
            this.packageProductMap = new Map(
                packageList.map((pkg) => [Number(pkg.id), String(pkg.product_names || '')])
            );
            this.members = members;

            content.innerHTML = `
                <div class="animate-fade-in">
                    <div class="section-card">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.6rem;flex-wrap:wrap;margin-bottom:0.85rem">
                            <h3 class="section-title" style="margin:0">Rekap Data Paket Parcel</h3>
                            <span id="agenPackagesSearchMeta" class="rp-search-meta"></span>
                        </div>
                        <div class="rp-search-wrap full" style="margin-bottom:0.85rem">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            <input type="search" id="searchAgenPackages" class="rp-search-input" placeholder="Cari nama paket, produk, atau nama anggota...">
                        </div>
                        <div id="agenPackagesListWrap"></div>
                    </div>
                </div>
            `;

            const searchInput = document.getElementById('searchAgenPackages');
            if (searchInput) {
                searchInput.value = this.searchQuery || '';
                searchInput.addEventListener('input', (e) => {
                    this.searchQuery = e.target.value || '';
                    this.renderPackageGroups();
                });
            }
            this.renderPackageGroups();
        }
    },

    // ==========================================
    // ACCOUNT
    // ==========================================
    account: {
        async load() {
            const content = document.getElementById('appContent');
            content.innerHTML = '<div class="animate-fade-in"><p style="color:#9CA3AF;text-align:center;padding:2rem">Memuat...</p></div>';

            const result = await API.get('/account/profile.php');
            if (!result.success) {
                content.innerHTML = RajaUI.emptyState('Gagal memuat profil');
                return;
            }

            const profile = result.data;

            content.innerHTML = `
                <div class="animate-fade-in">
                    <!-- Profile Header -->
                    <div class="profile-header">
                        <div class="profile-avatar" id="profileAvatarWrap" style="cursor:pointer" title="Klik untuk ubah foto">
                            ${profile.photo ? `<img src="${profile.photo}" id="profileAvatarImg" alt="Avatar">` : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`}
                        </div>
                        <input type="file" id="photoInput" accept="image/*" style="display:none">
                        <p class="profile-name">${profile.name}</p>
                        <p class="profile-role">@${profile.username} &middot; Agen</p>
                    </div>

                    <!-- Profile Info -->
                    <div class="section-card">
                        <h3 class="section-title">Informasi Akun</h3>
                        <div class="agen-form-group">
                            <label class="agen-form-label">Nama Lengkap</label>
                            <input type="text" class="agen-form-input" id="accName" value="${profile.name}">
                        </div>
                        <div class="agen-form-group">
                            <label class="agen-form-label">No HP</label>
                            <input type="tel" class="agen-form-input" id="accPhone" value="${profile.phone || ''}">
                        </div>
                        <div class="agen-form-group">
                            <label class="agen-form-label">Nama Wilayah</label>
                            <input type="text" class="agen-form-input" id="accRegionName" value="${profile.region_name || ''}">
                        </div>
                        <div class="agen-form-group">
                            <label class="agen-form-label">Alamat</label>
                            <textarea class="agen-form-input" id="accAddress" rows="2">${profile.address || ''}</textarea>
                        </div>
                        <button class="agen-btn agen-btn-primary" id="btnSaveProfile">Simpan Profil</button>
                    </div>

                    <!-- Change Password -->
                    <div class="section-card">
                        <h3 class="section-title">Ubah Password</h3>
                        <form id="formChangePassword">
                            <div class="agen-form-group">
                                <label class="agen-form-label">Password Lama</label>
                                <input type="password" class="agen-form-input" id="accOldPass" placeholder="Password lama" required>
                            </div>
                            <div class="agen-form-group">
                                <label class="agen-form-label">Password Baru</label>
                                <input type="password" class="agen-form-input" id="accNewPass" placeholder="Minimal 6 karakter" required minlength="6">
                            </div>
                            <div class="agen-form-group">
                                <label class="agen-form-label">Konfirmasi Password Baru</label>
                                <input type="password" class="agen-form-input" id="accConfirmPass" placeholder="Ulangi password baru" required>
                            </div>
                            <button type="submit" class="agen-btn" style="background:linear-gradient(135deg,#F59E0B,#D97706);color:white" id="btnChangePass">Ubah Password</button>
                        </form>
                    </div>

                    <!-- Push Notification (Background) -->
                    <div class="section-card">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.55rem">
                            <h3 class="section-title" style="margin:0">Notifikasi Push</h3>
                            <span id="agenPushStatusBadge" class="rp-badge rp-badge-info">Memeriksa...</span>
                        </div>
                        <p style="font-size:0.78rem;color:#6B7280;line-height:1.5;margin-bottom:0.85rem">
                            Aktifkan agar notifikasi verifikasi setoran dari Owner tetap masuk ke HP meskipun aplikasi ditutup.
                        </p>
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.55rem">
                            <button type="button" class="agen-btn agen-btn-primary" id="btnEnableAgenPush" style="min-height:42px;padding:0.6rem 0.75rem;font-size:0.82rem">Aktifkan</button>
                            <button type="button" class="agen-btn" id="btnTestAgenPush" style="min-height:42px;padding:0.6rem 0.75rem;font-size:0.82rem;background:#EFF6FF;color:#1D4ED8">Tes Push</button>
                        </div>
                    </div>

                    <!-- Logout -->
                    <div class="section-card" style="text-align:center">
                        <button class="agen-btn" style="background:#FEE2E2;color:#DC2626;font-weight:700" id="btnLogoutAgen">
                            Keluar dari Akun
                        </button>
                    </div>
                </div>
            `;

            // Photo upload
            document.getElementById('profileAvatarWrap').addEventListener('click', () => {
                document.getElementById('photoInput').click();
            });

            document.getElementById('photoInput').addEventListener('change', async (e) => {
                const file = e.target.files[0];
                if (!file) return;
                
                RajaUI.showLoading('Mengupload foto...');
                try {
                    const compressed = await RajaUI.compressImage(file);
                    const formData = new FormData();
                    formData.append('photo', compressed);
                    const result = await API.upload('/account/update-photo.php', formData);
                    RajaUI.hideLoading();
                    
                    if (result.success) {
                        RajaUI.toast('Foto berhasil diperbarui', 'success');
                        const user = API.getUser();
                        user.photo = result.data.photo;
                        API.setUser(user);
                        this.load();
                        // Update header
                        document.getElementById('headerAvatar').innerHTML = `<img src="${result.data.photo}" alt="Avatar">`;
                    } else {
                        RajaUI.error(result.message);
                    }
                } catch (err) {
                    RajaUI.hideLoading();
                    RajaUI.error('Gagal mengupload foto');
                }
            });

            // Save profile
            document.getElementById('btnSaveProfile').addEventListener('click', async function() {
                const result = await API.post('/account/profile.php', {
                    name: document.getElementById('accName').value,
                    phone: document.getElementById('accPhone').value,
                    region_name: document.getElementById('accRegionName').value,
                    address: document.getElementById('accAddress').value
                }, this);

                if (result.success) {
                    RajaUI.toast('Profil diperbarui', 'success');
                    const user = API.getUser();
                    user.name = document.getElementById('accName').value;
                    API.setUser(user);
                    document.getElementById('headerName').textContent = user.name;
                } else {
                    RajaUI.error(result.message);
                }
            });

            // Change password
            document.getElementById('formChangePassword').addEventListener('submit', async function(e) {
                e.preventDefault();
                const btn = document.getElementById('btnChangePass');
                const result = await API.post('/account/update-password.php', {
                    old_password: document.getElementById('accOldPass').value,
                    new_password: document.getElementById('accNewPass').value,
                    confirm_password: document.getElementById('accConfirmPass').value
                }, btn);

                if (result.success) {
                    RajaUI.success(result.message);
                    e.target.reset();
                } else {
                    RajaUI.error(result.message);
                }
            });

            // Push notification controls
            const refreshAgenPushBadge = async () => {
                const badge = document.getElementById('agenPushStatusBadge');
                if (!badge) return;
                const st = await RajaUI.getPushStatus();
                if (!st.supported) {
                    badge.className = 'rp-badge rp-badge-danger';
                    badge.textContent = 'Tidak Didukung';
                } else if (st.subscribed) {
                    badge.className = 'rp-badge rp-badge-success';
                    badge.textContent = 'Aktif';
                } else if (st.permission === 'denied') {
                    badge.className = 'rp-badge rp-badge-danger';
                    badge.textContent = 'Diblokir';
                } else {
                    badge.className = 'rp-badge rp-badge-warning';
                    badge.textContent = 'Belum Aktif';
                }
            };
            refreshAgenPushBadge();

            document.getElementById('btnEnableAgenPush')?.addEventListener('click', async () => {
                const res = await RajaUI.initWebPush({ prompt: true });
                await refreshAgenPushBadge();
                if (res.ok) {
                    RajaUI.toast('Notifikasi push aktif!', 'success');
                } else if (res.reason === 'denied') {
                    RajaUI.error('Izin notifikasi diblokir. Aktifkan di pengaturan browser/HP Anda.');
                } else if (res.reason === 'insecure_context') {
                    RajaUI.error('Push notification membutuhkan HTTPS (SSL) atau localhost.');
                } else {
                    RajaUI.error('Gagal mengaktifkan notifikasi (' + res.reason + ').');
                }
            });

            document.getElementById('btnTestAgenPush')?.addEventListener('click', async function() {
                await RajaUI.sendTestPush(this);
                await refreshAgenPushBadge();
            });

            // Logout
            document.getElementById('btnLogoutAgen').addEventListener('click', () => {
                RajaUI.confirm('Yakin ingin keluar?', async () => {
                    await RajaUI.unsubscribeWebPush();
                    API.logout();
                    window.location.href = API.path('/agen/login.html');
                });
            });
        }
    }
};

