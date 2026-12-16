/**
 * Owner - Total Packages Page
 */

window.OwnerPages = window.OwnerPages || {};
window.OwnerPages.totalPackages = {
    groups: [],
    packageNames: [],
    searchQuery: '',

    async load() {
        const content = document.getElementById('pageContent');
        content.innerHTML = `
            <div class="animate-fade-in">
                <div class="data-card">
                    <div class="data-card-header" style="flex-wrap:wrap;gap:0.75rem">
                        <h3 class="data-card-title">Total Paket</h3>
                    </div>
                    <div class="filter-bar" style="justify-content:space-between">
                        <div class="rp-search-wrap">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            <input type="search" id="searchTotalPackages" class="rp-search-input" placeholder="Cari nama agen atau nama paket...">
                        </div>
                        <span id="totalPackagesSearchMeta" class="rp-search-meta"></span>
                    </div>
                    <div id="ownerTotalPackagesWrap" style="display:grid;gap:0.9rem">
                        <p style="color:#9CA3AF;text-align:center;padding:1.3rem">Memuat total paket...</p>
                    </div>
                </div>
            </div>
        `;

        this.searchQuery = '';
        document.getElementById('searchTotalPackages').addEventListener('input', (e) => {
            this.searchQuery = e.target.value || '';
            this.renderTable();
        });

        const wrap = document.getElementById('ownerTotalPackagesWrap');
        if (!wrap) return;

        const result = await API.get('/agents/members-grouped.php');
        if (!result.success) {
            this.groups = [];
            this.packageNames = [];
            wrap.innerHTML = RajaUI.emptyState(result.message || 'Gagal memuat total paket');
            return;
        }

        this.groups = Array.isArray(result.data) ? result.data : [];
        this.packageNames = Array.from(new Set(
            this.groups
                .flatMap(group => (Array.isArray(group.members) ? group.members : []))
                .map(member => String(member.package_name || '-'))
                .filter(name => name && name !== '-')
        )).sort((a, b) => a.localeCompare(b, 'id'));

        this.renderTable();
    },

    renderTable() {
        const wrap = document.getElementById('ownerTotalPackagesWrap');
        const metaEl = document.getElementById('totalPackagesSearchMeta');
        if (!wrap) return;

        if (!this.groups.length) {
            if (metaEl) metaEl.textContent = '';
            wrap.innerHTML = RajaUI.emptyState('Belum ada data paket');
            return;
        }

        if (!this.packageNames.length) {
            if (metaEl) metaEl.textContent = '';
            wrap.innerHTML = RajaUI.emptyState('Belum ada paket yang terdaftar pada anggota');
            return;
        }

        const keyword = (this.searchQuery || '').trim().toLowerCase();
        const matchingPackages = keyword
            ? this.packageNames.filter(name => name.toLowerCase().includes(keyword))
            : [];

        const visiblePackageNames = matchingPackages.length > 0 ? matchingPackages : this.packageNames;
        const visibleGroups = keyword
            ? this.groups.filter((group) => {
                const agentMatch = String(group.agent_name || '').toLowerCase().includes(keyword);
                if (agentMatch) return true;
                if (matchingPackages.length > 0) {
                    const members = Array.isArray(group.members) ? group.members : [];
                    return members.some(m => matchingPackages.includes(String(m.package_name || '-')));
                }
                return false;
            })
            : this.groups;

        if (metaEl) {
            metaEl.textContent = keyword
                ? `Menampilkan ${visibleGroups.length} dari ${this.groups.length} agen`
                : `Total ${this.groups.length} agen • ${this.packageNames.length} jenis paket`;
        }

        if (!visibleGroups.length) {
            wrap.innerHTML = RajaUI.emptyState('Data tidak ditemukan untuk kata kunci tersebut');
            return;
        }

        const packageTotals = Object.fromEntries(visiblePackageNames.map(name => [name, 0]));
        let grandTotalPackages = 0;

        const totalPaketRows = visibleGroups.map((group) => {
            const members = Array.isArray(group.members) ? group.members : [];
            const counts = Object.fromEntries(visiblePackageNames.map(name => [name, 0]));

            members.forEach(member => {
                const packageName = String(member.package_name || '-');
                if (!visiblePackageNames.includes(packageName)) return;
                counts[packageName] += 1;
            });

            const rowTotal = visiblePackageNames.reduce((sum, name) => sum + Number(counts[name] || 0), 0);
            grandTotalPackages += rowTotal;
            visiblePackageNames.forEach(name => {
                packageTotals[name] += Number(counts[name] || 0);
            });

            return `
                <tr>
                    <td style="font-weight:800;color:#111827">${group.agent_name || '-'}</td>
                    ${visiblePackageNames.map(name => `<td style="text-align:center;font-weight:700">${counts[name]}</td>`).join('')}
                    <td style="text-align:center;font-weight:900;color:#1E3A8A">${rowTotal}</td>
                </tr>
            `;
        }).join('');

        wrap.innerHTML = `
            <div style="border:1px solid #E5E7EB;border-radius:14px;background:#fff;padding:0.85rem">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.8rem;flex-wrap:wrap;margin-bottom:0.7rem">
                    <div>
                        <div style="font-size:0.9rem;font-weight:900;color:#111827">Rekap Paket per Agen</div>
                        <div style="font-size:0.74rem;color:#64748B">Seluruh nama paket yang dimiliki agen</div>
                    </div>
                    <div style="display:flex;gap:0.4rem;flex-wrap:wrap">
                        <span style="display:inline-flex;align-items:center;padding:0.24rem 0.52rem;border-radius:999px;border:1px solid #E2E8F0;background:#F8FAFC;font-size:0.72rem;font-weight:700;color:#475569">${visibleGroups.length} agen</span>
                        <span style="display:inline-flex;align-items:center;padding:0.24rem 0.52rem;border-radius:999px;border:1px solid #FDE68A;background:#FFFBEB;font-size:0.72rem;font-weight:700;color:#92400E">${grandTotalPackages} total paket</span>
                    </div>
                </div>

                <div class="rp-table-wrap">
                    <table class="rp-table">
                        <thead>
                            <tr style="border-bottom:2px solid #E2E8F0">
                                <th rowspan="2" style="text-align:center;vertical-align:middle;border-right:1px solid #E2E8F0">Nama Agen</th>
                                <th colspan="${visiblePackageNames.length}" style="text-align:center;border-left:1px solid #E2E8F0;border-right:1px solid #E2E8F0">Jenis Paket</th>
                                <th rowspan="2" style="text-align:center;vertical-align:middle;border-left:1px solid #E2E8F0">Total</th>
                            </tr>
                            <tr style="border-bottom:2px solid #E2E8F0">
                                ${visiblePackageNames.map((name, idx) => `<th style="text-align:center;${idx === 0 ? 'border-left:1px solid #E2E8F0;' : ''}${idx === visiblePackageNames.length - 1 ? 'border-right:1px solid #E2E8F0;' : ''}">${name}</th>`).join('')}
                            </tr>
                        </thead>
                        <tbody>
                            ${totalPaketRows || `<tr><td colspan="${2 + visiblePackageNames.length}" style="text-align:center;color:#9CA3AF;padding:1rem">Belum ada data paket</td></tr>`}
                            <tr style="background:#F8FAFC">
                                <td style="font-weight:900;color:#111827;text-align:center">Total Paket</td>
                                ${visiblePackageNames.map(name => `<td style="text-align:center;font-weight:900">${packageTotals[name]}</td>`).join('')}
                                <td style="font-weight:900;color:#1E3A8A;text-align:center;vertical-align:middle">${grandTotalPackages}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }
};
