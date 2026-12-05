/**
 * MoneyWise 3D — Reports & Multi-Format Export Engine
 * Supports Monthly, Quarterly (Q1-Q4), Yearly, Custom Date Range, and Complete Data exports
 * in Excel (.xlsx), CSV (.csv), PDF (.pdf), and standalone Google Sheets (Google Drive).
 */
(function (window) {
  'use strict';

  const MONTHS_FULL = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const reportConfig = {
    mode: 'monthly', // monthly | quarterly | yearly | custom | complete
    month: new Date().getMonth() + 1,
    quarter: Math.floor(new Date().getMonth() / 3) + 1,
    year: new Date().getFullYear(),
    startDate: '',
    endDate: ''
  };

  let activeReportData = null;
  let isInitialized = false;

  function renderSectionMarkup() {
    const section = document.getElementById('section-reports');
    if (!section) return;

    const nowYear = new Date().getFullYear();
    const yearOpts = [nowYear - 2, nowYear - 1, nowYear, nowYear + 1]
      .map((y) => `<option value="${y}" ${y === reportConfig.year ? 'selected' : ''}>${y}</option>`)
      .join('');

    const monthOpts = MONTHS_FULL
      .map((m, idx) => `<option value="${idx + 1}" ${(idx + 1) === reportConfig.month ? 'selected' : ''}>${m}</option>`)
      .join('');

    const defaultStart = `${nowYear}-${String(reportConfig.month).padStart(2, '0')}-01`;
    const lastDay = new Date(nowYear, reportConfig.month, 0).getDate();
    const defaultEnd = `${nowYear}-${String(reportConfig.month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    reportConfig.startDate = defaultStart;
    reportConfig.endDate = defaultEnd;

    section.innerHTML = `
      <div class="glass-card reports-header-bar">
        <div>
          <h2>Reports &amp; Export</h2>
          <p>Generate period reports and export to Excel (.xlsx), CSV, PDF, or Google Drive Sheets</p>
        </div>
        <button type="button" id="previewReportBtn" class="btn btn-secondary btn-sm">
          <i data-lucide="eye"></i>
          <span>Load Report Preview</span>
        </button>
      </div>

      <div class="glass-card reports-builder-card">
        <div class="report-mode-tabs" role="group" aria-label="Report Period Type">
          <button type="button" class="chip-btn active" data-report-mode="monthly">Monthly</button>
          <button type="button" class="chip-btn" data-report-mode="quarterly">Quarterly</button>
          <button type="button" class="chip-btn" data-report-mode="yearly">Yearly</button>
          <button type="button" class="chip-btn" data-report-mode="custom">Custom Dates</button>
          <button type="button" class="chip-btn" data-report-mode="complete">Complete Data</button>
        </div>

        <div id="reportParamsContainer" class="report-params-grid"></div>

        <div id="reportExportStatus" class="alert-box alert-info hidden"></div>

        <div class="export-actions-bar">
          <span id="reportFilenamePreview" style="font-size:0.8rem;color:var(--text-muted);">
            Output file: MoneyWise_Monthly_${MONTHS_FULL[reportConfig.month - 1]}_${reportConfig.year}.xlsx
          </span>

          <div class="export-buttons-group">
            <button type="button" id="exportExcelBtn" class="btn btn-primary btn-sm">
              <i data-lucide="file-spreadsheet"></i>
              <span>Export Excel (.xlsx)</span>
            </button>
            <button type="button" id="exportCsvBtn" class="btn btn-secondary btn-sm">
              <i data-lucide="file-text"></i>
              <span>Export CSV</span>
            </button>
            <button type="button" id="exportPdfBtn" class="btn btn-secondary btn-sm">
              <i data-lucide="printer"></i>
              <span>Export PDF</span>
            </button>
            <button type="button" id="exportSheetsBtn" class="btn btn-secondary btn-sm">
              <i data-lucide="sheet"></i>
              <span>Save to Google Sheets</span>
            </button>
          </div>
        </div>
      </div>

      <div class="glass-card report-preview-card">
        <div class="card-header" style="margin-bottom:0;">
          <div>
            <h3 id="reportPreviewTitle">Report Summary Preview</h3>
            <p id="reportPreviewPeriod" style="font-size:0.78rem;color:var(--text-secondary);">Select period and click Load Report Preview or any Export button</p>
          </div>
          <span class="muted-tag" id="reportHighestCatTag">Top Expense: --</span>
        </div>

        <div class="report-kpis-row">
          <div class="report-kpi-mini">
            <span>Total Income</span>
            <strong id="repKpiIncome">₹0.00</strong>
          </div>
          <div class="report-kpi-mini">
            <span>Total Expenses</span>
            <strong id="repKpiExpense">₹0.00</strong>
          </div>
          <div class="report-kpi-mini">
            <span>Net Savings</span>
            <strong id="repKpiSavings">₹0.00</strong>
          </div>
          <div class="report-kpi-mini">
            <span>Savings Rate</span>
            <strong id="repKpiSavingsPct">0.00%</strong>
          </div>
        </div>

        <div class="report-breakdowns-grid">
          <div class="report-subpanel">
            <h4>Category-Wise Breakdown</h4>
            <div id="repCategoryList" class="breakdown-mini-list">
              <div class="empty-state" style="padding:12px;">No preview data loaded yet.</div>
            </div>
          </div>
          <div class="report-subpanel">
            <h4>Payment Method Breakdown</h4>
            <div id="repPaymentList" class="breakdown-mini-list">
              <div class="empty-state" style="padding:12px;">No preview data loaded yet.</div>
            </div>
          </div>
        </div>

        <div class="report-subpanel">
          <h4>Daily &amp; Period Trend Summary</h4>
          <div id="repTrendContainer" class="table-responsive">
            <div class="empty-state" style="padding:12px;">No trend rows available.</div>
          </div>
        </div>

        <div>
          <h4 style="font-size:0.9rem;font-weight:700;margin-bottom:10px;">Transactions in Report</h4>
          <div id="repTransactionsContainer" class="table-responsive">
            <div class="empty-state">Load a report preview to inspect transactions.</div>
          </div>
        </div>
      </div>
    `;

    if (window.lucide) lucide.createIcons();
    renderModeParameters(monthOpts, yearOpts);
    bindReportEvents();
  }

  function formatDateHyphen(isoDate) {
    if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '';
    const [y, m, d] = isoDate.split('-');
    return `${d}-${m}-${y}`;
  }

  function getExpectedFilenameBase() {
    if (reportConfig.mode === 'monthly') {
      return `MoneyWise_Monthly_${MONTHS_FULL[reportConfig.month - 1]}_${reportConfig.year}`;
    }
    if (reportConfig.mode === 'quarterly') {
      return `MoneyWise_Quarterly_Q${reportConfig.quarter}_${reportConfig.year}`;
    }
    if (reportConfig.mode === 'yearly') {
      return `MoneyWise_Yearly_${reportConfig.year}`;
    }
    if (reportConfig.mode === 'custom') {
      return `MoneyWise_Custom_Report_${formatDateHyphen(reportConfig.startDate)}_to_${formatDateHyphen(reportConfig.endDate)}`;
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    return `MoneyWise_Complete_Export_${todayIso}`;
  }

  function updateFilenamePreview() {
    const el = document.getElementById('reportFilenamePreview');
    if (el) {
      el.textContent = `Output file: ${getExpectedFilenameBase()}.xlsx`;
    }
  }

  function renderModeParameters(monthOpts, yearOpts) {
    const container = document.getElementById('reportParamsContainer');
    if (!container) return;

    if (reportConfig.mode === 'monthly') {
      container.innerHTML = `
        <div class="form-group">
          <label for="repMonthSelect">Select Month</label>
          <select id="repMonthSelect" class="form-select form-input-sm">${monthOpts}</select>
        </div>
        <div class="form-group">
          <label for="repYearSelect">Select Year</label>
          <select id="repYearSelect" class="form-select form-input-sm">${yearOpts}</select>
        </div>
        <div></div>
      `;
      document.getElementById('repMonthSelect')?.addEventListener('change', (e) => {
        reportConfig.month = parseInt(e.target.value, 10);
        updateFilenamePreview();
      });
      document.getElementById('repYearSelect')?.addEventListener('change', (e) => {
        reportConfig.year = parseInt(e.target.value, 10);
        updateFilenamePreview();
      });
    } else if (reportConfig.mode === 'quarterly') {
      container.innerHTML = `
        <div class="form-group">
          <label for="repQuarterSelect">Select Quarter</label>
          <select id="repQuarterSelect" class="form-select form-input-sm">
            <option value="1" ${reportConfig.quarter === 1 ? 'selected' : ''}>Q1 (January – March)</option>
            <option value="2" ${reportConfig.quarter === 2 ? 'selected' : ''}>Q2 (April – June)</option>
            <option value="3" ${reportConfig.quarter === 3 ? 'selected' : ''}>Q3 (July – September)</option>
            <option value="4" ${reportConfig.quarter === 4 ? 'selected' : ''}>Q4 (October – December)</option>
          </select>
        </div>
        <div class="form-group">
          <label for="repYearSelect">Select Year</label>
          <select id="repYearSelect" class="form-select form-input-sm">${yearOpts}</select>
        </div>
        <div></div>
      `;
      document.getElementById('repQuarterSelect')?.addEventListener('change', (e) => {
        reportConfig.quarter = parseInt(e.target.value, 10);
        updateFilenamePreview();
      });
      document.getElementById('repYearSelect')?.addEventListener('change', (e) => {
        reportConfig.year = parseInt(e.target.value, 10);
        updateFilenamePreview();
      });
    } else if (reportConfig.mode === 'yearly') {
      container.innerHTML = `
        <div class="form-group">
          <label for="repYearSelect">Select Year</label>
          <select id="repYearSelect" class="form-select form-input-sm">${yearOpts}</select>
        </div>
        <div></div>
        <div></div>
      `;
      document.getElementById('repYearSelect')?.addEventListener('change', (e) => {
        reportConfig.year = parseInt(e.target.value, 10);
        updateFilenamePreview();
      });
    } else if (reportConfig.mode === 'custom') {
      container.innerHTML = `
        <div class="form-group">
          <label for="repFromDate">From Date (Inclusive)</label>
          <input type="date" id="repFromDate" class="form-input form-input-sm" value="${reportConfig.startDate}" />
        </div>
        <div class="form-group">
          <label for="repToDate">To Date (Inclusive)</label>
          <input type="date" id="repToDate" class="form-input form-input-sm" value="${reportConfig.endDate}" />
        </div>
        <div></div>
      `;
      document.getElementById('repFromDate')?.addEventListener('change', (e) => {
        reportConfig.startDate = e.target.value;
        updateFilenamePreview();
      });
      document.getElementById('repToDate')?.addEventListener('change', (e) => {
        reportConfig.endDate = e.target.value;
        updateFilenamePreview();
      });
    } else {
      container.innerHTML = `
        <div style="grid-column: 1 / -1; font-size: 0.84rem; color: var(--text-secondary);">
          Exports all available financial records across your entire history in <strong>MoneyWise_Database</strong>.
        </div>
      `;
    }

    updateFilenamePreview();
  }

  function setExportStatus(type, message, linkUrl, linkLabel) {
    const box = document.getElementById('reportExportStatus');
    if (!box) return;
    if (!message) {
      box.classList.add('hidden');
      return;
    }
    box.className = `alert-box alert-${type}`;
    box.innerHTML = `
      <span>${window.MoneyWiseApp.escapeHtml(message)}</span>
      ${linkUrl ? `<a href="${window.MoneyWiseApp.escapeHtml(linkUrl)}" target="_blank" rel="noopener noreferrer">${window.MoneyWiseApp.escapeHtml(linkLabel || 'Open Sheet')}</a>` : ''}
    `;
    box.classList.remove('hidden');
  }

  function setExportButtonsBusy(busy) {
    ['previewReportBtn', 'exportExcelBtn', 'exportCsvBtn', 'exportPdfBtn', 'exportSheetsBtn'].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) btn.disabled = busy;
    });
  }

  async function fetchReportPayload() {
    if (reportConfig.mode === 'monthly') {
      const res = await window.MoneyWiseAPI.call('generateMonthlyReport', {
        month: reportConfig.month,
        year: reportConfig.year
      }, { dedupe: false });
      return res.data;
    }
    if (reportConfig.mode === 'quarterly') {
      const res = await window.MoneyWiseAPI.call('generateQuarterlyReport', {
        quarter: reportConfig.quarter,
        year: reportConfig.year
      }, { dedupe: false });
      return res.data;
    }
    if (reportConfig.mode === 'yearly') {
      const res = await window.MoneyWiseAPI.call('generateYearlyReport', {
        year: reportConfig.year
      }, { dedupe: false });
      return res.data;
    }
    if (reportConfig.mode === 'custom') {
      if (!reportConfig.startDate || !reportConfig.endDate || reportConfig.endDate < reportConfig.startDate) {
        throw new Error('Select a valid From Date and To Date (To Date must be on or after From Date).');
      }
      const res = await window.MoneyWiseAPI.call('generateCustomReport', {
        startDate: reportConfig.startDate,
        endDate: reportConfig.endDate,
        isCompleteExport: false
      }, { dedupe: false });
      return res.data;
    }
    const res = await window.MoneyWiseAPI.call('generateCustomReport', {
      isCompleteExport: true
    }, { dedupe: false });
    return res.data;
  }

  function renderReportPreview(data) {
    activeReportData = data;
    if (!data || !data.summary) return;

    const currency = window.MoneyWiseDB.state.settings.currency_code || 'INR';
    const dateFmt = window.MoneyWiseDB.state.settings.date_format || 'DD-MM-YYYY';
    const fmt = (v) => window.MoneyWiseApp.formatCurrency(v, currency);
    const esc = window.MoneyWiseApp.escapeHtml;

    document.getElementById('reportPreviewTitle').textContent = data.reportTitle || 'Report Preview';
    document.getElementById('reportPreviewPeriod').textContent =
      `Period: ${data.periodLabel} • Generated: ${data.generatedAt} • Avg Daily Expense: ${fmt(data.summary.avgDailyExpense)}`;

    const hc = data.summary.highestSpendingCategory || { category: 'None', amount: 0, percentage: 0 };
    document.getElementById('reportHighestCatTag').textContent =
      hc.category !== 'None' ? `Top Expense: ${hc.category} (${hc.percentage}%)` : 'Top Expense: None';

    document.getElementById('repKpiIncome').textContent = fmt(data.summary.totalIncome);
    document.getElementById('repKpiExpense').textContent = fmt(data.summary.totalExpenses);
    document.getElementById('repKpiSavings').textContent = fmt(data.summary.netSavings);
    document.getElementById('repKpiSavingsPct').textContent = `${Number(data.summary.savingsPercentage || 0).toFixed(2)}%`;

    // Category Breakdown
    const catListEl = document.getElementById('repCategoryList');
    const cats = data.categoryBreakdown || [];
    catListEl.innerHTML = cats.length === 0
      ? '<div class="empty-state" style="padding:10px;">No expense categories in period.</div>'
      : cats.map((c) => `
          <div class="breakdown-mini-row">
            <span><strong>${esc(c.category)}</strong> (${Number(c.percentage).toFixed(1)}%)</span>
            <strong>${esc(fmt(c.amount))}</strong>
          </div>
        `).join('');

    // Payment Method Breakdown
    const payListEl = document.getElementById('repPaymentList');
    const pays = data.paymentMethodBreakdown || [];
    payListEl.innerHTML = pays.length === 0
      ? '<div class="empty-state" style="padding:10px;">No payment method records in period.</div>'
      : pays.map((p) => `
          <div class="breakdown-mini-row">
            <span><strong>${esc(p.paymentMethod)}</strong> (${Number(p.percentage).toFixed(1)}%)</span>
            <strong>${esc(fmt(p.amount))}</strong>
          </div>
        `).join('');

    // Trend Summary (Monthly trend if present, else Daily spending)
    const trendEl = document.getElementById('repTrendContainer');
    const hasMonthly = Array.isArray(data.monthlyTrend) && data.monthlyTrend.length > 0;
    const trendRows = hasMonthly ? data.monthlyTrend : (data.dailySpending || []);
    if (!trendRows || trendRows.length === 0) {
      trendEl.innerHTML = '<div class="empty-state" style="padding:10px;">No trend rows available.</div>';
    } else {
      const col1Header = hasMonthly ? 'Month' : 'Date';
      trendEl.innerHTML = `
        <table class="data-table">
          <thead>
            <tr>
              <th>${col1Header}</th>
              <th>Income</th>
              <th>Expenses</th>
              <th>Net Savings</th>
            </tr>
          </thead>
          <tbody>
            ${trendRows.map((r) => {
              const label = hasMonthly ? r.period : esc(window.MoneyWiseApp.formatDateDisplay(r.date, dateFmt));
              const net = Number(r.savings !== undefined ? r.savings : ((Number(r.income) || 0) - (Number(r.expense) || 0)));
              return `
                <tr>
                  <td>${label}</td>
                  <td class="amt-income">${esc(fmt(r.income || 0))}</td>
                  <td class="amt-expense">${esc(fmt(r.expense || 0))}</td>
                  <td><strong>${esc(fmt(net))}</strong></td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      `;
    }

    // Transactions table
    const txnEl = document.getElementById('repTransactionsContainer');
    const txns = data.transactions || [];
    if (txns.length === 0) {
      txnEl.innerHTML = '<div class="empty-state">No transactions found in the selected period.</div>';
    } else {
      txnEl.innerHTML = `
        <table class="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Title</th>
              <th>Category</th>
              <th>Type</th>
              <th>Method</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            ${txns.map((t) => `
              <tr>
                <td>${esc(window.MoneyWiseApp.formatDateDisplay(t.Date, dateFmt))}</td>
                <td><strong>${esc(t.Title)}</strong></td>
                <td>${esc(t.Category)}</td>
                <td><span class="badge-type ${t.Type === 'Income' ? 'badge-income' : 'badge-expense'}">${esc(t.Type)}</span></td>
                <td>${esc(t.Payment_Method)}</td>
                <td class="${t.Type === 'Income' ? 'amt-income' : 'amt-expense'}">${t.Type === 'Income' ? '+' : '-'}${esc(fmt(t.Amount))}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    }
  }

  function exportToExcel(data) {
    if (typeof XLSX === 'undefined') {
      throw new Error('SheetJS (XLSX) library is not loaded.');
    }
    const wb = XLSX.utils.book_new();
    const s = data.summary || {};
    const hc = s.highestSpendingCategory || { category: 'None', amount: 0, percentage: 0 };

    // 1. Summary Sheet
    const summaryRows = [
      ['Report Title', data.reportTitle],
      ['Reporting Period', data.periodLabel],
      ['Generated At', data.generatedAt],
      ['Total Income', Number(s.totalIncome) || 0],
      ['Total Expenses', Number(s.totalExpenses) || 0],
      ['Net Savings', Number(s.netSavings) || 0],
      ['Savings Percentage (%)', Number(s.savingsPercentage) || 0],
      ['Average Daily Expense', Number(s.avgDailyExpense) || 0],
      ['Highest Spending Category', `${hc.category} (${hc.percentage}%)`],
      ['Transaction Count', Number(s.transactionCount) || 0]
    ];
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

    // 2. Transactions Sheet
    const txnRows = (data.transactions || []).map((t) => ({
      Transaction_ID: t.Transaction_ID,
      Date: t.Date,
      Title: t.Title,
      Type: t.Type,
      Category: t.Category,
      Amount: Number(t.Amount) || 0,
      Payment_Method: t.Payment_Method,
      Description: t.Description || ''
    }));
    const wsTxns = XLSX.utils.json_to_sheet(txnRows.length ? txnRows : [{
      Transaction_ID: '', Date: '', Title: 'No transactions in period', Type: '', Category: '', Amount: 0, Payment_Method: '', Description: ''
    }]);
    XLSX.utils.book_append_sheet(wb, wsTxns, 'Transactions');

    // 3. Category Analysis Sheet
    const catRows = (data.categoryBreakdown || []).map((c) => ({
      Category: c.category,
      Amount: Number(c.amount) || 0,
      Percentage: Number(c.percentage) || 0
    }));
    const wsCat = XLSX.utils.json_to_sheet(catRows.length ? catRows : [{ Category: 'None', Amount: 0, Percentage: 0 }]);
    XLSX.utils.book_append_sheet(wb, wsCat, 'Category Analysis');

    // 4. Income and Expenses Sheet
    const useMonthly = Array.isArray(data.monthlyTrend) && data.monthlyTrend.length > 0;
    const trendSource = useMonthly ? data.monthlyTrend : (data.dailySpending || []);
    const ieRows = trendSource.map((r) => ({
      Period: useMonthly ? r.period : r.date,
      Income: Number(r.income) || 0,
      Expenses: Number(r.expense) || 0,
      Net_Savings: Number(r.savings !== undefined ? r.savings : ((Number(r.income) || 0) - (Number(r.expense) || 0)))
    }));
    const wsIe = XLSX.utils.json_to_sheet(ieRows.length ? ieRows : [{ Period: '', Income: 0, Expenses: 0, Net_Savings: 0 }]);
    XLSX.utils.book_append_sheet(wb, wsIe, 'Income and Expenses');

    const fileName = `${data.filenameBase || getExpectedFilenameBase()}.xlsx`;
    XLSX.writeFile(wb, fileName);
    return fileName;
  }

  function csvEscape(val) {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function exportToCsv(data) {
    const lines = [];
    lines.push(['Report Title', data.reportTitle].map(csvEscape).join(','));
    lines.push(['Reporting Period', data.periodLabel].map(csvEscape).join(','));
    lines.push(['Total Income', data.summary.totalIncome].map(csvEscape).join(','));
    lines.push(['Total Expenses', data.summary.totalExpenses].map(csvEscape).join(','));
    lines.push(['Net Savings', data.summary.netSavings].map(csvEscape).join(','));
    lines.push(['Savings Percentage (%)', data.summary.savingsPercentage].map(csvEscape).join(','));
    lines.push('');
    lines.push(['Transaction_ID', 'Date', 'Title', 'Type', 'Category', 'Amount', 'Payment_Method', 'Description'].map(csvEscape).join(','));

    (data.transactions || []).forEach((t) => {
      lines.push([
        t.Transaction_ID,
        t.Date,
        t.Title,
        t.Type,
        t.Category,
        t.Amount,
        t.Payment_Method,
        t.Description || ''
      ].map(csvEscape).join(','));
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const fileName = `${data.filenameBase || getExpectedFilenameBase()}.csv`;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return fileName;
  }

  function exportToPdf(data) {
    const jsPdfLib = window.jspdf && window.jspdf.jsPDF;
    if (!jsPdfLib) {
      throw new Error('jsPDF library is not loaded.');
    }

    const currency = window.MoneyWiseDB.state.settings.currency_code || 'INR';
    const fmt = (v) => window.MoneyWiseApp.formatCurrency(v, currency);
    const doc = new jsPdfLib({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const s = data.summary || {};
    const hc = s.highestSpendingCategory || { category: 'None', amount: 0, percentage: 0 };

    doc.setFontSize(16);
    doc.text(String(data.reportTitle || 'MoneyWise 3D Financial Report'), 40, 46);

    doc.setFontSize(10);
    doc.text(`Reporting Period: ${data.periodLabel}   |   Generated: ${data.generatedAt}`, 40, 66);

    // Summary Table
    if (typeof doc.autoTable === 'function') {
      doc.autoTable({
        startY: 82,
        head: [['Metric', 'Value']],
        body: [
          ['Total Income', fmt(s.totalIncome)],
          ['Total Expenses', fmt(s.totalExpenses)],
          ['Net Savings', fmt(s.netSavings)],
          ['Savings Percentage', `${Number(s.savingsPercentage || 0).toFixed(2)}%`],
          ['Average Daily Expense', fmt(s.avgDailyExpense)],
          ['Highest Spending Category', `${hc.category} (${fmt(hc.amount)} / ${hc.percentage}%)`]
        ]
      });

      // Category Breakdown Table
      const afterSummaryY = (doc.lastAutoTable && doc.lastAutoTable.finalY) ? doc.lastAutoTable.finalY + 20 : 220;
      doc.setFontSize(12);
      doc.text('Category Breakdown', 40, afterSummaryY);

      doc.autoTable({
        startY: afterSummaryY + 8,
        head: [['Category', 'Amount', 'Share (%)']],
        body: (data.categoryBreakdown || []).map((c) => [
          c.category,
          fmt(c.amount),
          `${Number(c.percentage || 0).toFixed(1)}%`
        ])
      });

      // Transactions Table
      const afterCatY = (doc.lastAutoTable && doc.lastAutoTable.finalY) ? doc.lastAutoTable.finalY + 20 : 360;
      doc.setFontSize(12);
      doc.text('Transactions', 40, afterCatY);

      doc.autoTable({
        startY: afterCatY + 8,
        head: [['Date', 'Title', 'Category', 'Type', 'Method', 'Amount']],
        body: (data.transactions || []).map((t) => [
          t.Date,
          t.Title,
          t.Category,
          t.Type,
          t.Payment_Method,
          fmt(t.Amount)
        ])
      });
    } else {
      doc.setFontSize(11);
      doc.text(`Total Income: ${fmt(s.totalIncome)} | Total Expenses: ${fmt(s.totalExpenses)} | Net Savings: ${fmt(s.netSavings)}`, 40, 96);
    }

    const fileName = `${data.filenameBase || getExpectedFilenameBase()}.pdf`;
    doc.save(fileName);
    return fileName;
  }

  async function handleExportAction(format) {
    setExportButtonsBusy(true);
    setExportStatus('info', `Preparing ${format.toUpperCase()} report...`);

    try {
      const payload = await fetchReportPayload();
      renderReportPreview(payload);

      if (format === 'xlsx') {
        const fileName = exportToExcel(payload);
        setExportStatus('success', `Downloaded Excel workbook: ${fileName}`);
        window.MoneyWiseApp?.showToast(`Exported ${fileName}`, 'success');
      } else if (format === 'csv') {
        const fileName = exportToCsv(payload);
        setExportStatus('success', `Downloaded CSV report: ${fileName}`);
        window.MoneyWiseApp?.showToast(`Exported ${fileName}`, 'success');
      } else if (format === 'pdf') {
        const fileName = exportToPdf(payload);
        setExportStatus('success', `Downloaded PDF report: ${fileName}`);
        window.MoneyWiseApp?.showToast(`Exported ${fileName}`, 'success');
      } else if (format === 'sheets') {
        setExportStatus('info', 'Creating formatted Google Spreadsheet in your Google Drive...');
        const res = await window.MoneyWiseAPI.call('exportReportToGoogleSheets', {
          reportData: payload
        }, { retries: 1, dedupe: false });
        const sheetInfo = res.data || {};
        setExportStatus(
          'success',
          `Created Google Sheet "${sheetInfo.fileName || payload.filenameBase}" in Google Drive.`,
          sheetInfo.spreadsheetUrl,
          'Open in Google Sheets'
        );
        window.MoneyWiseApp?.showToast('Report saved to Google Drive as a new Spreadsheet.', 'success');
      }
    } catch (err) {
      setExportStatus('error', err.message || 'Failed to generate or export report.');
      window.MoneyWiseApp?.showToast(err.message || 'Export failed.', 'error');
    } finally {
      setExportButtonsBusy(false);
    }
  }

  function bindReportEvents() {
    document.querySelectorAll('[data-report-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        reportConfig.mode = btn.dataset.reportMode;
        document.querySelectorAll('[data-report-mode]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        const nowYear = new Date().getFullYear();
        const yearOpts = [nowYear - 2, nowYear - 1, nowYear, nowYear + 1]
          .map((y) => `<option value="${y}" ${y === reportConfig.year ? 'selected' : ''}>${y}</option>`)
          .join('');
        const monthOpts = MONTHS_FULL
          .map((m, idx) => `<option value="${idx + 1}" ${(idx + 1) === reportConfig.month ? 'selected' : ''}>${m}</option>`)
          .join('');
        renderModeParameters(monthOpts, yearOpts);
      });
    });

    document.getElementById('previewReportBtn')?.addEventListener('click', async () => {
      setExportButtonsBusy(true);
      setExportStatus('info', 'Loading report preview from Google Sheets...');
      try {
        const payload = await fetchReportPayload();
        renderReportPreview(payload);
        setExportStatus('success', `Preview updated for ${payload.periodLabel}.`);
      } catch (err) {
        setExportStatus('error', err.message || 'Unable to load preview.');
        window.MoneyWiseApp?.showToast(err.message || 'Preview failed.', 'error');
      } finally {
        setExportButtonsBusy(false);
      }
    });

    document.getElementById('exportExcelBtn')?.addEventListener('click', () => handleExportAction('xlsx'));
    document.getElementById('exportCsvBtn')?.addEventListener('click', () => handleExportAction('csv'));
    document.getElementById('exportPdfBtn')?.addEventListener('click', () => handleExportAction('pdf'));
    document.getElementById('exportSheetsBtn')?.addEventListener('click', () => handleExportAction('sheets'));
  }

  function activate() {
    if (!isInitialized) {
      renderSectionMarkup();
      isInitialized = true;
    }
    if (!activeReportData) {
      fetchReportPayload().then(renderReportPreview).catch(() => {});
    }
  }

  window.MoneyWiseApp?.onSectionActivate('reports', activate);

  window.MoneyWiseReports = {
    activate
  };
})(window);