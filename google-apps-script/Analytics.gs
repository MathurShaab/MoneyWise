/**
 * MoneyWise 3D - Financial Analytics & Aggregation Engine
 * File: Analytics.gs
 */

/**
 * Helper: Resolves start/end dates (YYYY-MM-DD) from period filter options.
 */
function resolvePeriodBounds(options) {
  const opts = options || {};
  const now = new Date();
  const year = parseInt(opts.year, 10) || parseInt(Utilities.formatDate(now, APP_TIMEZONE, 'yyyy'), 10);
  const month = parseInt(opts.month, 10) || parseInt(Utilities.formatDate(now, APP_TIMEZONE, 'MM'), 10);
  const period = opts.period || 'current_month';

  if (period === 'custom' && opts.startDate && opts.endDate) {
    return {
      period: 'custom',
      startDate: normalizeDateString(opts.startDate),
      endDate: normalizeDateString(opts.endDate)
    };
  }

  if (period === 'current_year' || period === 'year') {
    return {
      period: 'current_year',
      startDate: `${year}-01-01`,
      endDate: `${year}-12-31`
    };
  }

  if (period === 'all_time') {
    return {
      period: 'all_time',
      startDate: '1970-01-01',
      endDate: '2099-12-31'
    };
  }

  // Default: specific month or current_month
  const targetYear = period === 'previous_month' ? (month === 1 ? year - 1 : year) : year;
  const targetMonth = period === 'previous_month' ? (month === 1 ? 12 : month - 1) : month;
  const mm = String(targetMonth).padStart(2, '0');
  const lastDay = new Date(targetYear, targetMonth, 0).getDate();

  return {
    period: period,
    year: targetYear,
    month: targetMonth,
    startDate: `${targetYear}-${mm}-01`,
    endDate: `${targetYear}-${mm}-${String(lastDay).padStart(2, '0')}`
  };
}

/**
 * Helper: Computes core metrics for a slice of transactions.
 */
function summarizeTransactionSlice(txns, startDate, endDate) {
  let totalIncome = 0;
  let totalExpenses = 0;
  const categoryTotals = {};
  const paymentTotals = {};

  txns.forEach(function (t) {
    const amt = Number(t.Amount) || 0;
    if (t.Type === 'Income') {
      totalIncome += amt;
    } else if (t.Type === 'Expense') {
      totalExpenses += amt;
      categoryTotals[t.Category] = (categoryTotals[t.Category] || 0) + amt;
      paymentTotals[t.Payment_Method] = (paymentTotals[t.Payment_Method] || 0) + amt;
    }
  });

  totalIncome = Math.round(totalIncome * 100) / 100;
  totalExpenses = Math.round(totalExpenses * 100) / 100;
  const netSavings = Math.round((totalIncome - totalExpenses) * 100) / 100;
  const savingsPercentage = totalIncome > 0
    ? Math.round((netSavings / totalIncome) * 10000) / 100
    : 0;

  // Calculate active days in range for average daily expense
  let dayCount = 1;
  if (startDate && endDate && startDate !== '1970-01-01') {
    const s = new Date(startDate + 'T00:00:00');
    const todayStr = Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyy-MM-dd');
    const effectiveEndStr = endDate > todayStr ? todayStr : endDate;
    const e = new Date(effectiveEndStr + 'T00:00:00');
    if (e >= s) {
      dayCount = Math.max(1, Math.round((e - s) / 86400000) + 1);
    }
  } else if (txns.length > 0) {
    const dates = txns.map(function (t) { return t.Date; }).sort();
    const s = new Date(dates[0] + 'T00:00:00');
    const e = new Date(dates[dates.length - 1] + 'T00:00:00');
    dayCount = Math.max(1, Math.round((e - s) / 86400000) + 1);
  }

  const avgDailyExpense = Math.round((totalExpenses / dayCount) * 100) / 100;

  let highestCategory = { category: 'None', amount: 0, percentage: 0 };
  Object.keys(categoryTotals).forEach(function (cat) {
    if (categoryTotals[cat] > highestCategory.amount) {
      highestCategory = {
        category: cat,
        amount: Math.round(categoryTotals[cat] * 100) / 100,
        percentage: totalExpenses > 0
          ? Math.round((categoryTotals[cat] / totalExpenses) * 10000) / 100
          : 0
      };
    }
  });

  return {
    totalIncome: totalIncome,
    totalExpenses: totalExpenses,
    netSavings: netSavings,
    savingsPercentage: savingsPercentage,
    avgDailyExpense: avgDailyExpense,
    highestSpendingCategory: highestCategory,
    categoryBreakdown: categoryTotals,
    paymentBreakdown: paymentTotals,
    transactionCount: txns.length
  };
}

/**
 * Comprehensive Dashboard payload combining period KPIs, all-time balance,
 * previous-month comparison, monthly trends, category distribution, and recent records.
 */
function getDashboardData(options) {
  const allTxns = getTransactions();
  const categories = getCategories(true);
  const bounds = resolvePeriodBounds(options);

  // Cumulative net balance across all recorded transactions
  let allTimeIncome = 0;
  let allTimeExpense = 0;
  allTxns.forEach(function (t) {
    if (t.Type === 'Income') allTimeIncome += t.Amount;
    else if (t.Type === 'Expense') allTimeExpense += t.Amount;
  });
  const totalBalance = Math.round((allTimeIncome - allTimeExpense) * 100) / 100;

  // Filtered period slice
  const periodTxns = allTxns.filter(function (t) {
    return t.Date >= bounds.startDate && t.Date <= bounds.endDate;
  });
  const currentSummary = summarizeTransactionSlice(periodTxns, bounds.startDate, bounds.endDate);

  // Previous month comparison
  const now = new Date();
  const curYear = bounds.year || parseInt(Utilities.formatDate(now, APP_TIMEZONE, 'yyyy'), 10);
  const curMonth = bounds.month || parseInt(Utilities.formatDate(now, APP_TIMEZONE, 'MM'), 10);
  const prevBounds = resolvePeriodBounds({ period: 'previous_month', year: curYear, month: curMonth });
  const prevTxns = allTxns.filter(function (t) {
    return t.Date >= prevBounds.startDate && t.Date <= prevBounds.endDate;
  });
  const prevSummary = summarizeTransactionSlice(prevTxns, prevBounds.startDate, prevBounds.endDate);

  const calcDeltaPct = function (curr, prev) {
    if (prev === 0) return curr > 0 ? 100 : 0;
    return Math.round(((curr - prev) / Math.abs(prev)) * 10000) / 100;
  };

  return {
    bounds: bounds,
    kpis: {
      totalBalance: totalBalance,
      totalIncome: currentSummary.totalIncome,
      totalExpenses: currentSummary.totalExpenses,
      netSavings: currentSummary.netSavings,
      savingsPercentage: currentSummary.savingsPercentage,
      avgDailyExpense: currentSummary.avgDailyExpense,
      highestSpendingCategory: currentSummary.highestSpendingCategory,
      transactionCount: currentSummary.transactionCount
    },
    previousMonthComparison: {
      period: `${prevBounds.year}-${String(prevBounds.month).padStart(2, '0')}`,
      previousIncome: prevSummary.totalIncome,
      previousExpenses: prevSummary.totalExpenses,
      previousSavings: prevSummary.netSavings,
      incomeChangePct: calcDeltaPct(currentSummary.totalIncome, prevSummary.totalIncome),
      expenseChangePct: calcDeltaPct(currentSummary.totalExpenses, prevSummary.totalExpenses),
      savingsChangePct: calcDeltaPct(currentSummary.netSavings, prevSummary.netSavings)
    },
    categoryAnalytics: getCategoryAnalytics(options, allTxns, categories),
    monthlyTrends: getIncomeExpenseComparison(curYear, allTxns),
    dailySpending: getDailySpending(bounds.startDate, bounds.endDate, allTxns),
    recentTransactions: periodTxns.slice(0, 8)
  };
}

/**
 * Returns monthly totals for a given year (12 months).
 */
function getMonthlyAnalytics(yearInput) {
  const year = parseInt(yearInput, 10) || parseInt(Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyy'), 10);
  return getIncomeExpenseComparison(year);
}

/**
 * Category-wise spending breakdown with percentages and metadata colors.
 */
function getCategoryAnalytics(options, preloadedTxns, preloadedCategories) {
  const allTxns = preloadedTxns || getTransactions();
  const categories = preloadedCategories || getCategories(true);
  const bounds = resolvePeriodBounds(options);

  const colorMap = {};
  const iconMap = {};
  categories.forEach(function (c) {
    colorMap[c.Category_Name] = c.Color || '#8b5cf6';
    iconMap[c.Category_Name] = c.Icon || 'tag';
  });

  const totals = {};
  const counts = {};
  let grandExpense = 0;

  allTxns.forEach(function (t) {
    if (t.Type === 'Expense' && t.Date >= bounds.startDate && t.Date <= bounds.endDate) {
      totals[t.Category] = (totals[t.Category] || 0) + t.Amount;
      counts[t.Category] = (counts[t.Category] || 0) + 1;
      grandExpense += t.Amount;
    }
  });

  const breakdown = Object.keys(totals)
    .map(function (cat) {
      const amount = Math.round(totals[cat] * 100) / 100;
      return {
        category: cat,
        amount: amount,
        count: counts[cat],
        percentage: grandExpense > 0 ? Math.round((amount / grandExpense) * 10000) / 100 : 0,
        color: colorMap[cat] || '#8b5cf6',
        icon: iconMap[cat] || 'tag'
      };
    })
    .sort(function (a, b) { return b.amount - a.amount; });

  return {
    bounds: bounds,
    totalExpense: Math.round(grandExpense * 100) / 100,
    categories: breakdown
  };
}

/**
 * Daily income and expense series between startDate and endDate.
 */
function getDailySpending(startDateInput, endDateInput, preloadedTxns) {
  const allTxns = preloadedTxns || getTransactions();
  const bounds = (startDateInput && endDateInput)
    ? { startDate: normalizeDateString(startDateInput), endDate: normalizeDateString(endDateInput) }
    : resolvePeriodBounds({ period: 'current_month' });

  const dailyMap = {};
  allTxns.forEach(function (t) {
    if (t.Date >= bounds.startDate && t.Date <= bounds.endDate) {
      if (!dailyMap[t.Date]) {
        dailyMap[t.Date] = { date: t.Date, income: 0, expense: 0 };
      }
      if (t.Type === 'Income') dailyMap[t.Date].income += t.Amount;
      else if (t.Type === 'Expense') dailyMap[t.Date].expense += t.Amount;
    }
  });

  return Object.keys(dailyMap)
    .sort()
    .map(function (d) {
      return {
        date: d,
        income: Math.round(dailyMap[d].income * 100) / 100,
        expense: Math.round(dailyMap[d].expense * 100) / 100
      };
    });
}

/**
 * 12-month Income vs Expense comparison for a specified year.
 */
function getIncomeExpenseComparison(yearInput, preloadedTxns) {
  const year = parseInt(yearInput, 10) || parseInt(Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyy'), 10);
  const allTxns = preloadedTxns || getTransactions();
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const series = monthNames.map(function (label, idx) {
    return {
      month: idx + 1,
      monthLabel: label,
      year: year,
      income: 0,
      expense: 0,
      savings: 0
    };
  });

  allTxns.forEach(function (t) {
    if (!t.Date || t.Date.substring(0, 4) !== String(year)) return;
    const mIdx = parseInt(t.Date.substring(5, 7), 10) - 1;
    if (mIdx >= 0 && mIdx < 12) {
      if (t.Type === 'Income') series[mIdx].income += t.Amount;
      else if (t.Type === 'Expense') series[mIdx].expense += t.Amount;
    }
  });

  series.forEach(function (m) {
    m.income = Math.round(m.income * 100) / 100;
    m.expense = Math.round(m.expense * 100) / 100;
    m.savings = Math.round((m.income - m.expense) * 100) / 100;
  });

  return series;
}

/**
 * Multi-year financial summary across all years present in Transactions.
 */
function getYearlyAnalytics() {
  const allTxns = getTransactions();
  const byYear = {};

  allTxns.forEach(function (t) {
    if (!t.Date) return;
    const yr = t.Date.substring(0, 4);
    if (!byYear[yr]) {
      byYear[yr] = { year: parseInt(yr, 10), income: 0, expense: 0, savings: 0, savingsRate: 0 };
    }
    if (t.Type === 'Income') byYear[yr].income += t.Amount;
    else if (t.Type === 'Expense') byYear[yr].expense += t.Amount;
  });

  return Object.keys(byYear)
    .sort()
    .map(function (yr) {
      const item = byYear[yr];
      item.income = Math.round(item.income * 100) / 100;
      item.expense = Math.round(item.expense * 100) / 100;
      item.savings = Math.round((item.income - item.expense) * 100) / 100;
      item.savingsRate = item.income > 0
        ? Math.round((item.savings / item.income) * 10000) / 100
        : 0;
      return item;
    });
}