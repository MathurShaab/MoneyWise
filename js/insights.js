/**
 * MoneyWise 3D — Smart Financial Insights & Rule-Based Intelligence Engine
 * File: js/insights.js
 * Generates strictly data-grounded diagnostics, personalized saving recommendations,
 * recurring expense detection, and daily saving quotes from real Google Sheets records.
 */
(function (window) {
  'use strict';

  const SAVING_QUOTES = [
    {
      quote: 'Do not save what is left after spending, but spend what is left after saving.',
      author: 'Warren Buffett'
    },
    {
      quote: 'A small leak will sink a great ship.',
      author: 'Benjamin Franklin'
    },
    {
      quote: 'Beware of little expenses; a small leak will sink a great ship—and consistent trim builds freedom.',
      author: 'MoneyWise Principle'
    },
    {
      quote: 'Financial clarity turns daily choices into long-term compounding.',
      author: 'MoneyWise Principle'
    },
    {
      quote: 'Every rupee given a clear purpose today protects your peace of mind tomorrow.',
      author: 'MoneyWise Principle'
    },
    {
      quote: 'Tracking your outflows is the fastest way to reclaim control over your cashflow.',
      author: 'MoneyWise Principle'
    }
  ];

  let isInitialized = false;
  let quoteIndex = null;

  function getDayOfYearIndex() {
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 0);
    const diff = now - start;
    const dayOfYear = Math.floor(diff / 86400000);
    return dayOfYear % SAVING_QUOTES.length;
  }

  function ensureInsightsStyles() {
    if (document.getElementById('mw3dInsightsInlineStyles')) return;
    const style = document.createElement('style');
    style.id = 'mw3dInsightsInlineStyles';
    style.textContent = `
      .insights-header-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 14px;
        padding: 18px 20px;
      }
      .insights-header-bar h2 {
        font-size: 1.15rem;
        font-weight: 700;
      }
      .insights-header-bar p {
        font-size: 0.82rem;
        color: var(--text-secondary);
      }
      .quote-banner-card {
        padding: 20px 22px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        border-left: 4px solid var(--accent-violet);
      }
      .quote-text {
        font-size: 0.98rem;
        font-weight: 600;
        color: var(--text-primary);
        margin-bottom: 4px;
      }
      .quote-author {
        font-size: 0.78rem;
        color: var(--accent-cyan);
        font-weight: 600;
      }
      .insights-metrics-strip {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 14px;
      }
      .insight-kpi-box {
        padding: 16px 18px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .insight-kpi-box span {
        font-size: 0.76rem;
        color: var(--text-secondary);
        font-weight: 600;
      }
      .insight-kpi-box strong {
        font-size: 1.2rem;
        font-weight: 800;
      }
      .insights-grid-2 {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 18px;
      }
      .insight-panel {
        padding: 20px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .insight-panel h3 {
        font-size: 1rem;
        font-weight: 700;
        margin-bottom: 4px;
      }
      .insight-card-item {
        padding: 12px 14px;
        border-radius: 12px;
        background: var(--bg-input);
        border: 1px solid var(--border-subtle);
        font-size: 0.84rem;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .insight-card-item.alert {
        border-color: rgba(244, 63, 94, 0.38);
      }
      .insight-card-item.opportunity {
        border-color: rgba(6, 182, 212, 0.38);
      }
      .insight-card-item.positive {
        border-color: rgba(16, 185, 129, 0.38);
      }
      .insight-badge {
        align-self: flex-start;
        padding: 2px 8px;
        border-radius: 999px;
        font-size: 0.7rem;
        font-weight: 700;
      }
      .insight-badge.alert { background: rgba(244, 63, 94, 0.16); color: #fb7185; }
      .insight-badge.opportunity { background: rgba(6, 182, 212, 0.16); color: #22d3ee; }
      .insight-badge.positive { background: rgba(16, 185, 129, 0.16); color: #34d399; }
      .insight-badge.neutral { background: rgba(139, 92, 246, 0.16); color: #a78bfa; }
      @media (max-width: 1024px) {
        .insights-metrics-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .insights-grid-2 { grid-template-columns: 1fr; }
      }
      @media (max-width: 560px) {
        .insights-metrics-strip { grid-template-columns: 1fr; }
      }
    `;
    document.head.appendChild(style);
  }

  function renderSectionMarkup() {
    ensureInsightsStyles();
    const section = document.getElementById('section-insights');
    if (!section) return;

    if (quoteIndex === null) {
      quoteIndex = getDayOfYearIndex();
    }

    section.innerHTML = `
      <div class="glass-card insights-header-bar">
        <div>
          <h2>Smart Financial Insights</h2>
          <p>Rule-based spending diagnostics, category spikes, budget alerts &amp; saving opportunities</p>
        </div>
        <button type="button" id="refreshInsightsBtn" class="btn btn-secondary btn-sm">
          <i data-lucide="refresh-cw"></i>
          <span>Re-Analyze</span>
        </button>
      </div>

      <div class="glass-card quote-banner-card">
        <div>
          <div id="dailySavingQuoteText" class="quote-text"></div>
          <div id="dailySavingQuoteAuthor" class="quote-author"></div>
        </div>
        <button type="button" id="nextSavingQuoteBtn" class="btn btn-secondary btn-sm" title="Next Saving Quote">
          <i data-lucide="sparkles"></i>
          <span>Next Quote</span>
        </button>
      </div>

      <div class="insights-metrics-strip">
        <div class="glass-card insight-kpi-box">
          <span>Income-to-Expense Ratio</span>
          <strong id="insightRatioVal">--</strong>
        </div>
        <div class="glass-card insight-kpi-box">
          <span>Current Month Savings Rate</span>
          <strong id="insightSavingsRateVal">--</strong>
        </div>
        <div class="glass-card insight-kpi-box">
          <span>Avg Daily Spend (Current Month)</span>
          <strong id="insightAvgDailyVal">--</strong>
        </div>
        <div class="glass-card insight-kpi-box">
          <span>Highest Spending Category</span>
          <strong id="insightTopCatVal">--</strong>
        </div>
      </div>

      <div class="insights-grid-2">
        <div class="glass-card insight-panel">
          <h3>Spending Habits &amp; Anomalies</h3>
          <div id="insightsHabitsList"></div>
        </div>

        <div class="glass-card insight-panel">
          <h3>Personalized Saving Recommendations</h3>
          <div id="insightsRecommendationsList"></div>
        </div>

        <div class="glass-card insight-panel">
          <h3>Budget Status &amp; Overrun Watch</h3>
          <div id="insightsBudgetsList"></div>
        </div>

        <div class="glass-card insight-panel">
          <h3>Detected Recurring Expenses</h3>
          <div id="insightsRecurringList"></div>
        </div>
      </div>
    `;

    if (window.lucide) lucide.createIcons();
    renderQuote();

    document.getElementById('nextSavingQuoteBtn')?.addEventListener('click', () => {
      quoteIndex = (quoteIndex + 1) % SAVING_QUOTES.length;
      renderQuote();
    });

    document.getElementById('refreshInsightsBtn')?.addEventListener('click', () => {
      analyzeAndRender(true);
    });
  }

  function renderQuote() {
    const q = SAVING_QUOTES[quoteIndex % SAVING_QUOTES.length];
    const textEl = document.getElementById('dailySavingQuoteText');
    const authEl = document.getElementById('dailySavingQuoteAuthor');
    if (textEl) textEl.textContent = `“${q.quote}”`;
    if (authEl) authEl.textContent = `— ${q.author}`;
  }

  function detectRecurringExpenses(expenses) {
    const groups = new Map();
    expenses.forEach((t) => {
      const normTitle = String(t.Title || '').trim().toLowerCase().replace(/\s+/g, ' ');
      if (!normTitle) return;
      const key = `${normTitle}::${t.Category}`;
      if (!groups.has(key)) {
        groups.set(key, {
          title: t.Title,
          category: t.Category,
          count: 0,
          totalAmount: 0,
          months: new Set(),
          dates: []
        });
      }
      const g = groups.get(key);
      g.count += 1;
      g.totalAmount += Number(t.Amount) || 0;
      if (t.Date) {
        g.months.add(String(t.Date).slice(0, 7));
        g.dates.push(String(t.Date).slice(0, 10));
      }
    });

    const recurring = [];
    groups.forEach((g) => {
      const sortedDates = g.dates.sort();
      let repeatedAcrossDays = false;
      if (sortedDates.length >= 2) {
        const first = new Date(sortedDates[0] + 'T00:00:00');
        const last = new Date(sortedDates[sortedDates.length - 1] + 'T00:00:00');
        const spanDays = (last - first) / 86400000;
        repeatedAcrossDays = g.months.size >= 2 || spanDays >= 20;
      }
      if (g.count >= 2 && repeatedAcrossDays) {
        recurring.push({
          title: g.title,
          category: g.category,
          count: g.count,
          avgAmount: g.totalAmount / g.count,
          totalAmount: g.totalAmount
        });
      }
    });

    return recurring.sort((a, b) => b.avgAmount - a.avgAmount).slice(0, 6);
  }

  function runRuleEngine(transactions, budgetProgress) {
    const currency = window.MoneyWiseDB.state.settings.currency_code || 'INR';
    const fmt = (val) => window.MoneyWiseApp.formatCurrency(val, currency);

    if (!Array.isArray(transactions) || transactions.length === 0) {
      return {
        hasData: false,
        ratioText: 'N/A',
        savingsRateText: '0.00%',
        avgDailyText: fmt(0),
        topCatText: 'None',
        habits: [{
          tone: 'neutral',
          badge: 'No Records',
          text: 'No transactions found in Google Sheets yet. Add income and expense entries to unlock spending diagnostics.'
        }],
        recommendations: [{
          tone: 'opportunity',
          badge: 'Get Started',
          text: 'Record your first week of expenses and monthly income so MoneyWise 3D can compute exact category shares and saving targets.'
        }],
        budgetNotes: [{
          tone: 'neutral',
          badge: 'Budgets',
          text: 'Set monthly or category budgets in the Budgets tab to track limit utilization automatically.'
        }],
        recurring: []
      };
    }

    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth() + 1;
    const curYM = `${curYear}-${String(curMonth).padStart(2, '0')}`;

    const prevMonthDate = new Date(curYear, curMonth - 2, 1);
    const prevYM = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;

    const curTxns = transactions.filter((t) => String(t.Date).startsWith(curYM));
    const prevTxns = transactions.filter((t) => String(t.Date).startsWith(prevYM));

    const curIncome = curTxns.filter((t) => t.Type === 'Income').reduce((s, t) => s + (Number(t.Amount) || 0), 0);
    const curExpense = curTxns.filter((t) => t.Type === 'Expense').reduce((s, t) => s + (Number(t.Amount) || 0), 0);
    const prevExpense = prevTxns.filter((t) => t.Type === 'Expense').reduce((s, t) => s + (Number(t.Amount) || 0), 0);

    const curSavings = curIncome - curExpense;
    const savingsPct = curIncome > 0 ? (curSavings / curIncome) * 100 : 0;
    const ratioStr = curExpense > 0
      ? `${(curIncome / Math.max(curExpense, 0.01)).toFixed(2)}x`
      : (curIncome > 0 ? '∞' : '0.00x');

    const elapsedDays = Math.max(1, now.getDate());
    const avgDaily = curExpense / elapsedDays;

    // Category breakdown for current month (fallback to all expenses if current month has none)
    const activeExpSource = curTxns.some((t) => t.Type === 'Expense')
      ? curTxns.filter((t) => t.Type === 'Expense')
      : transactions.filter((t) => t.Type === 'Expense');

    const activeExpTotal = activeExpSource.reduce((s, t) => s + (Number(t.Amount) || 0), 0);
    const catTotals = {};
    activeExpSource.forEach((t) => {
      catTotals[t.Category] = (catTotals[t.Category] || 0) + (Number(t.Amount) || 0);
    });

    const sortedCats = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
    const topCatEntry = sortedCats[0] || ['None', 0];
    const topCatPct = activeExpTotal > 0 ? (topCatEntry[1] / activeExpTotal) * 100 : 0;

    const habits = [];
    const recommendations = [];

    // 1. Month-over-Month spending comparison
    if (prevExpense > 0 && curExpense > 0) {
      const diffPct = ((curExpense - prevExpense) / prevExpense) * 100;
      if (diffPct > 10) {
        habits.push({
          tone: 'alert',
          badge: 'Spending Spike',
          text: `Your expenses are ${diffPct.toFixed(1)}% higher than last month (${fmt(curExpense)} vs ${fmt(prevExpense)}).`
        });
      } else if (diffPct < -5) {
        habits.push({
          tone: 'positive',
          badge: 'Improved Pace',
          text: `Your expenses are ${Math.abs(diffPct).toFixed(1)}% lower than last month (${fmt(curExpense)} vs ${fmt(prevExpense)}).`
        });
      } else {
        habits.push({
          tone: 'neutral',
          badge: 'Steady Pace',
          text: `Current month spending (${fmt(curExpense)}) is within ±5% of last month (${fmt(prevExpense)}).`
        });
      }
    }

    // 2. Category-specific MoM jump (e.g. Shopping or any category)
    const prevCatTotals = {};
    prevTxns.filter((t) => t.Type === 'Expense').forEach((t) => {
      prevCatTotals[t.Category] = (prevCatTotals[t.Category] || 0) + (Number(t.Amount) || 0);
    });

    Object.keys(catTotals).forEach((catName) => {
      const curAmt = catTotals[catName];
      const prevAmt = prevCatTotals[catName] || 0;
      if (prevAmt > 0 && curAmt > prevAmt) {
        const jumpPct = ((curAmt - prevAmt) / prevAmt) * 100;
        if (jumpPct >= 20) {
          habits.push({
            tone: 'alert',
            badge: `${catName} Surge`,
            text: `You spent ${jumpPct.toFixed(1)}% more on ${catName.toLowerCase()} compared to last month (${fmt(curAmt)} vs ${fmt(prevAmt)}).`
          });
        }
      }
    });

    // 3. Top category share insight (e.g. Food or highest category)
    if (topCatEntry[0] !== 'None' && activeExpTotal > 0) {
      habits.push({
        tone: 'neutral',
        badge: 'Top Category',
        text: `Your ${topCatEntry[0].toLowerCase()} expenses account for ${topCatPct.toFixed(1)}% of total spending (${fmt(topCatEntry[1])}).`
      });
    }

    // 4. Savings rate & income-to-expense ratio
    if (curIncome > 0) {
      if (savingsPct < 20) {
        recommendations.push({
          tone: 'opportunity',
          badge: 'Boost Savings Rate',
          text: `Your current savings rate is ${savingsPct.toFixed(1)}%. Aiming for at least 20% would add ${fmt(Math.max(0, curIncome * 0.2 - curSavings))} in monthly savings.`
        });
      } else {
        recommendations.push({
          tone: 'positive',
          badge: 'Healthy Savings',
          text: `Strong savings discipline: you are saving ${savingsPct.toFixed(1)}% of income (${fmt(curSavings)}) this month.`
        });
      }
    }

    // 5. Actionable discretionary reduction calculation (including ₹2,000/mo -> ₹24,000/yr benchmark)
    if (curExpense >= 2000) {
      const monthlyTrim = Math.min(2000, Math.round(curExpense * 0.1));
      const annualGain = monthlyTrim * 12;
      recommendations.push({
        tone: 'opportunity',
        badge: 'Annual Impact',
        text: `If you reduce unnecessary expenses by ${fmt(monthlyTrim)} per month, you could save ${fmt(annualGain)} in one year.`
      });
    }

    if (sortedCats.length > 0 && sortedCats[0][1] > 0) {
      const topName = sortedCats[0][0];
      const topAmt = sortedCats[0][1];
      const tenPctCut = topAmt * 0.1;
      recommendations.push({
        tone: 'opportunity',
        badge: `${topName} Optimization`,
        text: `Trimming ${topName} spending by 10% could free up ${fmt(tenPctCut)} this month (${fmt(tenPctCut * 12)} annualized).`
      });
    }

    // 6. Budget watch notes
    const budgetNotes = [];
    const budgetItems = (budgetProgress && budgetProgress.budgets) || [];
    if (budgetItems.length === 0) {
      budgetNotes.push({
        tone: 'neutral',
        badge: 'No Budgets Set',
        text: 'No budgets configured for the active month. Add category or TOTAL budgets to receive overrun warnings.'
      });
    } else {
      budgetItems.forEach((b) => {
        if (b.status === 'exceeded') {
          budgetNotes.push({
            tone: 'alert',
            badge: 'Exceeded',
            text: `${b.Category} exceeded budget by ${fmt(Math.abs(b.remainingAmount))} (${b.utilizationPct.toFixed(1)}% utilized).`
          });
        } else if (b.status === 'approaching_limit') {
          budgetNotes.push({
            tone: 'opportunity',
            badge: 'Approaching Limit',
            text: `${b.Category} is at ${b.utilizationPct.toFixed(1)}% of budget (${fmt(b.remainingAmount)} remaining).`
          });
        }
      });
      if (budgetNotes.length === 0) {
        budgetNotes.push({
          tone: 'positive',
          badge: 'On Track',
          text: `All ${budgetItems.length} configured budgets are within safe limits.`
        });
      }
    }

    const allExpenses = transactions.filter((t) => t.Type === 'Expense');
    const recurring = detectRecurringExpenses(allExpenses);

    return {
      hasData: true,
      ratioText: ratioStr,
      savingsRateText: `${savingsPct.toFixed(2)}%`,
      avgDailyText: fmt(avgDaily),
      topCatText: topCatEntry[0] !== 'None' ? `${topCatEntry[0]} (${topCatPct.toFixed(1)}%)` : 'None',
      habits,
      recommendations,
      budgetNotes,
      recurring
    };
  }

  function renderInsightCards(containerId, items, emptyMessage) {
    const el = document.getElementById(containerId);
    if (!el) return;
    if (!items || items.length === 0) {
      el.innerHTML = `<div class="empty-state" style="padding:18px;">${window.MoneyWiseApp.escapeHtml(emptyMessage)}</div>`;
      return;
    }
    const esc = window.MoneyWiseApp.escapeHtml;
    el.innerHTML = items.map((item) => `
      <div class="insight-card-item ${esc(item.tone || 'neutral')}">
        <span class="insight-badge ${esc(item.tone || 'neutral')}">${esc(item.badge)}</span>
        <span>${esc(item.text)}</span>
      </div>
    `).join('');
  }

  async function analyzeAndRender(forceFresh = false) {
    if (!isInitialized) renderSectionMarkup();

    try {
      const now = new Date();
      const [txnRes, budgetRes] = await Promise.all([
        window.MoneyWiseAPI.call('getTransactions', {}, { dedupe: !forceFresh }),
        window.MoneyWiseAPI.call('getBudgetProgress', {
          month: now.getMonth() + 1,
          year: now.getFullYear()
        }, { dedupe: !forceFresh })
      ]);

      const txns = Array.isArray(txnRes.data) ? txnRes.data : [];
      const budgets = budgetRes.data || null;
      const result = runRuleEngine(txns, budgets);

      document.getElementById('insightRatioVal').textContent = result.ratioText;
      document.getElementById('insightSavingsRateVal').textContent = result.savingsRateText;
      document.getElementById('insightAvgDailyVal').textContent = result.avgDailyText;
      document.getElementById('insightTopCatVal').textContent = result.topCatText;

      renderInsightCards('insightsHabitsList', result.habits, 'No spending habit patterns detected yet.');
      renderInsightCards('insightsRecommendationsList', result.recommendations, 'No recommendations available yet.');
      renderInsightCards('insightsBudgetsList', result.budgetNotes, 'No budget alerts.');

      const currency = window.MoneyWiseDB.state.settings.currency_code || 'INR';
      const recCards = result.recurring.map((r) => ({
        tone: 'neutral',
        badge: `${r.count}x Recorded`,
        text: `${r.title} (${r.category}) — Avg ${window.MoneyWiseApp.formatCurrency(r.avgAmount, currency)} per occurrence.`
      }));
      renderInsightCards('insightsRecurringList', recCards, 'No repeated multi-period expenses detected yet.');
    } catch (err) {
      window.MoneyWiseApp?.showToast(err.message || 'Failed to compute smart insights.', 'error');
    }
  }

  function activate() {
    if (!isInitialized) {
      renderSectionMarkup();
      isInitialized = true;
    }
    analyzeAndRender(false);
  }

  window.MoneyWiseApp?.onSectionActivate('insights', activate);
  document.addEventListener('mw3d:dataupdated', () => {
    if (document.getElementById('section-insights')?.classList.contains('active')) {
      analyzeAndRender(true);
    }
  });

  window.MoneyWiseInsights = {
    activate,
    refresh: () => analyzeAndRender(true)
  };
})(window);