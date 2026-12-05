/**
 * MoneyWise 3D — Monthly & Category Budgets Module
 * Handles budget creation, editing, deletion, live utilization progress, and threshold alerts.
 */
(function (window) {
  'use strict';

  const MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const budgetFilter = {
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear()
  };

  let currentProgressData = null;
  let pendingDeleteBudgetId = null;
  let isInitialized = false;

  function renderSectionMarkup() {
    const section = document.getElementById('section-budgets');
    if (!section) return;

    const nowYear = new Date().getFullYear();
    const yearOpts = [nowYear - 1, nowYear, nowYear + 1]
      .map((y) => `<option value="${y}" ${y === budgetFilter.year ? 'selected' : ''}>${y}</option>`)
      .join('');

    const monthOpts = MONTHS
      .map((m, idx) => `<option value="${idx + 1}" ${(idx + 1) === budgetFilter.month ? 'selected' : ''}>${m}</option>`)
      .join('');

    section.innerHTML = `
      <div class="glass-card budgets-header-bar">
        <div>
          <h2>Monthly &amp; Category Budgets</h2>
          <p>Set spending limits, monitor live utilization, and catch overruns early</p>
        </div>

        <div class="budgets-controls-right">
          <select id="budgetMonthSelect" class="form-select form-input-sm" aria-label="Budget Month">
            ${monthOpts}
          </select>
          <select id="budgetYearSelect" class="form-select form-input-sm" aria-label="Budget Year">
            ${yearOpts}
          </select>
          <button type="button" id="openAddBudgetBtn" class="btn btn-primary btn-sm">
            <i data-lucide="plus"></i>
            <span>Set Budget</span>
          </button>
        </div>
      </div>

      <div class="budgets-summary-grid">
        <div class="glass-card budget-stat-card">
          <span class="budget-stat-label">Category Budgets Allocated</span>
          <strong id="budgetTotalAllocated" class="budget-stat-value">₹0.00</strong>
        </div>
        <div class="glass-card budget-stat-card">
          <span class="budget-stat-label">Actual Spent (Budgeted Categories)</span>
          <strong id="budgetTotalSpent" class="budget-stat-value">₹0.00</strong>
        </div>
        <div class="glass-card budget-stat-card">
          <span class="budget-stat-label">Alerts (Warning / Exceeded)</span>
          <strong id="budgetAlertSummary" class="budget-stat-value">0 / 0</strong>
        </div>
      </div>

      <div id="budgetAlertsContainer" class="budget-alerts-stack"></div>

      <div id="budgetsCardsGrid" class="budgets-grid">
        <div class="empty-state">Loading budget utilization...</div>
      </div>

      <!-- Add / Edit Budget Modal -->
      <div id="budgetFormModal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="budgetModalTitle">
        <div class="glass-card modal-card">
          <div class="modal-header">
            <h3 id="budgetModalTitle">Set Budget</h3>
            <button type="button" id="closeBudgetModalBtn" class="icon-btn" aria-label="Close">
              <i data-lucide="x"></i>
            </button>
          </div>
          <form id="budgetCrudForm" class="stack-form" novalidate>
            <input type="hidden" id="budgetEditId" />

            <div class="form-grid-2">
              <div class="form-group">
                <label for="budgetFormMonth">Month *</label>
                <select id="budgetFormMonth" class="form-select" required>${monthOpts}</select>
              </div>
              <div class="form-group">
                <label for="budgetFormYear">Year *</label>
                <select id="budgetFormYear" class="form-select" required>${yearOpts}</select>
              </div>
            </div>

            <div class="form-grid-2">
              <div class="form-group">
                <label for="budgetFormCategory">Category *</label>
                <select id="budgetFormCategory" class="form-select" required></select>
              </div>
              <div class="form-group">
                <label for="budgetFormAmount">Budget Limit (₹) *</label>
                <input type="number" step="0.01" min="1" id="budgetFormAmount" class="form-input" placeholder="10000.00" required />
              </div>
            </div>

            <div class="modal-footer">
              <button type="button" id="cancelBudgetFormBtn" class="btn btn-secondary">Cancel</button>
              <button type="submit" id="submitBudgetFormBtn" class="btn btn-primary">
                <i data-lucide="check"></i>
                <span id="submitBudgetFormLabel">Save Budget</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- Delete Budget Modal -->
      <div id="budgetDeleteModal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="budgetDeleteTitle">
        <div class="glass-card modal-card confirm-modal-card">
          <div class="modal-header">
            <h3 id="budgetDeleteTitle">Delete Budget</h3>
            <button type="button" id="closeBudgetDeleteBtn" class="icon-btn" aria-label="Close">
              <i data-lucide="x"></i>
            </button>
          </div>
          <p class="confirm-warning-text">Remove this budget limit? Historical transactions are not affected.</p>
          <div id="budgetDeletePreview" class="confirm-highlight"></div>
          <div class="modal-footer">
            <button type="button" id="cancelBudgetDeleteBtn" class="btn btn-secondary">Cancel</button>
            <button type="button" id="confirmBudgetDeleteBtn" class="btn btn-danger">
              <i data-lucide="trash-2"></i>
              <span>Delete Budget</span>
            </button>
          </div>
        </div>
      </div>
    `;

    if (window.lucide) lucide.createIcons();
    populateBudgetCategories();
    bindBudgetEvents();
  }

  function populateBudgetCategories(selectedCat = '') {
    const selectEl = document.getElementById('budgetFormCategory');
    if (!selectEl) return;

    const expCats = (window.MoneyWiseDB.state.categories || [])
      .filter((c) => c.Status === 'Active' && c.Category_Type === 'Expense')
      .map((c) => c.Category_Name);

    const fallback = [
      'Food', 'Groceries', 'Travel', 'Fuel', 'Shopping', 'Rent',
      'Bills', 'Utilities', 'Health', 'Education', 'Entertainment',
      'Subscriptions', 'EMI', 'Personal Care', 'Gifts', 'Others'
    ];

    const list = ['TOTAL', ...(expCats.length > 0 ? expCats : fallback)];
    selectEl.innerHTML = list.map((name) => {
      const label = name === 'TOTAL' ? 'TOTAL (Overall Monthly Budget)' : name;
      return `<option value="${window.MoneyWiseApp.escapeHtml(name)}">${window.MoneyWiseApp.escapeHtml(label)}</option>`;
    }).join('');

    if (selectedCat && list.includes(selectedCat)) {
      selectEl.value = selectedCat;
    }
  }

  function getStatusLabel(status) {
    if (status === 'exceeded') return 'Budget Exceeded';
    if (status === 'approaching_limit') return 'Approaching Limit';
    return 'Within Budget';
  }

  function renderProgress() {
    const data = currentProgressData;
    const gridEl = document.getElementById('budgetsCardsGrid');
    const alertsEl = document.getElementById('budgetAlertsContainer');
    if (!gridEl || !alertsEl) return;

    const currency = window.MoneyWiseDB.state.settings.currency_code || 'INR';
    const summary = (data && data.summary) || {
      totalAllocated: 0,
      totalSpentInBudgetedCategories: 0,
      exceededCount: 0,
      warningCount: 0
    };

    document.getElementById('budgetTotalAllocated').textContent =
      window.MoneyWiseApp.formatCurrency(summary.totalAllocated, currency);
    document.getElementById('budgetTotalSpent').textContent =
      window.MoneyWiseApp.formatCurrency(summary.totalSpentInBudgetedCategories, currency);
    document.getElementById('budgetAlertSummary').textContent =
      `${summary.warningCount} Warn / ${summary.exceededCount} Over`;

    const items = (data && data.budgets) || [];
    const esc = window.MoneyWiseApp.escapeHtml;

    // Render warning & exceeded notifications
    const alertItems = items.filter((b) => b.status === 'exceeded' || b.status === 'approaching_limit');
    if (alertItems.length === 0) {
      alertsEl.innerHTML = '';
    } else {
      alertsEl.innerHTML = alertItems.map((b) => {
        const isOver = b.status === 'exceeded';
        const catLabel = b.isOverall ? 'Overall Monthly Budget' : b.Category;
        const msg = isOver
          ? `${catLabel} exceeded by ${window.MoneyWiseApp.formatCurrency(Math.abs(b.remainingAmount), currency)} (${b.utilizationPct.toFixed(1)}% used).`
          : `${catLabel} is at ${b.utilizationPct.toFixed(1)}% utilization (${window.MoneyWiseApp.formatCurrency(b.remainingAmount, currency)} remaining).`;

        return `
          <div class="budget-alert-banner ${isOver ? 'exceeded' : 'warning'}">
            <span><strong>${isOver ? 'Overrun Alert:' : 'Limit Warning:'}</strong> ${esc(msg)}</span>
          </div>
        `;
      }).join('');
    }

    if (items.length === 0) {
      gridEl.innerHTML = `
        <div class="glass-card empty-state" style="grid-column: 1 / -1;">
          No budgets set for ${MONTHS[budgetFilter.month - 1]} ${budgetFilter.year}. Click <strong>Set Budget</strong> to add one.
        </div>
      `;
      return;
    }

    gridEl.innerHTML = items.map((b) => {
      const clampedPct = Math.min(100, Math.max(0, Number(b.utilizationPct) || 0));
      const catTitle = b.isOverall ? 'Overall Monthly Budget (TOTAL)' : b.Category;
      const remText = b.remainingAmount >= 0
        ? `${window.MoneyWiseApp.formatCurrency(b.remainingAmount, currency)} left`
        : `${window.MoneyWiseApp.formatCurrency(Math.abs(b.remainingAmount), currency)} over`;

      return `
        <div class="glass-card budget-item-card">
          <div class="budget-item-top">
            <div>
              <div class="budget-category-title">${esc(catTitle)}</div>
              <div class="budget-period-sub">${MONTHS[b.Month - 1]} ${b.Year}</div>
            </div>
            <span class="status-pill ${esc(b.status)}">${getStatusLabel(b.status)}</span>
          </div>

          <div class="budget-progress-track">
            <div class="budget-progress-fill ${esc(b.status)}" style="width:${clampedPct}%;"></div>
          </div>

          <div class="budget-metrics-row">
            <span>Spent: <strong>${esc(window.MoneyWiseApp.formatCurrency(b.spentAmount, currency))}</strong> of ${esc(window.MoneyWiseApp.formatCurrency(b.budgetAmount, currency))}</span>
            <span><strong>${Number(b.utilizationPct).toFixed(1)}%</strong> • ${esc(remText)}</span>
          </div>

          <div class="budget-card-footer">
            <span style="color:var(--text-muted);">ID: ${esc(b.Budget_ID)}</span>
            <div class="action-btn-group">
              <button type="button" class="btn-action-icon" data-budget-action="edit" data-id="${esc(b.Budget_ID)}" title="Edit Budget">
                <i data-lucide="pencil"></i>
              </button>
              <button type="button" class="btn-action-icon danger" data-budget-action="delete" data-id="${esc(b.Budget_ID)}" title="Delete Budget">
                <i data-lucide="trash-2"></i>
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    if (window.lucide) lucide.createIcons();
  }

  async function loadBudgetProgress(forceFresh = false) {
    if (!isInitialized) renderSectionMarkup();
    try {
      const res = await window.MoneyWiseAPI.call(
        'getBudgetProgress',
        { month: budgetFilter.month, year: budgetFilter.year },
        { dedupe: !forceFresh }
      );
      currentProgressData = res.data;
      window.MoneyWiseDB.state.budgets = res.data;
      renderProgress();
    } catch (err) {
      window.MoneyWiseApp?.showToast(err.message || 'Failed to load budgets.', 'error');
    }
  }

  function openAddBudgetModal() {
    document.getElementById('budgetEditId').value = '';
    document.getElementById('budgetModalTitle').textContent = 'Set Budget';
    document.getElementById('submitBudgetFormLabel').textContent = 'Save Budget';
    document.getElementById('budgetCrudForm').reset();
    document.getElementById('budgetFormMonth').value = String(budgetFilter.month);
    document.getElementById('budgetFormYear').value = String(budgetFilter.year);
    populateBudgetCategories('TOTAL');
    document.getElementById('budgetFormModal')?.classList.remove('hidden');
  }

  function openEditBudgetModal(budgetId) {
    const item = (currentProgressData && currentProgressData.budgets || []).find((b) => b.Budget_ID === budgetId);
    if (!item) return;

    document.getElementById('budgetEditId').value = item.Budget_ID;
    document.getElementById('budgetModalTitle').textContent = 'Edit Budget';
    document.getElementById('submitBudgetFormLabel').textContent = 'Update Budget';
    document.getElementById('budgetFormMonth').value = String(item.Month);
    document.getElementById('budgetFormYear').value = String(item.Year);
    populateBudgetCategories(item.Category);
    document.getElementById('budgetFormAmount').value = item.budgetAmount;
    document.getElementById('budgetFormModal')?.classList.remove('hidden');
  }

  function openDeleteBudgetModal(budgetId) {
    const item = (currentProgressData && currentProgressData.budgets || []).find((b) => b.Budget_ID === budgetId);
    const currency = window.MoneyWiseDB.state.settings.currency_code || 'INR';
    pendingDeleteBudgetId = budgetId;

    const previewEl = document.getElementById('budgetDeletePreview');
    if (previewEl) {
      previewEl.innerHTML = item
        ? `<strong>${window.MoneyWiseApp.escapeHtml(item.Category)}</strong> (${MONTHS[item.Month - 1]} ${item.Year}) — <strong>${window.MoneyWiseApp.formatCurrency(item.budgetAmount, currency)}</strong>`
        : `Budget ID: ${window.MoneyWiseApp.escapeHtml(budgetId)}`;
    }
    document.getElementById('budgetDeleteModal')?.classList.remove('hidden');
  }

  function closeBudgetFormModal() {
    document.getElementById('budgetFormModal')?.classList.add('hidden');
    document.getElementById('budgetCrudForm')?.reset();
    document.getElementById('budgetEditId').value = '';
  }

  function closeBudgetDeleteModal() {
    pendingDeleteBudgetId = null;
    document.getElementById('budgetDeleteModal')?.classList.add('hidden');
  }

  function bindBudgetEvents() {
    document.getElementById('budgetMonthSelect')?.addEventListener('change', (e) => {
      budgetFilter.month = parseInt(e.target.value, 10);
      loadBudgetProgress(true);
    });

    document.getElementById('budgetYearSelect')?.addEventListener('change', (e) => {
      budgetFilter.year = parseInt(e.target.value, 10);
      loadBudgetProgress(true);
    });

    document.getElementById('openAddBudgetBtn')?.addEventListener('click', openAddBudgetModal);
    document.getElementById('closeBudgetModalBtn')?.addEventListener('click', closeBudgetFormModal);
    document.getElementById('cancelBudgetFormBtn')?.addEventListener('click', closeBudgetFormModal);

    document.getElementById('budgetCrudForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = document.getElementById('budgetEditId').value.trim();
      const payload = {
        Month: parseInt(document.getElementById('budgetFormMonth').value, 10),
        Year: parseInt(document.getElementById('budgetFormYear').value, 10),
        Category: document.getElementById('budgetFormCategory').value,
        Budget_Amount: parseFloat(document.getElementById('budgetFormAmount').value)
      };

      if (!payload.Budget_Amount || payload.Budget_Amount <= 0) {
        window.MoneyWiseApp?.showToast('Enter a budget limit greater than zero.', 'error');
        return;
      }

      const btn = document.getElementById('submitBudgetFormBtn');
      btn.disabled = true;
      try {
        if (editId) {
          payload.Budget_ID = editId;
          await window.MoneyWiseAPI.call('updateBudget', payload, { retries: 1, dedupe: false });
          window.MoneyWiseApp?.showToast('Budget updated.', 'success');
        } else {
          await window.MoneyWiseAPI.call('addBudget', payload, { retries: 1, dedupe: false });
          window.MoneyWiseApp?.showToast('Budget saved to Google Sheets.', 'success');
        }
        closeBudgetFormModal();
        window.MoneyWiseDB.invalidateCache('getBudgetProgress');
        await loadBudgetProgress(true);
      } catch (err) {
        window.MoneyWiseApp?.showToast(err.message || 'Unable to save budget.', 'error');
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('budgetsCardsGrid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-budget-action]');
      if (!btn) return;
      const action = btn.dataset.budgetAction;
      const id = btn.dataset.id;
      if (!id) return;
      if (action === 'edit') openEditBudgetModal(id);
      else if (action === 'delete') openDeleteBudgetModal(id);
    });

    document.getElementById('closeBudgetDeleteBtn')?.addEventListener('click', closeBudgetDeleteModal);
    document.getElementById('cancelBudgetDeleteBtn')?.addEventListener('click', closeBudgetDeleteModal);

    document.getElementById('confirmBudgetDeleteBtn')?.addEventListener('click', async () => {
      if (!pendingDeleteBudgetId) return;
      const btn = document.getElementById('confirmBudgetDeleteBtn');
      btn.disabled = true;
      try {
        await window.MoneyWiseAPI.call('deleteBudget', { Budget_ID: pendingDeleteBudgetId }, { retries: 1, dedupe: false });
        window.MoneyWiseApp?.showToast('Budget deleted.', 'success');
        closeBudgetDeleteModal();
        window.MoneyWiseDB.invalidateCache('getBudgetProgress');
        await loadBudgetProgress(true);
      } catch (err) {
        window.MoneyWiseApp?.showToast(err.message || 'Unable to delete budget.', 'error');
      } finally {
        btn.disabled = false;
      }
    });

    document.addEventListener('mw3d:dataupdated', () => {
      if (document.getElementById('section-budgets')?.classList.contains('active')) {
        loadBudgetProgress(true);
      }
    });
  }

  function activate() {
    if (!isInitialized) {
      renderSectionMarkup();
      isInitialized = true;
    } else {
      populateBudgetCategories();
    }
    loadBudgetProgress(false);
  }

  window.MoneyWiseApp?.onSectionActivate('budgets', activate);

  window.MoneyWiseBudgets = {
    activate,
    refresh: () => loadBudgetProgress(true)
  };
})(window);