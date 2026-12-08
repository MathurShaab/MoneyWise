/**
 * MoneyWise 3D — Dashboard Module
 * Renders KPI summary cards, period filters, MoM comparison badge,
 * Chart.js monthly trend & category charts, and recent transactions table.
 */
(function (window) {
  'use strict';

  let monthlyTrendChart = null;
  let categoryDistChart = null;

  function setSkeletonState(isLoading) {
    const ids = [
      'kpiTotalBalance', 'kpiTotalIncome', 'kpiTotalExpenses',
      'kpiTotalSavings', 'kpiSavingsPct', 'kpiAvgDaily',
      'kpiIncomeDelta', 'kpiExpenseDelta', 'kpiTopCategory',
      'momComparisonBadge'
    ];
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.toggle('yt-skeleton', isLoading);
      el.classList.toggle('skeleton', isLoading);
      if (isLoading && (!el.textContent.trim() || el.textContent === '₹0.00' || el.textContent === '0.00%' || el.textContent === '—')) {
        el.textContent = '₹88,888.00';
      }
    });

    const recentContainer = document.getElementById('recentTransactionsContainer');
    if (recentContainer && isLoading && !window.MoneyWiseDB?.state?.dashboard?.recentTransactions?.length) {
      recentContainer.innerHTML = `
        <div class="stack-form" style="padding: 8px 0;">
          <div class="yt-skeleton" style="height: 36px; width: 100%;"></div>
          <div class="yt-skeleton" style="height: 36px; width: 100%;"></div>
          <div class="yt-skeleton" style="height: 36px; width: 92%;"></div>
        </div>
      `;
    }
  }

  function renderKpis(data) {
    if (!data) return;

    const currency = window.MoneyWiseDB?.state?.settings?.currency_code || 'INR';
    const kpis = data.kpis || {};
    const mom = data.previousMonthComparison || {};

    const balanceEl = document.getElementById('kpiTotalBalance');
    const incomeEl = document.getElementById('kpiTotalIncome');
    const expenseEl = document.getElementById('kpiTotalExpenses');
    const savingsEl = document.getElementById('kpiTotalSavings');
    const pctEl = document.getElementById('kpiSavingsPct');

    if (balanceEl) balanceEl.textContent = window.MoneyWiseApp.formatCurrency(kpis.totalBalance || 0, currency);
    if (incomeEl) incomeEl.textContent = window.MoneyWiseApp.formatCurrency(kpis.totalIncome || 0, currency);
    if (expenseEl) expenseEl.textContent = window.MoneyWiseApp.formatCurrency(kpis.totalExpenses || 0, currency);
    if (savingsEl) savingsEl.textContent = window.MoneyWiseApp.formatCurrency(kpis.netSavings || 0, currency);
    if (pctEl) pctEl.textContent = `${Number(kpis.savingsPercentage || 0).toFixed(2)}%`;

    const incDelta = document.getElementById('kpiIncomeDelta');
    const expDelta = document.getElementById('kpiExpenseDelta');
    const avgDaily = document.getElementById('kpiAvgDaily');
    const topCat = document.getElementById('kpiTopCategory');
    const momBadge = document.getElementById('momComparisonBadge');

    if (incDelta) {
      const sign = (mom.incomeChangePct || 0) >= 0 ? '+' : '';
      incDelta.textContent = `${sign}${Number(mom.incomeChangePct || 0).toFixed(1)}% vs previous month`;
    }
    if (expDelta) {
      const sign = (mom.expenseChangePct || 0) >= 0 ? '+' : '';
      expDelta.textContent = `${sign}${Number(mom.expenseChangePct || 0).toFixed(1)}% vs previous month`;
    }
    if (avgDaily) {
      avgDaily.textContent = `Avg daily expense: ${window.MoneyWiseApp.formatCurrency(kpis.avgDailyExpense || 0, currency)}`;
    }
    if (topCat) {
      const hc = kpis.highestSpendingCategory || { category: 'None', percentage: 0 };
      topCat.textContent = hc.category !== 'None'
        ? `Top category: ${hc.category} (${hc.percentage}%)`
        : 'Top category: None';
    }
    if (momBadge) {
      const expSign = (mom.expenseChangePct || 0) >= 0 ? '+' : '';
      momBadge.innerHTML = `<i data-lucide="activity"></i><span>Expense Δ vs Last Month: ${expSign}${Number(mom.expenseChangePct || 0).toFixed(1)}%</span>`;
      if (window.lucide) lucide.createIcons();
    }
  }

  function renderCharts(data) {
    const trendCanvas = document.getElementById('dashMonthlyTrendChart');
    const catCanvas = document.getElementById('dashCategoryDistChart');
    if (!trendCanvas || !catCanvas || typeof Chart === 'undefined' || !data) return;

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const textColor = isDark ? '#cbd5e1' : '#334155';
    const gridColor = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.08)';

    const trends = data.monthlyTrends || [];
    const trendYearEl = document.getElementById('trendYearLabel');
    if (trendYearEl && trends.length > 0) {
      trendYearEl.textContent = `Year ${trends[0].year}`;
    }

    const trendLabels = trends.map((m) => m.monthLabel);
    const incomeData = trends.map((m) => m.income);
    const expenseData = trends.map((m) => m.expense);

    if (monthlyTrendChart) {
      monthlyTrendChart.data.labels = trendLabels;
      monthlyTrendChart.data.datasets[0].data = incomeData;
      monthlyTrendChart.data.datasets[1].data = expenseData;
      monthlyTrendChart.options.plugins.legend.labels.color = textColor;
      monthlyTrendChart.options.scales.x.ticks.color = textColor;
      monthlyTrendChart.options.scales.y.ticks.color = textColor;
      monthlyTrendChart.options.scales.y.grid.color = gridColor;
      monthlyTrendChart.update();
    } else {
      monthlyTrendChart = new Chart(trendCanvas.getContext('2d'), {
        type: 'bar',
        data: {
          labels: trendLabels,
          datasets: [
            {
              label: 'Income',
              data: incomeData,
              backgroundColor: 'rgba(16, 185, 129, 0.75)',
              borderRadius: 6
            },
            {
              label: 'Expenses',
              data: expenseData,
              backgroundColor: 'rgba(139, 92, 246, 0.78)',
              borderRadius: 6
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { labels: { color: textColor } }
          },
          scales: {
            x: { ticks: { color: textColor }, grid: { display: false } },
            y: { ticks: { color: textColor }, grid: { color: gridColor } }
          }
        }
      });
    }

    const cats = (data.categoryAnalytics && data.categoryAnalytics.categories) || [];
    const palette = ['#8b5cf6', '#06b6d4', '#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#6366f1', '#14b8a6'];
    const catLabels = cats.length ? cats.map((c) => c.category) : ['No Expenses'];
    const catValues = cats.length ? cats.map((c) => c.amount) : [1];
    const catColors = cats.length
      ? cats.map((c, idx) => c.color || palette[idx % palette.length])
      : [isDark ? 'rgba(148,163,184,0.18)' : 'rgba(15,23,42,0.1)'];

    if (categoryDistChart) {
      categoryDistChart.data.labels = catLabels;
      categoryDistChart.data.datasets[0].data = catValues;
      categoryDistChart.data.datasets[0].backgroundColor = catColors;
      categoryDistChart.options.plugins.legend.labels.color = textColor;
      categoryDistChart.update();
    } else {
      categoryDistChart = new Chart(catCanvas.getContext('2d'), {
        type: 'doughnut',
        data: {
          labels: catLabels,
          datasets: [
            {
              data: catValues,
              backgroundColor: catColors,
              borderWidth: 0
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '64%',
          plugins: {
            legend: { position: 'right', labels: { color: textColor, boxWidth: 12 } }
          }
        }
      });
    }
  }

  function renderRecentTransactions(data) {
    const container = document.getElementById('recentTransactionsContainer');
    if (!container || !data) return;

    const txns = data.recentTransactions || [];
    if (txns.length === 0) {
      container.innerHTML = '<div class="empty-state">No transactions recorded for this period yet. Click <strong>Quick Add</strong> to create one.</div>';
      return;
    }

    const currency = window.MoneyWiseDB?.state?.settings?.currency_code || 'INR';
    const dateFmt = window.MoneyWiseDB?.state?.settings?.date_format || 'DD-MM-YYYY';

    const rowsHtml = txns.map((t) => {
      const isIncome = t.Type === 'Income';
      const badgeClass = isIncome ? 'badge-income' : 'badge-expense';
      const amtClass = isIncome ? 'amt-income' : 'amt-expense';
      const sign = isIncome ? '+' : '-';

      return `
        <tr>
          <td>${window.MoneyWiseApp.escapeHtml(window.MoneyWiseApp.formatDateDisplay(t.Date, dateFmt))}</td>
          <td><strong>${window.MoneyWiseApp.escapeHtml(t.Title)}</strong></td>
          <td>${window.MoneyWiseApp.escapeHtml(t.Category)}</td>
          <td><span class="badge-type ${badgeClass}">${window.MoneyWiseApp.escapeHtml(t.Type)}</span></td>
          <td>${window.MoneyWiseApp.escapeHtml(t.Payment_Method)}</td>
          <td class="${amtClass}">${sign}${window.MoneyWiseApp.formatCurrency(t.Amount, currency)}</td>
        </tr>
      `;
    }).join('');

    container.innerHTML = `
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
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
  }

  async function renderFromState() {
    const dashData = window.MoneyWiseDB?.state?.dashboard;
    if (!dashData) {
      setSkeletonState(true);
      return;
    }
    renderKpis(dashData);
    renderCharts(dashData);
    renderRecentTransactions(dashData);
    setSkeletonState(false);
  }

  async function loadAndRender(forceRefresh = false) {
    const hasExistingData = Boolean(window.MoneyWiseDB?.state?.dashboard);
    if (!hasExistingData || forceRefresh) {
      setSkeletonState(!hasExistingData);
    }

    try {
      await window.MoneyWiseDB.refreshDashboard(forceRefresh);
      await renderFromState();
    } catch (err) {
      setSkeletonState(false);
      if (window.MoneyWiseDB?.state?.dashboard) {
        await renderFromState();
        window.MoneyWiseApp?.showToast('Showing saved dashboard snapshot.', 'info');
      } else {
        window.MoneyWiseApp?.showToast(err.message || 'Failed to update dashboard.', 'error');
      }
    }
  }

  function bindPeriodControls() {
    document.querySelectorAll('#section-dashboard .chip-btn[data-period]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const period = btn.dataset.period;
        document.querySelectorAll('#section-dashboard .chip-btn[data-period]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });

        const customBox = document.getElementById('customDateRangeBox');
        if (period === 'custom') {
          customBox?.classList.remove('hidden');
          return;
        }
        customBox?.classList.add('hidden');

        const now = new Date();
        // Clear current dashboard reference before setPeriod so uncached periods show shimmer instead of stale numbers
        window.MoneyWiseDB.state.dashboard = null;
        window.MoneyWiseDB.setPeriod({
          period,
          year: now.getFullYear(),
          month: now.getMonth() + 1,
          startDate: '',
          endDate: ''
        });

        if (window.MoneyWiseDB.state.dashboard) {
          await renderFromState();
        } else {
          setSkeletonState(true);
          await loadAndRender(false);
        }
      });
    });

    document.getElementById('applyCustomPeriodBtn')?.addEventListener('click', async () => {
      const startDate = document.getElementById('dashStartDate')?.value;
      const endDate = document.getElementById('dashEndDate')?.value;
      if (!startDate || !endDate || endDate < startDate) {
        window.MoneyWiseApp?.showToast('Select a valid Start Date and End Date.', 'error');
        return;
      }

      window.MoneyWiseDB.state.dashboard = null;
      window.MoneyWiseDB.setPeriod({
        period: 'custom',
        startDate,
        endDate
      });

      if (window.MoneyWiseDB.state.dashboard) {
        await renderFromState();
      } else {
        setSkeletonState(true);
        await loadAndRender(false);
      }
    });

    document.addEventListener('mw3d:themechange', () => {
      if (window.MoneyWiseDB?.state?.dashboard) {
        renderCharts(window.MoneyWiseDB.state.dashboard);
      }
    });
  }

  // Hydrate immediately if snapshot already loaded in MoneyWiseDB
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      bindPeriodControls();
      renderFromState();
    });
  } else {
    bindPeriodControls();
    renderFromState();
  }

  window.MoneyWiseApp?.onSectionActivate('dashboard', () => renderFromState());

  window.MoneyWiseDashboard = {
    loadAndRender,
    renderFromState,
    setSkeletonState
  };
})(window);