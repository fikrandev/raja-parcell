/**
 * Owner - Finance Page (Keuangan)
 */

window.OwnerPages = window.OwnerPages || {};
window.OwnerPages.expenses = {
    rows: [],
    searchQuery: '',
    selectedType: '', // '' | 'in' | 'out'

    getFilteredRows(sourceRows = null) {
        const baseRows = Array.isArray(sourceRows) ? sourceRows : (this.rows || []);
        const typeFilter = this.selectedType || '';
        const keyword = (this.searchQuery || '').trim().toLowerCase();

        return baseRows.filter((exp) => {
            if (typeFilter && exp.transaction_type !== typeFilter) {
                return false;
            }
            if (!keyword) return true;

            const typeLabel = exp.transaction_type === 'in' ? 'uang masuk' : 'uang keluar';
            const amountStr = String(exp.amount || '');
            const haystack = [
                exp.description,
                exp.transaction_date || exp.expense_date,
                formatDate(exp.transaction_date || exp.expense_date),
                typeLabel,
                amountStr,
                formatRupiah(exp.amount || 0)
            ].filter(Boolean).join(' ').toLowerCase();
            return haystack.includes(keyword);
        });
    },

    async ensureExcelLib() {
        if (window.ExcelJS) return true;
        await new Promise((resolve, reject) => {
            const existing = document.querySelector('script[data-lib="exceljs"]');
            if (existing) {
                existing.addEventListener('load', () => resolve());
                existing.addEventListener('error', () => reject(new Error('Gagal memuat library Excel')));
                return;
            }

            const script = document.createElement('script');
            script.src = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
            script.async = true;
            script.dataset.lib = 'exceljs';
            script.onload = () => resolve();
            script.onerror = () => reject(new Error('Gagal memuat library Excel'));
            document.head.appendChild(script);
        });
        return !!window.ExcelJS;
    },

    async getImageAsDataUrl(url) {
        if (!url) return null;
        try {
            const response = await fetch(url, { credentials: 'include' });
            if (!response.ok) return null;
            const blob = await response.blob();
            return await new Promise((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = () => resolve(null);
                reader.readAsDataURL(blob);
            });
        } catch (e) {
            return null;
        }
    },

    normalizeDateLabel(value) {
        if (!value) return '-';
        const dt = new Date(value);
        if (Number.isNaN(dt.getTime())) return String(value);
        const day = String(dt.getDate()).padStart(2, '0');
        const month = String(dt.getMonth() + 1).padStart(2, '0');
        const year = dt.getFullYear();
        return `${day}/${month}/${year}`;
    },

    async exportExcel() {
        const btn = document.getElementById('btnExportExpenseExcel');
        const month = document.getElementById('filterExpMonth')?.value || '';
        const type = this.selectedType || '';
        const keyword = (this.searchQuery || '').trim();
        const query = new URLSearchParams();
        if (month) query.set('month', month);
        if (type) query.set('type', type);
        const queryString = query.toString();

        try {
            if (btn) btn.disabled = true;
            RajaUI.showLoading('Menyiapkan file Excel...');

            const ready = await this.ensureExcelLib();
            if (!ready) {
                RajaUI.error('Library Excel tidak tersedia');
                return;
            }

            const [financeResult, settingsResult] = await Promise.all([
                API.get(`/expenses/list.php${queryString ? `?${queryString}` : ''}`),
                API.get('/settings/get.php')
            ]);

            if (!financeResult.success) {
                RajaUI.error(financeResult.message || 'Gagal memuat data keuangan');
                return;
            }

            const rawRows = Array.isArray(financeResult.data) ? financeResult.data : [];
            const rows = this.getFilteredRows(rawRows);
            const summary = financeResult.summary || {};
            const filteredIn = rows.reduce((sum, r) => sum + Number(r.money_in || 0), 0);
            const filteredOut = rows.reduce((sum, r) => sum + Number(r.money_out || 0), 0);
            const settings = settingsResult.success ? (settingsResult.data || {}) : {};
            const businessName = (settings.business_name || 'Raja Parcel').trim();
            const logoDataUrl = await this.getImageAsDataUrl(settings.logo || '');

            const workbook = new ExcelJS.Workbook();
            workbook.creator = businessName;
            workbook.created = new Date();

            const sheet = workbook.addWorksheet('Laporan Keuangan', {
                views: [{ state: 'frozen', ySplit: 7 }]
            });

            sheet.columns = [
                { header: 'No', key: 'no', width: 6 },
                { header: 'Tgl', key: 'tgl', width: 14 },
                { header: 'Keterangan', key: 'ket', width: 58 },
                { header: 'Uang Masuk', key: 'in', width: 20 },
                { header: 'Uang Keluar', key: 'out', width: 20 },
                { header: 'Saldo', key: 'saldo', width: 20 }
            ];

            if (logoDataUrl) {
                const extension = logoDataUrl.includes('image/png') ? 'png' : 'jpeg';
                const imageId = workbook.addImage({ base64: logoDataUrl, extension });
                sheet.addImage(imageId, 'A1:B4');
            }

            const typeText = type === 'in' ? 'Uang Masuk' : (type === 'out' ? 'Uang Keluar' : 'Semua Transaksi');
            const filterNotes = [
                month ? `Periode: ${getMonthName(month)}` : 'Periode: Semua',
                `Jenis: ${typeText}`,
                keyword ? `Cari: "${keyword}"` : ''
            ].filter(Boolean).join(' | ');

            sheet.mergeCells('C1:F1');
            sheet.getCell('C1').value = businessName;
            sheet.getCell('C1').font = { name: 'Calibri', size: 18, bold: true };
            sheet.getCell('C1').alignment = { vertical: 'middle', horizontal: 'left' };

            sheet.mergeCells('C2:F2');
            sheet.getCell('C2').value = 'Laporan Keuangan';
            sheet.getCell('C2').font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF1D4ED8' } };

            sheet.mergeCells('C3:F3');
            sheet.getCell('C3').value = filterNotes;
            sheet.getCell('C3').font = { name: 'Calibri', size: 10, color: { argb: 'FF475569' } };

            sheet.mergeCells('A5:F5');
            sheet.getCell('A5').value = keyword
                ? `Hasil Pencarian (${rows.length} transaksi) | Total Masuk: ${formatRupiah(filteredIn)} | Total Keluar: ${formatRupiah(filteredOut)}`
                : `Saldo Awal: ${formatRupiah(summary.opening_balance || 0)} | Total Masuk: ${formatRupiah(summary.total_in || 0)} | Total Keluar: ${formatRupiah(summary.total_out || 0)} | Saldo Akhir: ${formatRupiah(summary.balance || 0)}`;
            sheet.getCell('A5').font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
            sheet.getCell('A5').alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
            sheet.getRow(5).height = 22;

            const headerRow = sheet.getRow(7);
            headerRow.values = ['No', 'Tgl', 'Keterangan', 'Uang Masuk', 'Uang Keluar', 'Saldo'];
            headerRow.height = 24;
            headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
            headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
            headerRow.eachCell((cell) => {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
                cell.border = {
                    top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
                    left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
                    bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } },
                    right: { style: 'thin', color: { argb: 'FFD1D5DB' } }
                };
            });

            let rowIndex = 8;
            rows.forEach((item, index) => {
                const excelRow = sheet.getRow(rowIndex);
                const moneyIn = Number(item.money_in || 0);
                const moneyOut = Number(item.money_out || 0);
                const balance = Number(item.running_balance || 0);
                excelRow.values = [
                    index + 1,
                    this.normalizeDateLabel(item.transaction_date || item.expense_date),
                    item.description || '-',
                    moneyIn,
                    moneyOut,
                    balance
                ];
                excelRow.height = 22;
                excelRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
                excelRow.getCell(2).alignment = { vertical: 'middle', horizontal: 'center' };
                excelRow.getCell(3).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
                excelRow.getCell(4).alignment = { vertical: 'middle', horizontal: 'right' };
                excelRow.getCell(5).alignment = { vertical: 'middle', horizontal: 'right' };
                excelRow.getCell(6).alignment = { vertical: 'middle', horizontal: 'right' };
                excelRow.getCell(4).numFmt = '#,##0';
                excelRow.getCell(5).numFmt = '#,##0';
                excelRow.getCell(6).numFmt = '#,##0';

                excelRow.eachCell((cell) => {
                    cell.border = {
                        top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
                        left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
                        bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
                        right: { style: 'thin', color: { argb: 'FFE5E7EB' } }
                    };
                });

                if (index % 2 === 1) {
                    excelRow.eachCell((cell) => {
                        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
                    });
                }

                rowIndex += 1;
            });

            if (rows.length === 0) {
                const emptyRow = sheet.getRow(8);
                sheet.mergeCells('A8:F8');
                emptyRow.getCell(1).value = 'Tidak ada data keuangan pada periode ini';
                emptyRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
                emptyRow.getCell(1).font = { italic: true, color: { argb: 'FF64748B' } };
            }

            const filePeriod = month || new Date().toISOString().slice(0, 10);
            const fileName = `Laporan_Keuangan_${filePeriod}.xlsx`;
            const buffer = await workbook.xlsx.writeBuffer();
            const blob = new Blob([buffer], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            });

            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = fileName;
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);

            RajaUI.toast('Export Excel berhasil', 'success');
        } catch (error) {
            RajaUI.error(error?.message || 'Gagal export Excel');
        } finally {
            RajaUI.hideLoading();
            if (btn) btn.disabled = false;
        }
    },

    async load() {
        const content = document.getElementById('pageContent');
        content.innerHTML = `
            <div class="animate-fade-in">
                <div class="data-card">
                    <div class="data-card-header">
                        <h3 class="data-card-title">Keuangan</h3>
                        <div style="display:flex;gap:0.55rem;flex-wrap:wrap">
                            <button class="btn-primary btn-yellow" id="btnExportExpenseExcel">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                                Ekspor Excel
                            </button>
                            <button class="btn-primary" id="btnAddExpense">
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                Tambah Transaksi
                            </button>
                        </div>
                    </div>
                    <div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-bottom:0.85rem" id="expenseTypeTabs">
                        <button type="button" class="btn-secondary btn-sm" data-exp-type="" style="border:1.5px solid #DC2626;background:#FEF2F2;color:#B91C1C;font-weight:700">
                            Semua Transaksi
                        </button>
                        <button type="button" class="btn-secondary btn-sm" data-exp-type="in" style="border:1.5px solid #E5E7EB">
                            Uang Masuk
                        </button>
                        <button type="button" class="btn-secondary btn-sm" data-exp-type="out" style="border:1.5px solid #E5E7EB">
                            Uang Keluar
                        </button>
                    </div>
                    <div class="filter-bar">
                        <div class="rp-search-wrap">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                            <input type="search" id="searchExpenses" class="rp-search-input" placeholder="Cari keterangan uang masuk / keluar...">
                        </div>
                        <select class="filter-input" id="filterExpType">
                            <option value="">Semua Jenis</option>
                            <option value="in">Uang Masuk</option>
                            <option value="out">Uang Keluar</option>
                        </select>
                        <input type="month" class="filter-input" id="filterExpMonth">
                        <button class="btn-primary btn-sm" id="btnFilterExp">Filter</button>
                        <button type="button" class="btn-secondary btn-sm" id="btnResetExpFilter">Reset</button>
                        <span id="expensesSearchMeta" class="rp-search-meta" style="margin-left:auto"></span>
                    </div>
                    <div id="expenseSummary" style="margin-bottom:1rem"></div>
                    <div id="expensesFilteredSummary" style="display:none;margin-bottom:0.85rem"></div>
                    <div class="rp-table-wrap">
                        <table class="rp-table">
                            <thead>
                                <tr>
                                    <th>No</th>
                                    <th>Tanggal</th>
                                    <th>Keterangan</th>
                                    <th>Uang Masuk</th>
                                    <th>Uang Keluar</th>
                                    <th>Saldo</th>
                                </tr>
                            </thead>
                            <tbody id="expensesBody"><tr><td colspan="6" style="text-align:center;color:#9CA3AF;padding:2rem">Memuat...</td></tr></tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;

        this.searchQuery = '';
        this.selectedType = '';

        const syncTypeUI = (nextType) => {
            this.selectedType = nextType || '';
            const selectEl = document.getElementById('filterExpType');
            if (selectEl) selectEl.value = this.selectedType;

            document.querySelectorAll('[data-exp-type]').forEach((btn) => {
                const val = btn.getAttribute('data-exp-type') || '';
                const isActive = val === this.selectedType;
                if (isActive) {
                    if (val === 'in') {
                        btn.style.border = '1.5px solid #16A34A';
                        btn.style.background = '#ECFDF5';
                        btn.style.color = '#166534';
                    } else if (val === 'out') {
                        btn.style.border = '1.5px solid #DC2626';
                        btn.style.background = '#FEF2F2';
                        btn.style.color = '#B91C1C';
                    } else {
                        btn.style.border = '1.5px solid #DC2626';
                        btn.style.background = '#FEF2F2';
                        btn.style.color = '#B91C1C';
                    }
                    btn.style.fontWeight = '700';
                } else {
                    btn.style.border = '1.5px solid #E5E7EB';
                    btn.style.background = '#F3F4F6';
                    btn.style.color = '#374151';
                    btn.style.fontWeight = '600';
                }
            });
            this.renderTable();
        };

        document.getElementById('btnAddExpense').addEventListener('click', () => this.showForm());
        document.getElementById('btnExportExpenseExcel').addEventListener('click', () => this.exportExcel());
        document.getElementById('btnFilterExp').addEventListener('click', () => this.fetchData());
        document.getElementById('filterExpMonth').addEventListener('change', () => this.fetchData());
        document.getElementById('filterExpType').addEventListener('change', (e) => {
            syncTypeUI(e.target.value || '');
        });
        document.querySelectorAll('[data-exp-type]').forEach((btn) => {
            btn.addEventListener('click', () => {
                syncTypeUI(btn.getAttribute('data-exp-type') || '');
            });
        });
        document.getElementById('btnResetExpFilter').addEventListener('click', () => {
            const monthEl = document.getElementById('filterExpMonth');
            const searchEl = document.getElementById('searchExpenses');
            const monthWasSet = !!(monthEl && monthEl.value);
            if (monthEl) monthEl.value = '';
            if (searchEl) searchEl.value = '';
            this.searchQuery = '';
            syncTypeUI('');
            if (monthWasSet) {
                this.fetchData();
            }
        });
        document.getElementById('searchExpenses').addEventListener('input', (e) => {
            this.searchQuery = e.target.value || '';
            this.renderTable();
        });
        this.fetchData();
    },

    async fetchData() {
        const month = document.getElementById('filterExpMonth').value;
        const periodLabel = month ? getMonthName(month) : 'Semua Periode';
        const query = new URLSearchParams();
        if (month) query.set('month', month);

        const queryString = query.toString();
        const result = await API.get(`/expenses/list.php${queryString ? `?${queryString}` : ''}`);
        const tbody = document.getElementById('expensesBody');
        const summaryEl = document.getElementById('expenseSummary');

        if (!result.success) {
            this.rows = [];
            tbody.innerHTML = `<tr><td colspan="6">${RajaUI.emptyState('Gagal memuat data')}</td></tr>`;
            return;
        }

        const summary = result.summary || {};
        const openingBalance = Number(summary.opening_balance || 0);
        const totalIn = Number(summary.total_in || 0);
        const totalOut = Number(summary.total_out || 0);
        const balance = Number(summary.balance || 0);

        summaryEl.innerHTML = `
            <div class="stat-grid" style="grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:0.65rem">
                <div class="stat-card" style="padding:0.75rem 1rem;background:linear-gradient(135deg,#F8FAFC,#EEF2FF)">
                    <p class="stat-card-value" style="font-size:1.05rem;color:#334155">${formatRupiah(openingBalance)}</p>
                    <p class="stat-card-label">Saldo Awal ${periodLabel}</p>
                </div>
                <div class="stat-card" style="padding:0.75rem 1rem;background:linear-gradient(135deg,#ECFDF5,#F0FDF4)">
                    <p class="stat-card-value" style="font-size:1.05rem;color:#166534">${formatRupiah(totalIn)}</p>
                    <p class="stat-card-label">Uang Masuk ${periodLabel}</p>
                </div>
                <div class="stat-card" style="padding:0.75rem 1rem;background:linear-gradient(135deg,#FEF2F2,#FFF1F2)">
                    <p class="stat-card-value" style="font-size:1.05rem;color:#B91C1C">${formatRupiah(totalOut)}</p>
                    <p class="stat-card-label">Uang Keluar ${periodLabel}</p>
                </div>
                <div class="stat-card" style="padding:0.75rem 1rem;background:linear-gradient(135deg,#EFF6FF,#F8FAFC)">
                    <p class="stat-card-value" style="font-size:1.05rem;color:${balance >= 0 ? '#1D4ED8' : '#B91C1C'}">${formatRupiah(balance)}</p>
                    <p class="stat-card-label">Saldo Akhir</p>
                </div>
            </div>
        `;

        this.rows = Array.isArray(result.data) ? result.data : [];
        this.renderTable();
    },

    renderTable() {
        const tbody = document.getElementById('expensesBody');
        const metaEl = document.getElementById('expensesSearchMeta');
        const filteredSummaryEl = document.getElementById('expensesFilteredSummary');
        if (!tbody) return;

        if (!this.rows.length) {
            if (metaEl) metaEl.textContent = '';
            if (filteredSummaryEl) filteredSummaryEl.style.display = 'none';
            tbody.innerHTML = `<tr><td colspan="6">${RajaUI.emptyState('Tidak ada data keuangan')}</td></tr>`;
            return;
        }

        const keyword = (this.searchQuery || '').trim();
        const typeFilter = this.selectedType || '';
        const isFiltering = !!(keyword || typeFilter);
        const filtered = this.getFilteredRows(this.rows);

        const filteredIn = filtered.reduce((sum, exp) => sum + Number(exp.money_in || 0), 0);
        const filteredOut = filtered.reduce((sum, exp) => sum + Number(exp.money_out || 0), 0);

        if (metaEl) {
            metaEl.textContent = isFiltering
                ? `Menampilkan ${filtered.length} dari ${this.rows.length} transaksi`
                : `Total ${this.rows.length} transaksi`;
        }

        if (filteredSummaryEl) {
            if (isFiltering) {
                const labelParts = [];
                if (typeFilter === 'in') labelParts.push('Filter: Uang Masuk');
                if (typeFilter === 'out') labelParts.push('Filter: Uang Keluar');
                if (keyword) labelParts.push(`Pencarian: "${keyword}"`);

                const totalText = typeFilter === 'in'
                    ? `Total Uang Masuk: <strong style="color:#166534">${formatRupiah(filteredIn)}</strong>`
                    : (typeFilter === 'out'
                        ? `Total Uang Keluar: <strong style="color:#B91C1C">${formatRupiah(filteredOut)}</strong>`
                        : `Masuk: <strong style="color:#166534">${formatRupiah(filteredIn)}</strong> &bull; Keluar: <strong style="color:#B91C1C">${formatRupiah(filteredOut)}</strong>`);

                filteredSummaryEl.style.display = 'block';
                filteredSummaryEl.innerHTML = `
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:0.75rem;flex-wrap:wrap;padding:0.7rem 0.95rem;border-radius:12px;background:#F8FAFC;border:1px solid #E2E8F0;font-size:0.84rem;color:#334155">
                        <div><strong>${labelParts.join(' • ')}</strong> (${filtered.length} transaksi)</div>
                        <div>${totalText}</div>
                    </div>
                `;
            } else {
                filteredSummaryEl.style.display = 'none';
                filteredSummaryEl.innerHTML = '';
            }
        }

        if (!filtered.length) {
            tbody.innerHTML = `<tr><td colspan="6">${RajaUI.emptyState('Transaksi tidak ditemukan untuk filter/kata kunci tersebut')}</td></tr>`;
            return;
        }

        tbody.innerHTML = filtered.map((exp, i) => {
            const moneyIn = Number(exp.money_in || 0);
            const moneyOut = Number(exp.money_out || 0);
            const isAuto = Boolean(exp.is_auto);
            return `
                <tr>
                    <td>${i + 1}</td>
                    <td>${formatDate(exp.transaction_date || exp.expense_date)}</td>
                    <td>
                        <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap">
                            <span>${exp.description || '-'}</span>
                            ${isAuto ? '<span style="display:inline-flex;align-items:center;padding:0.2rem 0.45rem;border-radius:999px;background:#ECFDF5;color:#166534;font-size:0.68rem;font-weight:700;border:1px solid #BBF7D0">Auto Setoran</span>' : ''}
                        </div>
                    </td>
                    <td style="font-weight:700;color:#166534">${moneyIn > 0 ? formatRupiah(moneyIn) : '-'}</td>
                    <td style="font-weight:700;color:#DC2626">${moneyOut > 0 ? formatRupiah(moneyOut) : '-'}</td>
                    <td style="font-weight:800;color:${Number(exp.running_balance || 0) >= 0 ? '#1D4ED8' : '#B91C1C'}">${formatRupiah(Number(exp.running_balance || 0))}</td>
                </tr>
            `;
        }).join('');
    },

    showForm(exp = null) {
        const isEdit = !!exp;
        RajaUI.formModal({
            title: isEdit ? 'Edit Transaksi Keuangan' : 'Tambah Transaksi Keuangan',
            submitText: isEdit ? 'Perbarui' : 'Simpan',
            fields: [
                {
                    name: 'transaction_type',
                    label: 'Jenis Transaksi',
                    type: 'select',
                    value: exp?.transaction_type || 'out',
                    required: true,
                    options: [
                        { value: 'in', label: 'Uang Masuk' },
                        { value: 'out', label: 'Uang Keluar' }
                    ]
                },
                { name: 'description', label: 'Keterangan', type: 'textarea', value: exp?.description, required: true, placeholder: 'Contoh: Modal tambahan / biaya operasional' },
                { name: 'amount', label: 'Jumlah (Rp)', type: 'number', value: exp?.amount, required: true, placeholder: '0' },
                { name: 'expense_date', label: 'Tanggal', type: 'date', value: exp?.expense_date || new Date().toISOString().slice(0, 10), required: true }
            ],
            onSubmit: async (data, btn) => {
                if (isEdit) data.id = exp.id;
                const endpoint = isEdit ? '/expenses/update.php' : '/expenses/create.php';
                const result = await API.post(endpoint, data, btn);
                if (result.success) {
                    RajaUI.toast(result.message, 'success');
                    this.fetchData();
                } else {
                    RajaUI.error(result.message);
                }
            }
        });
    },

    deleteExpense(id) {
        RajaUI.confirm('Hapus data keuangan ini?', async () => {
            const result = await API.post('/expenses/delete.php', { id });
            if (result.success) {
                RajaUI.toast(result.message, 'success');
                this.fetchData();
            } else {
                RajaUI.error(result.message);
            }
        });
    }
};
