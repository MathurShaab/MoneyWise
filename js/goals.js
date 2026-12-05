/**
 * MoneyWise 3D — Savings Goals & Contributions Module
 * Handles goal creation, editing, deletion, savings transfers, ETA forecasting,
 * monthly contribution recommendations, and goal completion notifications.
 */
(function (window) {
  'use strict';

  const GOAL_CATEGORIES = [
    'Emergency Fund',
    'New Car',
    'New Bike',
    'Vacation',
    'New Laptop',
    'House',
    'Education',
    'Custom Goal'
  ];

  let goalSummaryState = null;
  let pendingDeleteGoalId = null;
  let isInitialized = false;

  function renderSectionMarkup() {
    const section = document.getElementById('section-goals');
    if (!section) return;

    section.innerHTML = `
      <div class="glass-card goals-header-bar">
        <div>
          <h2>Savings Goals</h2>
          <p>Plan financial milestones, track transfers, and forecast completion timelines</p>
        </div>
        <button type="button" id="openAddGoalBtn" class="btn btn-primary btn-sm">
          <i data-lucide="plus"></i>
          <span>New Savings Goal</span>
        </button>
      </div>

      <div class="goals-summary-grid">
        <div class="glass-card goal-stat-card">
          <span class="goal-stat-label">Total Saved Across Goals</span>
          <strong id="goalsTotalSaved" class="goal-stat-value">₹0.00</strong>
        </div>
        <div class="glass-card goal-stat-card">
          <span class="goal-stat-label">Combined Goal Targets</span>
          <strong id="goalsTotalTarget" class="goal-stat-value">₹0.00</strong>
        </div>
        <div class="glass-card goal-stat-card">
          <span class="goal-stat-label">Overall Completion</span>
          <strong id="goalsOverallPct" class="goal-stat-value">0.00%</strong>
        </div>
        <div class="glass-card goal-stat-card">
          <span class="goal-stat-label">Active / Completed Goals</span>
          <strong id="goalsCountSummary" class="goal-stat-value">0 / 0</strong>
        </div>
      </div>

      <div id="goalsCardsGrid" class="goals-grid">
        <div class="empty-state">Loading savings goals...</div>
      </div>

      <!-- Add / Edit Goal Modal -->
      <div id="goalFormModal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="goalFormModalTitle">
        <div class="glass-card modal-card">
          <div class="modal-header">
            <h3 id="goalFormModalTitle">Create Savings Goal</h3>
            <button type="button" id="closeGoalFormModal" class="icon-btn" aria-label="Close">
              <i data-lucide="x"></i>
            </button>
          </div>
          <form id="goalCrudForm" class="stack-form" novalidate>
            <input type="hidden" id="goalEditId" />

            <div class="form-grid-2">
              <div class="form-group">
                <label for="goalFormName">Goal Name *</label>
                <input type="text" id="goalFormName" class="form-input" placeholder="e.g., 6-Month Emergency Fund" required />
              </div>
              <div class="form-group">
                <label for="goalFormCategory">Goal Category *</label>
                <select id="goalFormCategory" class="form-select" required>
                  ${GOAL_CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join('')}
                </select>
              </div>
            </div>

            <div class="form-grid-2">
              <div class="form-group">
                <label for="goalFormTarget">Target Amount (₹) *</label>
                <input type="number" step="0.01" min="1" id="goalFormTarget" class="form-input" placeholder="100000.00" required />
              </div>
              <div class="form-group">
                <label for="goalFormCurrent" id="goalFormCurrentLabel">Initial Saved Amount (₹)</label>
                <input type="number" step="0.01" min="0" id="goalFormCurrent" class="form-input" value="0" required />
              </div>
            </div>

            <div class="form-grid-2">
              <div class="form-group">
                <label for="goalFormStart">Start Date *</label>
                <input type="date" id="goalFormStart" class="form-input" required />
              </div>
              <div class="form-group">
                <label for="goalFormEnd">Target Date *</label>
                <input type="date" id="goalFormEnd" class="form-input" required />
              </div>
            </div>

            <div class="form-group">
              <label for="goalFormDesc">Description (Optional)</label>
              <input type="text" id="goalFormDesc" class="form-input" placeholder="Purpose, target specs, or milestone notes" />
            </div>

            <div class="modal-footer">
              <button type="button" id="cancelGoalFormBtn" class="btn btn-secondary">Cancel</button>
              <button type="submit" id="submitGoalFormBtn" class="btn btn-primary">
                <i data-lucide="check"></i>
                <span id="submitGoalFormLabel">Save Goal</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- Add Contribution Modal -->
      <div id="goalContribModal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="goalContribModalTitle">
        <div class="glass-card modal-card">
          <div class="modal-header">
            <h3 id="goalContribModalTitle">Add Savings Contribution</h3>
            <button type="button" id="closeGoalContribModal" class="icon-btn" aria-label="Close">
              <i data-lucide="x"></i>
            </button>
          </div>
          <p style="font-size:0.82rem;color:var(--text-secondary);margin-bottom:14px;">
            Recorded as an internal transfer to savings—will not double-count as an expense or income transaction.
          </p>
          <form id="goalContribForm" class="stack-form" novalidate>
            <input type="hidden" id="contribGoalId" />
            <div class="detail-item" style="margin-bottom:2px;">
              <div class="detail-label">Target Goal</div>
              <div id="contribGoalDisplay" class="detail-value">--</div>
            </div>

            <div class="form-grid-2">
              <div class="form-group">
                <label for="contribAmount">Contribution Amount (₹) *</label>
                <input type="number" step="0.01" min="0.01" id="contribAmount" class="form-input" placeholder="5000.00" required />
              </div>
              <div class="form-group">
                <label for="contribDate">Date *</label>
                <input type="date" id="contribDate" class="form-input" required />
              </div>
            </div>

            <div class="form-group">
              <label for="contribDesc">Note (Optional)</label>
              <input type="text" id="contribDesc" class="form-input" placeholder="e.g., Monthly SIP transfer" />
            </div>

            <div class="modal-footer">
              <button type="button" id="cancelGoalContribBtn" class="btn btn-secondary">Cancel</button>
              <button type="submit" id="submitGoalContribBtn" class="btn btn-primary">
                <i data-lucide="plus-circle"></i>
                <span>Add Contribution</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- Contribution History Modal -->
      <div id="goalHistoryModal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="goalHistoryModalTitle">
        <div class="glass-card modal-card">
          <div class="modal-header">
            <h3 id="goalHistoryModalTitle">Contribution History</h3>
            <button type="button" id="closeGoalHistoryModal" class="icon-btn" aria-label="Close">
              <i data-lucide="x"></i>
            </button>
          </div>
          <div id="goalHistoryBody" class="contrib-history-list"></div>
          <div class="modal-footer">
            <button type="button" id="closeGoalHistoryBtn" class="btn btn-secondary">Close</button>
          </div>
        </div>
      </div>

      <!-- Delete Goal Modal -->
      <div id="goalDeleteModal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="goalDeleteModalTitle">
        <div class="glass-card modal-card confirm-modal-card">
          <div class="modal-header">
            <h3 id="goalDeleteModalTitle">Delete Savings Goal</h3>
            <button type="button" id="closeGoalDeleteModal" class="icon-btn" aria-label="Close">
              <i data-lucide="x"></i>
            </button>
          </div>
          <p class="confirm-warning-text">
            Permanently delete this savings goal and its contribution log from Google Sheets?
          </p>
          <div id="goalDeletePreview" class="confirm-highlight"></div>
          <div class="modal-footer">
            <button type="button" id="cancelGoalDeleteBtn" class="btn btn-secondary">Cancel</button>
            <button type="button" id="confirmGoalDeleteBtn" class="btn btn-danger">
              <i data-lucide="trash-2"></i>
              <span>Delete Goal</span>
            </button>
          </div>
        </div>
      </div>
    `;

    if (window.lucide) lucide.createIcons();
    bindGoalEvents();
  }

  function renderGoals() {
    const data = goalSummaryState || {
      totalGoals: 0,
      completedGoals: 0,
      activeGoals: 0,
      totalTargetAmount: 0,
      totalSavedAmount: 0,
      overallCompletionPct: 0,
      goals: []
    };

    const currency = window.MoneyWiseDB.state.settings.currency_code || 'INR';
    const dateFmt = window.MoneyWiseDB.state.settings.date_format || 'DD-MM-YYYY';
    const esc = window.MoneyWiseApp.escapeHtml;

    document.getElementById('goalsTotalSaved').textContent =
      window.MoneyWiseApp.formatCurrency(data.totalSavedAmount, currency);
    document.getElementById('goalsTotalTarget').textContent =
      window.MoneyWiseApp.formatCurrency(data.totalTargetAmount, currency);
    document.getElementById('goalsOverallPct').textContent =
      `${Number(data.overallCompletionPct || 0).toFixed(2)}%`;
    document.getElementById('goalsCountSummary').textContent =
      `${data.activeGoals} Active / ${data.completedGoals} Done`;

    const gridEl = document.getElementById('goalsCardsGrid');
    if (!gridEl) return;

    const goals = data.goals || [];
    if (goals.length === 0) {
      gridEl.innerHTML = `
        <div class="glass-card empty-state" style="grid-column: 1 / -1;">
          No savings goals yet. Click <strong>New Savings Goal</strong> to start tracking a milestone.
        </div>
      `;
      return;
    }

    gridEl.innerHTML = goals.map((g) => {
      const isCompleted = g.Status === 'Completed' || g.Completion_Percentage >= 100;
      const pct = Math.min(100, Math.max(0, Number(g.Completion_Percentage) || 0));
      const safeId = esc(g.Goal_ID);

      return `
        <div class="glass-card goal-card ${isCompleted ? 'completed' : ''}">
          <div class="goal-card-top">
            <div class="goal-title-wrap">
              <h3>${esc(g.Goal_Name)}</h3>
              <span class="goal-cat-tag">${esc(g.Category)}</span>
            </div>
            <span class="goal-status-badge ${isCompleted ? 'Completed' : 'Active'}">
              ${isCompleted ? 'Completed' : 'Active'}
            </span>
          </div>

          ${g.Description ? `<p class="goal-desc">${esc(g.Description)}</p>` : ''}

          <div class="goal-progress-section">
            <div class="goal-amounts-row">
              <span>Saved: <strong>${esc(window.MoneyWiseApp.formatCurrency(g.Current_Amount, currency))}</strong></span>
              <span>Target: ${esc(window.MoneyWiseApp.formatCurrency(g.Target_Amount, currency))} (${pct.toFixed(1)}%)</span>
            </div>
            <div class="goal-progress-track">
              <div class="goal-progress-fill" style="width:${pct}%;"></div>
            </div>
          </div>

          <div class="goal-meta-grid">
            <div class="goal-meta-box">
              <span>Remaining Amount</span>
              <strong>${esc(window.MoneyWiseApp.formatCurrency(g.Remaining_Amount, currency))}</strong>
            </div>
            <div class="goal-meta-box">
              <span>Monthly Recommendation</span>
              <strong>${isCompleted ? 'Goal Reached' : `${esc(window.MoneyWiseApp.formatCurrency(g.Recommended_Monthly_Contribution, currency))}/mo`}</strong>
            </div>
            <div class="goal-meta-box">
              <span>Target Date</span>
              <strong>${esc(window.MoneyWiseApp.formatDateDisplay(g.Target_Date, dateFmt))}</strong>
            </div>
            <div class="goal-meta-box">
              <span>Estimated Completion</span>
              <strong>${esc(window.MoneyWiseApp.formatDateDisplay(g.Estimated_Completion_Date, dateFmt))}</strong>
            </div>
          </div>

          <div class="goal-card-actions">
            <button type="button" class="btn btn-primary btn-sm" data-goal-action="contribute" data-id="${safeId}">
              <i data-lucide="plus-circle"></i>
              <span>Add Contribution</span>
            </button>

            <div class="action-btn-group">
              <button type="button" class="btn-action-icon" data-goal-action="history" data-id="${safeId}" title="Contribution History">
                <i data-lucide="history"></i>
              </button>
              <button type="button" class="btn-action-icon" data-goal-action="edit" data-id="${safeId}" title="Edit Goal">
                <i data-lucide="pencil"></i>
              </button>
              <button type="button" class="btn-action-icon danger" data-goal-action="delete" data-id="${safeId}" title="Delete Goal">
                <i data-lucide="trash-2"></i>
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    if (window.lucide) lucide.createIcons();
  }

  async function loadGoals(forceFresh = false) {
    if (!isInitialized) renderSectionMarkup();
    try {
      const res = await window.MoneyWiseAPI.call('getGoalProgress', {}, { dedupe: !forceFresh });
      goalSummaryState = res.data;
      window.MoneyWiseDB.state.goals = res.data;
      renderGoals();
    } catch (err) {
      window.MoneyWiseApp?.showToast(err.message || 'Failed to load savings goals.', 'error');
    }
  }

  function openAddGoalModal() {
    document.getElementById('goalEditId').value = '';
    document.getElementById('goalFormModalTitle').textContent = 'Create Savings Goal';
    document.getElementById('goalFormCurrentLabel').textContent = 'Initial Saved Amount (₹)';
    document.getElementById('submitGoalFormLabel').textContent = 'Save Goal';
    document.getElementById('goalCrudForm').reset();

    const today = new Date();
    const nextYear = new Date(today.getFullYear() + 1, today.getMonth(), today.getDate());
    document.getElementById('goalFormStart').value = today.toISOString().slice(0, 10);
    document.getElementById('goalFormEnd').value = nextYear.toISOString().slice(0, 10);
    document.getElementById('goalFormCurrent').value = '0';

    document.getElementById('goalFormModal')?.classList.remove('hidden');
  }

  function openEditGoalModal(goalId) {
    const goal = (goalSummaryState && goalSummaryState.goals || []).find((g) => g.Goal_ID === goalId);
    if (!goal) return;

    document.getElementById('goalEditId').value = goal.Goal_ID;
    document.getElementById('goalFormModalTitle').textContent = 'Edit Savings Goal';
    document.getElementById('goalFormCurrentLabel').textContent = 'Current Saved Amount (₹)';
    document.getElementById('submitGoalFormLabel').textContent = 'Update Goal';

    document.getElementById('goalFormName').value = goal.Goal_Name;
    document.getElementById('goalFormCategory').value = GOAL_CATEGORIES.includes(goal.Category) ? goal.Category : 'Custom Goal';
    document.getElementById('goalFormTarget').value = goal.Target_Amount;
    document.getElementById('goalFormCurrent').value = goal.Current_Amount;
    document.getElementById('goalFormStart').value = String(goal.Start_Date).slice(0, 10);
    document.getElementById('goalFormEnd').value = String(goal.Target_Date).slice(0, 10);
    document.getElementById('goalFormDesc').value = goal.Description || '';

    document.getElementById('goalFormModal')?.classList.remove('hidden');
  }

  function openContributeModal(goalId) {
    const goal = (goalSummaryState && goalSummaryState.goals || []).find((g) => g.Goal_ID === goalId);
    if (!goal) return;

    const currency = window.MoneyWiseDB.state.settings.currency_code || 'INR';
    document.getElementById('goalContribForm').reset();
    document.getElementById('contribGoalId').value = goal.Goal_ID;
    document.getElementById('contribGoalDisplay').textContent =
      `${goal.Goal_Name} (Remaining: ${window.MoneyWiseApp.formatCurrency(goal.Remaining_Amount, currency)})`;
    document.getElementById('contribDate').value = new Date().toISOString().slice(0, 10);

    document.getElementById('goalContribModal')?.classList.remove('hidden');
  }

  function openHistoryModal(goalId) {
    const goal = (goalSummaryState && goalSummaryState.goals || []).find((g) => g.Goal_ID === goalId);
    if (!goal) return;

    const currency = window.MoneyWiseDB.state.settings.currency_code || 'INR';
    const dateFmt = window.MoneyWiseDB.state.settings.date_format || 'DD-MM-YYYY';
    const esc = window.MoneyWiseApp.escapeHtml;

    document.getElementById('goalHistoryModalTitle').textContent = `Contributions — ${goal.Goal_Name}`;
    const bodyEl = document.getElementById('goalHistoryBody');
    const list = goal.Contributions || [];

    if (list.length === 0) {
      bodyEl.innerHTML = '<div class="empty-state">No contributions logged for this goal yet.</div>';
    } else {
      bodyEl.innerHTML = list.map((c) => `
        <div class="contrib-row">
          <div>
            <strong>${esc(c.Description || 'Savings transfer')}</strong>
            <div style="font-size:0.74rem;color:var(--text-muted);">${esc(window.MoneyWiseApp.formatDateDisplay(c.Date, dateFmt))} • ${esc(c.Contribution_ID)}</div>
          </div>
          <strong class="amt-income">+${esc(window.MoneyWiseApp.formatCurrency(c.Amount, currency))}</strong>
        </div>
      `).join('');
    }

    document.getElementById('goalHistoryModal')?.classList.remove('hidden');
  }

  function openDeleteGoalModal(goalId) {
    const goal = (goalSummaryState && goalSummaryState.goals || []).find((g) => g.Goal_ID === goalId);
    const currency = window.MoneyWiseDB.state.settings.currency_code || 'INR';
    pendingDeleteGoalId = goalId;

    const previewEl = document.getElementById('goalDeletePreview');
    if (previewEl) {
      previewEl.innerHTML = goal
        ? `<strong>${window.MoneyWiseApp.escapeHtml(goal.Goal_Name)}</strong> — Saved: ${window.MoneyWiseApp.formatCurrency(goal.Current_Amount, currency)} / Target: ${window.MoneyWiseApp.formatCurrency(goal.Target_Amount, currency)}`
        : `Goal ID: ${window.MoneyWiseApp.escapeHtml(goalId)}`;
    }
    document.getElementById('goalDeleteModal')?.classList.remove('hidden');
  }

  function closeAllGoalModals() {
    document.getElementById('goalFormModal')?.classList.add('hidden');
    document.getElementById('goalContribModal')?.classList.add('hidden');
    document.getElementById('goalHistoryModal')?.classList.add('hidden');
    document.getElementById('goalDeleteModal')?.classList.add('hidden');
    pendingDeleteGoalId = null;
  }

  function bindGoalEvents() {
    document.getElementById('openAddGoalBtn')?.addEventListener('click', openAddGoalModal);
    document.getElementById('closeGoalFormModal')?.addEventListener('click', closeAllGoalModals);
    document.getElementById('cancelGoalFormBtn')?.addEventListener('click', closeAllGoalModals);

    document.getElementById('goalCrudForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = document.getElementById('goalEditId').value.trim();
      const payload = {
        Goal_Name: document.getElementById('goalFormName').value.trim(),
        Category: document.getElementById('goalFormCategory').value,
        Target_Amount: parseFloat(document.getElementById('goalFormTarget').value),
        Current_Amount: parseFloat(document.getElementById('goalFormCurrent').value) || 0,
        Start_Date: document.getElementById('goalFormStart').value,
        Target_Date: document.getElementById('goalFormEnd').value,
        Description: document.getElementById('goalFormDesc').value.trim()
      };

      if (!payload.Goal_Name || !payload.Target_Amount || payload.Target_Amount <= 0 || !payload.Start_Date || !payload.Target_Date) {
        window.MoneyWiseApp?.showToast('Please complete all required goal fields.', 'error');
        return;
      }
      if (payload.Target_Date < payload.Start_Date) {
        window.MoneyWiseApp?.showToast('Target Date cannot be earlier than Start Date.', 'error');
        return;
      }

      const btn = document.getElementById('submitGoalFormBtn');
      btn.disabled = true;
      try {
        let res;
        if (editId) {
          payload.Goal_ID = editId;
          res = await window.MoneyWiseAPI.call('updateSavingsGoal', payload, { retries: 1, dedupe: false });
          window.MoneyWiseApp?.showToast('Savings goal updated.', 'success');
        } else {
          res = await window.MoneyWiseAPI.call('addSavingsGoal', payload, { retries: 1, dedupe: false });
          if (res.data && res.data.Status === 'Completed') {
            window.MoneyWiseApp?.showToast(`Congratulations! Goal "${res.data.Goal_Name}" is 100% funded!`, 'success');
          } else {
            window.MoneyWiseApp?.showToast('Savings goal created in Google Sheets.', 'success');
          }
        }
        closeAllGoalModals();
        window.MoneyWiseDB.invalidateCache('getGoalProgress');
        await loadGoals(true);
      } catch (err) {
        window.MoneyWiseApp?.showToast(err.message || 'Failed to save goal.', 'error');
      } finally {
        btn.disabled = false;
      }
    });

    // Contribution form submit
    document.getElementById('closeGoalContribModal')?.addEventListener('click', closeAllGoalModals);
    document.getElementById('cancelGoalContribBtn')?.addEventListener('click', closeAllGoalModals);

    document.getElementById('goalContribForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        Goal_ID: document.getElementById('contribGoalId').value,
        Amount: parseFloat(document.getElementById('contribAmount').value),
        Date: document.getElementById('contribDate').value,
        Description: document.getElementById('contribDesc').value.trim()
      };

      if (!payload.Goal_ID || !payload.Amount || payload.Amount <= 0 || !payload.Date) {
        window.MoneyWiseApp?.showToast('Enter a valid contribution amount and date.', 'error');
        return;
      }

      const btn = document.getElementById('submitGoalContribBtn');
      btn.disabled = true;
      try {
        const res = await window.MoneyWiseAPI.call('addGoalContribution', payload, { retries: 1, dedupe: false });
        const updatedGoal = res.data && res.data.goal;
        closeAllGoalModals();

        if (updatedGoal && updatedGoal.Status === 'Completed') {
          window.MoneyWiseApp?.showToast(`Milestone Achieved! "${updatedGoal.Goal_Name}" has reached 100%!`, 'success');
        } else {
          window.MoneyWiseApp?.showToast('Contribution added to savings goal.', 'success');
        }

        window.MoneyWiseDB.invalidateCache('getGoalProgress');
        await loadGoals(true);
      } catch (err) {
        window.MoneyWiseApp?.showToast(err.message || 'Failed to record contribution.', 'error');
      } finally {
        btn.disabled = false;
      }
    });

    // Card button delegation
    document.getElementById('goalsCardsGrid')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-goal-action]');
      if (!btn) return;
      const action = btn.dataset.goalAction;
      const id = btn.dataset.id;
      if (!id) return;

      if (action === 'contribute') openContributeModal(id);
      else if (action === 'history') openHistoryModal(id);
      else if (action === 'edit') openEditGoalModal(id);
      else if (action === 'delete') openDeleteGoalModal(id);
    });

    document.getElementById('closeGoalHistoryModal')?.addEventListener('click', closeAllGoalModals);
    document.getElementById('closeGoalHistoryBtn')?.addEventListener('click', closeAllGoalModals);
    document.getElementById('closeGoalDeleteModal')?.addEventListener('click', closeAllGoalModals);
    document.getElementById('cancelGoalDeleteBtn')?.addEventListener('click', closeAllGoalModals);

    document.getElementById('confirmGoalDeleteBtn')?.addEventListener('click', async () => {
      if (!pendingDeleteGoalId) return;
      const btn = document.getElementById('confirmGoalDeleteBtn');
      btn.disabled = true;
      try {
        await window.MoneyWiseAPI.call('deleteSavingsGoal', { Goal_ID: pendingDeleteGoalId }, { retries: 1, dedupe: false });
        window.MoneyWiseApp?.showToast('Savings goal deleted.', 'success');
        closeAllGoalModals();
        window.MoneyWiseDB.invalidateCache('getGoalProgress');
        await loadGoals(true);
      } catch (err) {
        window.MoneyWiseApp?.showToast(err.message || 'Failed to delete goal.', 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }

  function activate() {
    if (!isInitialized) {
      renderSectionMarkup();
      isInitialized = true;
    }
    loadGoals(false);
  }

  window.MoneyWiseApp?.onSectionActivate('goals', activate);

  window.MoneyWiseGoals = {
    activate,
    refresh: () => loadGoals(true)
  };
})(window);