/**
 * Owner - Dashboard Page
 */

window.OwnerPages = window.OwnerPages || {};
window.OwnerPages.dashboard = {
    hppProducts: [],
    hppSearchQuery: '',

    async load() {
        const content = document.getElementById('pageContent');
        content.innerHTML = `<div class="animate-fade-in"><p style="color:#9CA3AF">Memuat dashboard...</p></div>`;

        const result = await API.get('/dashboard/owner.php');

        if (!result.success) {
            content.innerHTML = RajaUI.emptyState('Gagal memuat dashboard');
            return;
        }

        const d = result.data;
        const netIncomeAll = Number(d.total_deposits_all || 0) - Number(d.total_expenses_all || 0);

        content.innerHTML = `
            <div class="animate-fade-in">
                <!-- Stat Cards -->
                <div class="stat-grid">
                    <div class="stat-card" style="animation-delay:0.05s">
                        <div class="stat-card-header">
                            <div>
                                <p class="stat-card-value">${d.total_agents}</p>
                                <p class="stat-card-label">Total Agen Aktif</p>
                            </div>
                            <div class="stat-card-icon red">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>
                            </div>
                        </div>
                    </div>
                    <div class="stat-card" style="animation-delay:0.1s">
                        <div class="stat-card-header">
                            <div>
                                <p class="stat-card-value">${d.total_packages}</p>
                                <p class="stat-card-label">Paket Parsel Aktif</p>
                            </div>
                            <div class="stat-card-icon yellow">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 002 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0022 16z"/></svg>
                            </div>
                        </div>
                    </div>
                    <div class="stat-card" style="animation-delay:0.15s">
                        <div class="stat-card-header">
                            <div>
                                <p class="stat-card-value">${formatRupiah(d.total_deposits_all)}</p>
                                <p class="stat-card-label">Setoran Keseluruhan</p>
                            </div>
                            <div class="stat-card-icon green">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/></svg>
                            </div>
                        </div>
                    </div>
                    <div class="stat-card" style="animation-delay:0.2s">
                        <div class="stat-card-header">
                            <div>
                                <p class="stat-card-value">${formatRupiah(d.total_expenses_all)}</p>
                                <p class="stat-card-label">Uang Keluar Keseluruhan</p>
                            </div>
                            <div class="stat-card-icon purple">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>
                            </div>
                        </div>
                    </div>
                    <div class="stat-card" style="animation-delay:0.25s">
                        <div class="stat-card-header">
                            <div>
                                <p class="stat-card-value">${formatRupiah(netIncomeAll)}</p>
                                <p class="stat-card-label">Pendapatan Bersih Keseluruhan</p>
                            </div>
                            <div class="stat-card-icon blue">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>
                            </div>
                        </div>
                    </div>
                    <div class="stat-card" style="animation-delay:0.3s">
                        <div class="stat-card-header">
                            <div>
                                <p class="stat-card-value" style="color:#F59E0B">${d.pending_deposits}</p>
                                <p class="stat-card-label">Setoran Menunggu Verifikasi</p>
                            </div>
                            <div class="stat-card-icon yellow">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                            </div>
                        </div>
                    </div>
                </div>

                <div style="display:grid;grid-template-columns:1fr 1fr;gap:1.5rem">
                    <!-- Chart -->
                    <div class="data-card" style="animation-delay:0.35s">
                        <div class="data-card-header">
                            <h3 class="data-card-title">Grafik Setoran (6 Bulan)</h3>
                        </div>
                        <div class="chart-container" id="depositChart"></div>
                    </div>

                    <!-- Top Agents -->
                    <div class="data-card" style="animation-delay:0.4s">
                        <div class="data-card-header">
                            <h3 class="data-card-title">Top 5 Agen</h3>
                        </div>
                        <div id="topAgentsList"></div>
                    </div>
                </div>

                <!-- HPP Produk (Khusus Owner) -->
                <div class="data-card" style="animation-delay:0.42s">
                    <div class="data-card-header" style="flex-wrap:wrap;gap:0.75rem">
                        <div>
                            <h3 class="data-card-title">HPP Produk</h3>
                            <p style="font-size:0.78rem;color:#6B7280;margin:0.2rem 0 0">Rincian HPP produk per jenis paket (hanya tampil di sistem Owner)</p>
                        </div>
                        <a href="#products" class="btn-secondary btn-sm">Atur HPP Produk</a>
                    </div>
                    <div class="filter-bar" style="justify-content:space-between">
                        <div class="rp-search-wrap">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            <input type="search" id="searchDashboardHpp" class="rp-search-input" placeholder="Cari jenis paket atau nama produk...">
                        </div>
                        <span id="dashboardHppMeta" class="rp-search-meta"></span>
                    </div>
                    <div class="rp-table-wrap">
                        <table class="rp-table">
                            <thead>
                                <tr>
                                    <th>No</th>
                                    <th>Jenis Paket</th>
                                    <th>Nama Produk</th>
                                    <th>HPP</th>
                                </tr>
                            </thead>
                            <tbody id="dashboardHppBody"></tbody>
                        </table>
                    </div>
                </div>

                <!-- Recent Agents -->
                <div class="data-card" style="animation-delay:0.45s">
                    <div class="data-card-header">
                        <h3 class="data-card-title">Agen Terbaru</h3>
                        <a href="#agents" class="btn-secondary btn-sm">Lihat Semua</a>
                    </div>
                    <div class="rp-table-wrap">
                        <table class="rp-table">
                            <thead>
                                <tr><th>Nama</th><th>No HP</th><th>Tanggal Daftar</th></tr>
                            </thead>
                            <tbody id="recentAgentsBody"></tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;

        // Render chart (simple CSS bars)
        this.hppProducts = Array.isArray(d.hpp_products) ? d.hpp_products : [];
        this.hppSearchQuery = '';
        const hppSearchEl = document.getElementById('searchDashboardHpp');
        if (hppSearchEl) {
            hppSearchEl.addEventListener('input', (e) => {
                this.hppSearchQuery = e.target.value || '';
                this.renderHppProducts();
            });
        }
        this.renderChart(d.deposit_chart);
        this.renderTopAgents(d.top_agents);
        this.renderHppProducts();
        this.renderRecentAgents(d.recent_agents);
    },

    renderHppProducts() {
        const tbody = document.getElementById('dashboardHppBody');
        const metaEl = document.getElementById('dashboardHppMeta');
        if (!tbody) return;

        if (!this.hppProducts.length) {
            if (metaEl) metaEl.textContent = '';
            tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:#9CA3AF;padding:2rem">Belum ada data HPP produk pada paket. Atur di menu Referensi Produk &amp; Paket Parsel.</td></tr>`;
            return;
        }

        const keyword = (this.hppSearchQuery || '').trim().toLowerCase();
        const filtered = keyword
            ? this.hppProducts.filter((row) =>
                `${row.package_name || ''} ${row.product_name || ''}`.toLowerCase().includes(keyword)
            )
            : this.hppProducts;

        if (metaEl) {
            metaEl.textContent = keyword
                ? `Menampilkan ${filtered.length} dari ${this.hppProducts.length} item produk`
                : `Total ${this.hppProducts.length} item produk`;
        }

        if (!filtered.length) {
            tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:#9CA3AF;padding:2rem">Data HPP produk tidak ditemukan untuk kata kunci tersebut.</td></tr>`;
            return;
        }

        // Group by package to show per-package total HPP subtotal cleanly
        const packageGroups = [];
        const groupMap = new Map();
        filtered.forEach((row) => {
            const key = String(row.package_id);
            if (!groupMap.has(key)) {
                const group = {
                    package_name: row.package_name || '-',
                    package_price: Number(row.package_price || 0),
                    items: [],
                    total_hpp: 0
                };
                groupMap.set(key, group);
                packageGroups.push(group);
            }
            const g = groupMap.get(key);
            g.items.push(row);
            g.total_hpp += Number(row.hpp || 0);
        });

        let rowNum = 0;
        let html = '';
        packageGroups.forEach((group) => {
            group.items.forEach((item, idx) => {
                rowNum += 1;
                html += `
                    <tr>
                        <td>${rowNum}</td>
                        <td style="font-weight:700;color:#111827">
                            ${idx === 0 ? group.package_name : `<span style="color:#9CA3AF">${group.package_name}</span>`}
                        </td>
                        <td style="font-weight:600;color:#374151">${item.product_name || '-'}</td>
                        <td style="font-weight:700;color:#1E3A8A">${formatRupiah(item.hpp || 0)}</td>
                    </tr>
                `;
            });
            html += `
                <tr style="background:#F8FAFC">
                    <td colspan="3" style="font-weight:800;color:#334155;text-align:right;font-size:0.82rem">
                        Total HPP ${group.package_name}
                    </td>
                    <td style="font-weight:900;color:#DC2626">${formatRupiah(group.total_hpp)}</td>
                </tr>
            `;
        });

        tbody.innerHTML = html;
    },

    renderChart(data) {
        const container = document.getElementById('depositChart');
        if (!data || data.length === 0) {
            container.innerHTML = RajaUI.emptyState('Belum ada data setoran');
            return;
        }

        const maxVal = Math.max(...data.map(d => parseFloat(d.total)), 1);
        
        let html = '<div style="display:flex;align-items:flex-end;gap:8px;height:180px;padding-top:10px">';
        data.forEach(item => {
            const pct = (parseFloat(item.total) / maxVal) * 100;
            const month = getMonthName(item.month).split(' ')[0].substring(0, 3);
            html += `
                <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;height:100%">
                    <span style="font-size:0.7rem;color:#6B7280;font-weight:600">${formatRupiah(item.total)}</span>
                    <div style="flex:1;width:100%;display:flex;align-items:flex-end">
                        <div style="width:100%;height:${Math.max(pct, 5)}%;background:linear-gradient(180deg,#DC2626,#F59E0B);border-radius:6px 6px 0 0;transition:height 0.8s ease;min-height:4px"></div>
                    </div>
                    <span style="font-size:0.72rem;color:#9CA3AF;font-weight:500">${month}</span>
                </div>
            `;
        });
        html += '</div>';
        container.innerHTML = html;
    },

    renderTopAgents(agents) {
        const el = document.getElementById('topAgentsList');
        if (!agents || agents.length === 0) {
            el.innerHTML = RajaUI.emptyState('Belum ada agen');
            return;
        }

        const maxDeposit = Math.max(...agents.map(a => parseFloat(a.total_deposits)), 1);
        
        let html = '';
        agents.forEach((agent, i) => {
            const pct = (parseFloat(agent.total_deposits) / maxDeposit) * 100;
            const colors = ['#DC2626', '#F59E0B', '#22C55E', '#3B82F6', '#8B5CF6'];
            html += `
                <div style="margin-bottom:1rem">
                    <div style="display:flex;justify-content:space-between;margin-bottom:4px">
                        <span style="font-size:0.85rem;font-weight:600;color:#374151">${i+1}. ${agent.name}</span>
                        <span style="font-size:0.82rem;font-weight:600;color:#6B7280">${formatRupiah(agent.total_deposits)}</span>
                    </div>
                    <div class="progress-bar">
                        <div class="progress-fill" style="width:${pct}%;background:${colors[i] || '#DC2626'}"></div>
                    </div>
                </div>
            `;
        });
        el.innerHTML = html;
    },

    renderRecentAgents(agents) {
        const el = document.getElementById('recentAgentsBody');
        if (!agents || agents.length === 0) {
            el.innerHTML = `<tr><td colspan="3" style="text-align:center;color:#9CA3AF;padding:2rem">Belum ada agen</td></tr>`;
            return;
        }
        el.innerHTML = agents.map(a => `
            <tr>
                <td style="font-weight:600">${a.name}</td>
                <td>${a.phone || '-'}</td>
                <td>${formatDate(a.created_at)}</td>
            </tr>
        `).join('');
    }
};
