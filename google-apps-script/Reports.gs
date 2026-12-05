/**
 * MoneyWise 3D - Reporting & Google Drive Spreadsheet Export Engine
 * File: Reports.gs
 */

const MONTH_NAMES_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

/**
 * Core report payload builder shared by all report periods and export formats.
 */
function buildReportDataset(reportTitle, filenameBase, startDate, endDate, includeMonthlyTrend) {
  const allTxns = getTransactions();
  const filtered = allTxns
    .filter(function (t) { return t.Date >= startDate && t.Date <= endDate; })
    .sort(function (a, b) { return a.Date.localeCompare(b.Date); });

  const summary = summarizeTransactionSlice(filtered, startDate, endDate);

  // Category breakdown array
  const categoryList = Object.keys(summary.categoryBreakdown)
    .map(function (cat) {
      const amt = Math.round(summary.categoryBreakdown[cat] * 100) / 100;
      return {
        category: cat,
        amount: amt,
        percentage: summary.totalExpenses > 0
          ? Math.round((amt / summary.totalExpenses) * 10000) / 100
          : 0
      };
    })
    .sort(function (a, b) { return b.amount - a.amount; });

  // Payment method breakdown array
  const paymentList = Object.keys(summary.paymentBreakdown)
    .map(function (pm) {
      const amt = Math.round(summary.paymentBreakdown[pm] * 100) / 100;
      return {
        paymentMethod: pm,
        amount: amt,
        percentage: summary.totalExpenses > 0
          ? Math.round((amt / summary.totalExpenses) * 10000) / 100
          : 0
      };
    })
    .sort(function (a, b) { return b.amount - a.amount; });

  // Daily spending summary
  const dailySummary = getDailySpending(startDate, endDate, filtered);

  // Monthly trend within the reporting period
  const monthlyMap = {};
  filtered.forEach(function (t) {
    const ym = t.Date.substring(0, 7); // YYYY-MM
    if (!monthlyMap[ym]) {
      monthlyMap[ym] = { period: ym, income: 0, expense: 0, savings: 0 };
    }
    if (t.Type === 'Income') monthlyMap[ym].income += t.Amount;
    else if (t.Type === 'Expense') monthlyMap[ym].expense += t.Amount;
  });

  const monthlyTrend = Object.keys(monthlyMap)
    .sort()
    .map(function (ym) {
      const m = monthlyMap[ym];
      m.income = Math.round(m.income * 100) / 100;
      m.expense = Math.round(m.expense * 100) / 100;
      m.savings = Math.round((m.income - m.expense) * 100) / 100;
      return m;
    });

  return {
    reportTitle: reportTitle,
    filenameBase: filenameBase,
    periodLabel: `${startDate} to ${endDate}`,
    startDate: startDate,
    endDate: endDate,
    generatedAt: Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyy-MM-dd HH:mm:ss'),
    summary: {
      totalIncome: summary.totalIncome,
      totalExpenses: summary.totalExpenses,
      netSavings: summary.netSavings,
      savingsPercentage: summary.savingsPercentage,
      avgDailyExpense: summary.avgDailyExpense,
      highestSpendingCategory: summary.highestSpendingCategory,
      transactionCount: summary.transactionCount
    },
    categoryBreakdown: categoryList,
    paymentMethodBreakdown: paymentList,
    dailySpending: dailySummary,
    monthlyTrend: includeMonthlyTrend ? monthlyTrend : [],
    transactions: filtered
  };
}

/**
 * Returns filtered transactions between inclusive startDate and endDate.
 */
function getFilteredTransactions(startDate, endDate) {
  const s = normalizeDateString(startDate);
  const e = normalizeDateString(endDate);
  if (e < s) throw new Error('End date cannot be earlier than Start date.');

  return getTransactions().filter(function (t) {
    return t.Date >= s && t.Date <= e;
  });
}

/**
 * A. Monthly Report
 */
function generateMonthlyReport(monthInput, yearInput) {
  const month = parseInt(monthInput, 10);
  const year = parseInt(yearInput, 10);
  if (!month || month < 1 || month > 12) throw new Error('Valid month (1-12) is required.');
  if (!year || year < 2000 || year > 2100) throw new Error('Valid year is required.');

  const mm = String(month).padStart(2, '0');
  const lastDay = new Date(year, month, 0).getDate();
  const startDate = `${year}-${mm}-01`;
  const endDate = `${year}-${mm}-${String(lastDay).padStart(2, '0')}`;
  const monthName = MONTH_NAMES_FULL[month - 1];

  return buildReportDataset(
    `MoneyWise 3D - Monthly Financial Report (${monthName} ${year})`,
    `MoneyWise_Monthly_${monthName}_${year}`,
    startDate,
    endDate,
    false
  );
}

/**
 * B. Quarterly Report (Q1: Jan-Mar, Q2: Apr-Jun, Q3: Jul-Sep, Q4: Oct-Dec)
 */
function generateQuarterlyReport(quarterInput, yearInput) {
  const quarter = parseInt(quarterInput, 10);
  const year = parseInt(yearInput, 10);
  if (!quarter || quarter < 1 || quarter > 4) throw new Error('Quarter must be 1, 2, 3, or 4.');
  if (!year || year < 2000 || year > 2100) throw new Error('Valid year is required.');

  const startMonth = (quarter - 1) * 3 + 1;
  const endMonth = quarter * 3;
  const lastDay = new Date(year, endMonth, 0).getDate();

  const startDate = `${year}-${String(startMonth).padStart(2, '0')}-01`;
  const endDate = `${year}-${String(endMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  return buildReportDataset(
    `MoneyWise 3D - Quarterly Financial Report (Q${quarter} ${year})`,
    `MoneyWise_Quarterly_Q${quarter}_${year}`,
    startDate,
    endDate,
    true
  );
}

/**
 * C. Yearly Report
 */
function generateYearlyReport(yearInput) {
  const year = parseInt(yearInput, 10);
  if (!year || year < 2000 || year > 2100) throw new Error('Valid year is required.');

  return buildReportDataset(
    `MoneyWise 3D - Annual Financial Report (${year})`,
    `MoneyWise_Yearly_${year}`,
    `${year}-01-01`,
    `${year}-12-31`,
    true
  );
}

/**
 * D & E. Custom Date Range or Complete All-Time Report
 */
function generateCustomReport(startDateInput, endDateInput, isCompleteExport) {
  if (isCompleteExport) {
    const all = getTransactions();
    const sortedDates = all.map(function (t) { return t.Date; }).sort();
    const start = sortedDates.length > 0 ? sortedDates[0] : normalizeDateString(new Date());
    const end = sortedDates.length > 0 ? sortedDates[sortedDates.length - 1] : start;

    return buildReportDataset(
      'MoneyWise 3D - Complete Financial History Report',
      `MoneyWise_Complete_Export_${end}`,
      start,
      end,
      true
    );
  }

  const startDate = normalizeDateString(startDateInput);
  const endDate = normalizeDateString(endDateInput);
  if (endDate < startDate) {
    throw new Error('To Date cannot be earlier than From Date.');
  }

  const fmtStart = startDate.split('-').reverse().join('-');
  const fmtEnd = endDate.split('-').reverse().join('-');

  return buildReportDataset(
    `MoneyWise 3D - Custom Financial Report (${fmtStart} to ${fmtEnd})`,
    `MoneyWise_Custom_Report_${fmtStart}_to_${fmtEnd}`,
    startDate,
    endDate,
    true
  );
}

/**
 * Creates a brand-new formatted Google Spreadsheet in Google Drive for the requested report.
 * Never modifies or overwrites MoneyWise_Database.
 */
function exportReportToGoogleSheets(reportData) {
  return withScriptLock(function () {
    if (!reportData || !reportData.summary) {
      throw new Error('Valid report dataset is required to generate Google Sheet.');
    }

    const fileName = reportData.filenameBase || `MoneyWise_Report_${Date.now()}`;
    const newSs = SpreadsheetApp.create(fileName);

    // 1. Summary Sheet
    const summarySheet = newSs.getActiveSheet();
    summarySheet.setName('Summary');
    const summaryRows = [
      [reportData.reportTitle, ''],
      ['Reporting Period', reportData.periodLabel],
      ['Generated At', reportData.generatedAt],
      ['', ''],
      ['KEY FINANCIAL METRICS', 'VALUE'],
      ['Total Income', reportData.summary.totalIncome],
      ['Total Expenses', reportData.summary.totalExpenses],
      ['Net Savings', reportData.summary.netSavings],
      ['Savings Percentage (%)', reportData.summary.savingsPercentage],
      ['Average Daily Expense', reportData.summary.avgDailyExpense],
      ['Highest Spending Category', `${reportData.summary.highestSpendingCategory.category} (${formatINR(reportData.summary.highestSpendingCategory.amount)})`],
      ['Total Transactions', reportData.summary.transactionCount]
    ];
    summarySheet.getRange(1, 1, summaryRows.length, 2).setValues(summaryRows);
    summarySheet.getRange('A1:B1').setFontWeight('bold').setFontSize(13).setBackground('#1e1b4b').setFontColor('#ffffff');
    summarySheet.getRange('A5:B5').setFontWeight('bold').setBackground('#312e81').setFontColor('#ffffff');
    summarySheet.getRange('B6:B8').setNumberFormat('₹#,##0.00');
    summarySheet.getRange('B10').setNumberFormat('₹#,##0.00');
    summarySheet.autoResizeColumns(1, 2);

    // 2. Transactions Sheet
    const txnSheet = newSs.insertSheet('Transactions');
    const txnHeaders = ['Transaction_ID', 'Date', 'Title', 'Type', 'Category', 'Amount', 'Payment_Method', 'Description'];
    txnSheet.getRange(1, 1, 1, txnHeaders.length).setValues([txnHeaders])
      .setFontWeight('bold').setBackground('#1e1b4b').setFontColor('#ffffff');

    if (reportData.transactions && reportData.transactions.length > 0) {
      const txnRows = reportData.transactions.map(function (t) {
        return [t.Transaction_ID, t.Date, t.Title, t.Type, t.Category, t.Amount, t.Payment_Method, t.Description];
      });
      txnSheet.getRange(2, 1, txnRows.length, txnHeaders.length).setValues(txnRows);
      txnSheet.getRange(2, 6, txnRows.length, 1).setNumberFormat('₹#,##0.00');
    }
    txnSheet.setFrozenRows(1);
    txnSheet.autoResizeColumns(1, txnHeaders.length);

    // 3. Category Analysis Sheet
    const catSheet = newSs.insertSheet('Category Analysis');
    catSheet.getRange(1, 1, 1, 3).setValues([['Category', 'Total Spent', 'Share (%)']])
      .setFontWeight('bold').setBackground('#1e1b4b').setFontColor('#ffffff');
    if (reportData.categoryBreakdown && reportData.categoryBreakdown.length > 0) {
      const catRows = reportData.categoryBreakdown.map(function (c) {
        return [c.category, c.amount, c.percentage];
      });
      catSheet.getRange(2, 1, catRows.length, 3).setValues(catRows);
      catSheet.getRange(2, 2, catRows.length, 1).setNumberFormat('₹#,##0.00');
    }
    catSheet.autoResizeColumns(1, 3);

    // 4. Income and Expenses Sheet (Monthly or Daily Trend)
    const trendSheet = newSs.insertSheet('Income and Expenses');
    const useMonthly = reportData.monthlyTrend && reportData.monthlyTrend.length > 0;
    const trendHeaders = [useMonthly ? 'Month' : 'Date', 'Income', 'Expenses', 'Net Savings'];
    trendSheet.getRange(1, 1, 1, 4).setValues([trendHeaders])
      .setFontWeight('bold').setBackground('#1e1b4b').setFontColor('#ffffff');

    const trendRows = useMonthly
      ? reportData.monthlyTrend.map(function (m) { return [m.period, m.income, m.expense, m.savings]; })
      : (reportData.dailySpending || []).map(function (d) { return [d.date, d.income, d.expense, d.income - d.expense]; });

    if (trendRows.length > 0) {
      trendSheet.getRange(2, 1, trendRows.length, 4).setValues(trendRows);
      trendSheet.getRange(2, 2, trendRows.length, 3).setNumberFormat('₹#,##0.00');
    }
    trendSheet.autoResizeColumns(1, 4);

    return {
      fileName: fileName,
      spreadsheetUrl: newSs.getUrl()
    };
  });
}