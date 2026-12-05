/**
 * MoneyWise 3D — Transactions CRUD, Filtering, Sorting & Pagination Module
 * Integrates directly with Google Apps Script Transactions.gs actions.
 */
(function (window) {
  'use strict';

  const PAYMENT_METHODS = [
    'Cash', 'UPI', 'Credit Card', 'Debit Card', 'Bank Transfer', 'Other'
  ];

  const queryState = {
    search: '',
    type: 'ALL',
    category: 'ALL',
    paymentMethod: 'ALL',
    startDate: '',
    endDate: '',
    sortBy: 'date_desc',
    page: 1,
    pageSize: 12
  };

  let currentResult = {
    items: [],
    pagination: { page: 1, pageSize: 12, totalCount: 0, totalPages: 1 }
  };

  let isInitialized = false;
  let pendingDeleteId = null;
  let searchDebounceTimer = null;

  function renderSectionMarkup() {
    const section = document.getElementById('section-transactions');
    if (!section) return;

    section.innerHTML = `
      <div class="glass-card txn-header-bar">
        <div>
          <h2>Transactions Ledger</h2>
          <p>Manage income and expense records synchronized directly with Google Sheets</p>
        </div>
        <button type="button" id="openAddTxnModalBtn" class="btn btn-primary btn-sm">
          <i data-lucide="plus"></i>
          <span>Add Transaction</span>
        </button>
      </div>

      <div class="glass-card txn-filters-card">
        <div class="txn-filters-top">
          <div class="form-group">
            <label for="txnSearchInput">Search Transactions</label>
            <input
              type="search"
              id="txnSearchInput"
              class="form-input form-input-sm"
              placeholder="Search title, category, notes, ID..."
            />
          </div>

          <div class="form-group">
            <label for="txnFilterType">Type</label>
            <select id="txnFilterType" class="form-select form-input-sm">
              <option value="ALL">All Types</option>
              <option value="Income">Income</option>
              <option value="Expense">Expense</option>
            </select>
          </div>

          <div class="form-group">
            <label for="txnFilterCategory">Category</label>
            <select id="txnFilterCategory" class="form-select form-input-sm">
              <option value="ALL">All Categories</option>
            </select>
          </div>

          <div class="form-group">
            <label for="txnFilterMethod">Payment Method</label>
            <select id="txnFilterMethod" class="form-select form-input-sm">
              <option value="ALL">All Methods</option>
              ${PAYMENT_METHODS.map((m) => `<option value="${m}">${m}</option>`).join('')}
            </select>
          </div>

          <div class="form-group">
            <label for="txnSortSelect">Sort By</label>
            <select id="txnSortSelect" class="form-select form-input-sm">
              <option value="date_desc">Date (Newest First)</option>
              <option value="date_asc">Date (Oldest First)</option>
              <option value="amount_desc">Amount (High to Low)</option>
              <option value="amount_asc">Amount (Low to High)</option>
            </select>
          </div>
        </div>

        <div class="txn-filters-bottom">
          <div class="date-range-group">
            <label for="txnFilterStart">From:</label>
            <input type="date" id="txnFilterStart" class="form-input form-input-sm" />
            <label for="txnFilterEnd">To:</label>
            <input type="date" id="txnFilterEnd" class="form-input form-input-sm" />
          </div>

          <div class="sort-reset-group">
            <button type="button" id="txnResetFiltersBtn" class="btn btn-secondary btn-sm">
              <i data-lucide="rotate-ccw"></i>
              <span>Reset Filters</span>
            </button>
          </div>
        </div>
      </div>

      <div class="glass-card txn-table-card">
        <div class="txn-table-meta">
          <span id="txnCountSummary">Showing 0 transactions</span>
          <div class="date-range-group">
            <label for="txnPageSizeSelect">Rows per page:</label>
            <select id="txnPageSizeSelect" class="form-select form-input-sm">
              <option value="10">10</option>
              <option value="12" selected>12</option>
              <option value="25">25</option>
              <option value="50">50</option>
            </select>
          </div>
        </div>

        <div id="txnTableContainer" class="table-responsive">
          <div class="empty-state">Loading transactions...</div>
        </div>

        <div id="txnPaginationBar" class="pagination-bar">
          <span id="txnPageInfo" class="page-indicator">Page 1 of 1</span>
          <div class="pagination-controls">
            <button type="button" id="txnPrevPageBtn" class="btn btn-secondary btn-sm" disabled>
              <i data-lucide="chevron-left"></i>
              <span>Previous</span>
            </button>
            <button type="button" id="txnNextPageBtn" class="btn btn-secondary btn-sm" disabled>
              <span>Next</span>
              <i data-lucide="chevron-right"></i>
            </button>
          </div>
        </div>
      </div>

      <!-- Add / Edit Transaction Modal -->
      <div id="txnFormModal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="txnFormModalTitle">
        <div class="glass-card modal-card">
          <div class="modal-header">
            <h3 id="txnFormModalTitle">Add Transaction</h3>
            <button type="button" id="closeTxnFormModal" class="icon-btn" aria-label="Close">
              <i data-lucide="x"></i>
            </button>
          </div>
          <form id="txnCrudForm" class="stack-form" novalidate>
            <input type="hidden" id="txnEditId" />

            <div class="form-grid-2">
              <div class="form-group">
                <label for="txnFormType">Transaction Type *</label>
                <select id="txnFormType" class="form-select" required>
                  <option value="Expense">Expense</option>
                  <option value="Income">Income</option>
                </select>
              </div>
              <div class="form-group">
                <label for="txnFormAmount">Amount (₹) *</label>
                <input type="number" step="0.01" min="0.01" id="txnFormAmount" class="form-input" placeholder="0.00" required />
              </div>
            </div>

            <div class="form-group">
              <label for="txnFormTitle">Title *</label>
              <input type="text" id="txnFormTitle" class="form-input" placeholder="e.g., Monthly Rent, Client Payment, Fuel" required />
            </div>

            <div class="form-grid-3">
              <div class="form-group">
                <label for="txnFormCategory">Category *</label>
                <select id="txnFormCategory" class="form-select" required></select>
              </div>
              <div class="form-group">
                <label for="txnFormDate">Date *</label>
                <input type="date" id="txnFormDate" class="form-input" required />
              </div>
              <div class="form-group">
                <label for="txnFormMethod">Payment Method *</label>
                <select id="txnFormMethod" class="form-select" required>
                  ${PAYMENT_METHODS.map((m) => `<option value="${m}">${m}</option>`).join('')}
                </select>
              </div>
            </div>

            <div class="form-group">
              <label for="txnFormDescription">Description</label>
              <input type="text" id="txnFormDescription" class="form-input" placeholder="Optional reference or notes" />
            </div>

            <div class="modal-footer">
              <button type="button" id="cancelTxnFormBtn" class="btn btn-secondary">Cancel</button>
              <button type="submit" id="submitTxnFormBtn" class="btn btn-primary">
                <i data-lucide="save"></i>
                <span id="submitTxnFormLabel">Save Transaction</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- Transaction Details Modal -->
      <div id="txnDetailModal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="txnDetailModalTitle">
        <div class="glass-card modal-card">
          <div class="modal-header">
            <h3 id="txnDetailModalTitle">Transaction Details</h3>
            <button type="button" id="closeTxnDetailModal" class="icon-btn" aria-label="Close">
              <i data-lucide="x"></i>
            </button>
          </div>
          <div id="txnDetailBody"></div>
          <div class="modal-footer">
            <button type="button" id="closeTxnDetailBtn" class="btn btn-secondary">Close</button>
          </div>
        </div>
      </div>

      <!-- Delete Confirmation Modal -->
      <div id="txnDeleteModal" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="txnDeleteModalTitle">
        <div class="glass-card modal-card confirm-modal-card">
          <div class="modal-header">
            <h3 id="txnDeleteModalTitle">Confirm Deletion</h3>
            <button type="button" id="closeTxnDeleteModal" class="icon-btn" aria-label="Close">
              <i data-lucide="x"></i>
            </button>
          </div>
          <p class="confirm-warning-text">
            Are you sure you want to permanently remove this transaction from <strong>MoneyWise_Database</strong>?
          </p>
          <div id="txnDeletePreview" class="confirm-highlight"></div>
          <div class="modal-footer">
            <button type="button" id="cancelTxnDeleteBtn" class="btn btn-secondary">Cancel</button>
            <button type="button" id="confirmTxnDeleteBtn" class="btn btn-danger">
              <i data-lucide="trash-2"></i>
              <span>Delete Permanently</span>
            </button>
          </div>
        </div>
      </div>
    `;

    if (window.lucide) lucide.createIcons();
    populateFilterCategories();
    bindEvents();
  }

  function populateFilterCategories() {
    const filterCatEl = document.getElementById('txnFilterCategory');
    if (!filterCatEl) return;

    const currentVal = filterCatEl.value || 'ALL';
    const cats = (window.MoneyWiseDB.state.categories || [])
      .filter((c) => c.Status === 'Active')
      .map((c) => c.Category_Name);

    const uniqueSorted = [...new Set(cats)].sort((a, b) => a.localeCompare(b));
    filterCatEl.innerHTML =
      `<option value="ALL">All Categories</option>` +
      uniqueSorted.map((name) => `<option value="${window.MoneyWiseApp.escapeHtml(name)}">${window.MoneyWiseApp.escapeHtml(name)}</option>`).join('');

    filterCatEl.value = uniqueSorted.includes(currentVal) ? currentVal : 'ALL';
  }

  function populateFormCategories(type, selectedCategory = '') {
    const catSelect = document.getElementById('txnFormCategory');
    if (!catSelect) return;

    const cats = (window.MoneyWiseDB.state.categories || [])
      .filter((c) => c.Status === 'Active' && c.Category_Type === type)
      .map((c) => c.Category_Name);

    const fallback = type === 'Income'
      ? ['Salary', 'Freelance', 'Business', 'Investment Returns', 'Bonus', 'Other Income']
      : ['Food', 'Groceries', 'Travel', 'Fuel', 'Shopping', 'Rent', 'Bills', 'Utilities', 'Health', 'Education', 'Entertainment', 'Subscriptions', 'EMI', 'Personal Care', 'Gifts', 'Others'];

    const list = cats.length > 0 ? cats : fallback;
    catSelect.innerHTML = list.map((name) => `<option value="${window.MoneyWiseApp.escapeHtml(name)}">${window.MoneyWiseApp.escapeHtml(name)}</option>`).join('');

    if (selectedCategory && list.includes(selectedCategory)) {
      catSelect.value = selectedCategory;
    }
  }

  function setTableLoading(isLoading) {
    const container = document.getElementById('txnTableContainer');
    if (!container) return;
    if (isLoading) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="skeleton" style="height: 20px; width: 60%; margin: 0 auto 10px;"></div>
          <div class="skeleton" style="height: 20px; width: 80%; margin: 0 auto;"></div>
        </div>
      `;
    }
  }

  function renderTable() {
    const container = document.getElementById('txnTableContainer');
    const summaryEl = document.getElementById('txnCountSummary');
    const pageInfoEl = document.getElementById('txnPageInfo');
    const prevBtn = document.getElementById('txnPrevPageBtn');
    const nextBtn = document.getElementById('txnNextPageBtn');

    if (!container) return;

    const { items, pagination } = currentResult;
    const currency = window.MoneyWiseDB.state.settings.currency_code || 'INR';
    const dateFmt = window.MoneyWiseDB.state.settings.date_format || 'DD-MM-YYYY';

    if (summaryEl) {
      const startIdx = pagination.totalCount === 0 ? 0 : (pagination.page - 1) * pagination.pageSize + 1;
      const endIdx = Math.min(pagination.totalCount, pagination.page * pagination.pageSize);
      summaryEl.textContent = `Showing ${startIdx}–${endIdx} of ${pagination.totalCount} transactions`;
    }

    if (pageInfoEl) {
      pageInfoEl.textContent = `Page ${pagination.page} of ${pagination.totalPages}`;
    }
    if (prevBtn) prevBtn.disabled = pagination.page <= 1;
    if (nextBtn) nextBtn.disabled = pagination.page >= pagination.totalPages;

    if (!items || items.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          No matching transactions found. Adjust your filters or click <strong>Add Transaction</strong>.
        </div>
      `;
      return;
    }

    const rowsHtml = items.map((t) => {
      const isIncome = t.Type === 'Income';
      const badgeClass = isIncome ? 'badge-income' : 'badge-expense';
      const amtClass = isIncome ? 'amt-income' : 'amt-expense';
      const sign = isIncome ? '+' : '-';
      const safeId = window.MoneyWiseApp.escapeHtml(t.Transaction_ID);

      return `
        <tr>
          <td>${window.MoneyWiseApp.escapeHtml(window.MoneyWiseApp.formatDateDisplay(t.Date, dateFmt))}</td>
          <td>
            <strong>${window.MoneyWiseApp.escapeHtml(t.Title)}</strong>
            ${t.Description ? `<div style="font-size:0.75rem;color:var(--text-muted);">${window.MoneyWiseApp.escapeHtml(t.Description)}</div>` : ''}
          </td>
          <td>${window.MoneyWiseApp.escapeHtml(t.Category)}</td>
          <td><span class="badge-type ${badgeClass}">${window.MoneyWiseApp.escapeHtml(t.Type)}</span></td>
          <td>${window.MoneyWiseApp.escapeHtml(t.Payment_Method)}</td>
          <td class="${amtClass}">${sign}${window.MoneyWiseApp.formatCurrency(t.Amount, currency)}</td>
          <td>
            <div class="action-btn-group">
              <button type="button" class="btn-action-icon" data-action="view" data-id="${safeId}" title="View Details">
                <i data-lucide="eye"></i>
              </button>
              <button type="button" class="btn-action-icon" data-action="edit" data-id="${safeId}" title="Edit Transaction">
                <i data-lucide="pencil"></i>
              </button>
              <button type="button" class="btn-action-icon danger" data-action="delete" data-id="${safeId}" title="Delete Transaction">
                <i data-lucide="trash-2"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    container.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Title &amp; Notes</th>
            <th>Category</th>
            <th>Type</th>
            <th>Method</th>
            <th>Amount</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;

    if (window.lucide) lucide.createIcons();
  }

  async function fetchAndRender(forceFresh = false) {
    if (!isInitialized) renderSectionMarkup();
    setTableLoading(true);
    try {
      const res = await window.MoneyWiseAPI.call(
        'filterTransactions',
        { ...queryState },
        { dedupe: !forceFresh }
      );
      currentResult = res.data || {
        items: [],
        pagination: { page: 1, pageSize: queryState.pageSize, totalCount: 0, totalPages: 1 }
      };
      queryState.page = currentResult.pagination.page;
      renderTable();
    } catch (err) {
      const container = document.getElementById('txnTableContainer');
      if (container) {
        container.innerHTML = `<div class="empty-state">${window.MoneyWiseApp.escapeHtml(err.message || 'Unable to load transactions.')}</div>`;
      }
      window.MoneyWiseApp?.showToast(err.message || 'Failed to load transactions.', 'error');
    }
  }

  function openAddModal() {
    document.getElementById('txnEditId').value = '';
    document.getElementById('txnFormModalTitle').textContent = 'Add Transaction';
    document.getElementById('submitTxnFormLabel').textContent = 'Save Transaction';
    document.getElementById('txnCrudForm').reset();
    document.getElementById('txnFormType').value = 'Expense';
    document.getElementById('txnFormDate').value = new Date().toISOString().slice(0, 10);
    document.getElementById('txnFormMethod').value = 'UPI';
    populateFormCategories('Expense');
    document.getElementById('txnFormModal')?.classList.remove('hidden');
  }

  async function openEditModal(transactionId) {
    try {
      const res = await window.MoneyWiseAPI.call('getTransactionById', { Transaction_ID: transactionId });
      const t = res.data;
      if (!t) throw new Error('Transaction record not found.');

      document.getElementById('txnEditId').value = t.Transaction_ID;
      document.getElementById('txnFormModalTitle').textContent = 'Edit Transaction';
      document.getElementById('submitTxnFormLabel').textContent = 'Update Transaction';
      document.getElementById('txnFormType').value = t.Type;
      document.getElementById('txnFormAmount').value = t.Amount;
      document.getElementById('txnFormTitle').value = t.Title;
      populateFormCategories(t.Type, t.Category);
      document.getElementById('txnFormDate').value = String(t.Date).slice(0, 10);
      document.getElementById('txnFormMethod').value = t.Payment_Method || 'UPI';
      document.getElementById('txnFormDescription').value = t.Description || '';

      document.getElementById('txnFormModal')?.classList.remove('hidden');
    } catch (err) {
      window.MoneyWiseApp?.showToast(err.message || 'Unable to load transaction for editing.', 'error');
    }
  }

  async function openDetailModal(transactionId) {
    try {
      const res = await window.MoneyWiseAPI.call('getTransactionById', { Transaction_ID: transactionId });
      const t = res.data;
      if (!t) throw new Error('Transaction details unavailable.');

      const currency = window.MoneyWiseDB.state.settings.currency_code || 'INR';
      const dateFmt = window.MoneyWiseDB.state.settings.date_format || 'DD-MM-YYYY';
      const esc = window.MoneyWiseApp.escapeHtml;

      document.getElementById('txnDetailBody').innerHTML = `
        <div class="detail-grid">
          <div class="detail-item">
            <div class="detail-label">Transaction ID</div>
            <div class="detail-value">${esc(t.Transaction_ID)}</div>
          </div>
          <div class="detail-item">
            <div class="detail-label">Amount</div>
            <div class="detail-value ${t.Type === 'Income' ? 'amt-income' : 'amt-expense'}">${esc(window.MoneyWiseApp.formatCurrency(t.Amount, currency))}</div>
          </div>
          <div class="detail-item">
            <div class="detail-label">Type &amp; Category</div>
            <div class="detail-value">${esc(t.Type)} • ${esc(t.Category)}</div>
          </div>
          <div class="detail-item">
            <div class="detail-label">Date &amp; Method</div>
            <div class="detail-value">${esc(window.MoneyWiseApp.formatDateDisplay(t.Date, dateFmt))} • ${esc(t.Payment_Method)}</div>
          </div>
          <div class="detail-item">
            <div class="detail-label">Title</div>
            <div class="detail-value">${esc(t.Title)}</div>
          </div>
          <div class="detail-item">
            <div class="detail-label">Last Updated</div>
            <div class="detail-value">${esc(String(t.Updated_At || t.Created_At || '').replace('T', ' ').slice(0, 19))}</div>
          </div>
        </div>
        <div class="detail-label">Description / Notes</div>
        <div class="detail-notes-box">${t.Description ? esc(t.Description) : '<em>No description provided.</em>'}</div>
      `;

      document.getElementById('txnDetailModal')?.classList.remove('hidden');
    } catch (err) {
      window.MoneyWiseApp?.showToast(err.message || 'Failed to load transaction details.', 'error');
    }
  }

  function openDeleteModal(transactionId) {
    const txn = (currentResult.items || []).find((i) => i.Transaction_ID === transactionId);
    const currency = window.MoneyWiseDB.state.settings.currency_code || 'INR';
    pendingDeleteId = transactionId;

    const previewEl = document.getElementById('txnDeletePreview');
    if (previewEl) {
      if (txn) {
        previewEl.innerHTML = `
          <strong>${window.MoneyWiseApp.escapeHtml(txn.Title)}</strong><br/>
          ${window.MoneyWiseApp.escapeHtml(txn.Type)} • ${window.MoneyWiseApp.escapeHtml(txn.Category)} •
          <strong>${window.MoneyWiseApp.escapeHtml(window.MoneyWiseApp.formatCurrency(txn.Amount, currency))}</strong>
        `;
      } else {
        previewEl.textContent = `ID: ${transactionId}`;
      }
    }

    document.getElementById('txnDeleteModal')?.classList.remove('hidden');
  }

  function closeFormModal() {
    document.getElementById('txnFormModal')?.classList.add('hidden');
    document.getElementById('txnCrudForm')?.reset();
    document.getElementById('txnEditId').value = '';
  }

  function closeDetailModal() {
    document.getElementById('txnDetailModal')?.classList.add('hidden');
  }

  function closeDeleteModal() {
    pendingDeleteId = null;
    document.getElementById('txnDeleteModal')?.classList.add('hidden');
  }

  async function afterMutationRefresh() {
    window.MoneyWiseDB.invalidateCache();
    await fetchAndRender(true);
    await window.MoneyWiseDashboard?.loadAndRender(true);
    document.dispatchEvent(new CustomEvent('mw3d:dataupdated'));
  }

  function bindEvents() {
    document.getElementById('openAddTxnModalBtn')?.addEventListener('click', openAddModal);
    document.getElementById('closeTxnFormModal')?.addEventListener('click', closeFormModal);
    document.getElementById('cancelTxnFormBtn')?.addEventListener('click', closeFormModal);

    document.getElementById('txnFormType')?.addEventListener('change', (e) => {
      populateFormCategories(e.target.value);
    });

    document.getElementById('txnCrudForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = document.getElementById('submitTxnFormBtn');
      const editId = document.getElementById('txnEditId').value.trim();

      const payload = {
        Type: document.getElementById('txnFormType').value,
        Amount: parseFloat(document.getElementById('txnFormAmount').value),
        Title: document.getElementById('txnFormTitle').value.trim(),
        Category: document.getElementById('txnFormCategory').value,
        Date: document.getElementById('txnFormDate').value,
        Payment_Method: document.getElementById('txnFormMethod').value,
        Description: document.getElementById('txnFormDescription').value.trim()
      };

      if (!payload.Title || !payload.Amount || payload.Amount <= 0 || !payload.Date || !payload.Category) {
        window.MoneyWiseApp?.showToast('Please complete all required transaction fields with a valid amount.', 'error');
        return;
      }

      submitBtn.disabled = true;
      try {
        if (editId) {
          payload.Transaction_ID = editId;
          await window.MoneyWiseAPI.call('updateTransaction', payload, { retries: 1, dedupe: false });
          window.MoneyWiseApp?.showToast('Transaction updated in Google Sheets.', 'success');
        } else {
          payload.Request_ID = `TXN_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          await window.MoneyWiseAPI.call('addTransaction', payload, { retries: 1, dedupe: false });
          window.MoneyWiseApp?.showToast('Transaction added to Google Sheets.', 'success');
        }
        closeFormModal();
        await afterMutationRefresh();
      } catch (err) {
        window.MoneyWiseApp?.showToast(err.message || 'Failed to save transaction.', 'error');
      } finally {
        submitBtn.disabled = false;
      }
    });

    // Debounced Search (300ms)
    document.getElementById('txnSearchInput')?.addEventListener('input', (e) => {
      clearTimeout(searchDebounceTimer);
      const val = e.target.value;
      searchDebounceTimer = setTimeout(() => {
        queryState.search = val;
        queryState.page = 1;
        fetchAndRender(true);
      }, 300);
    });

    document.getElementById('txnFilterType')?.addEventListener('change', (e) => {
      queryState.type = e.target.value;
      queryState.page = 1;
      fetchAndRender(true);
    });

    document.getElementById('txnFilterCategory')?.addEventListener('change', (e) => {
      queryState.category = e.target.value;
      queryState.page = 1;
      fetchAndRender(true);
    });

    document.getElementById('txnFilterMethod')?.addEventListener('change', (e) => {
      queryState.paymentMethod = e.target.value;
      queryState.page = 1;
      fetchAndRender(true);
    });

    document.getElementById('txnSortSelect')?.addEventListener('change', (e) => {
      queryState.sortBy = e.target.value;
      queryState.page = 1;
      fetchAndRender(true);
    });

    document.getElementById('txnFilterStart')?.addEventListener('change', (e) => {
      queryState.startDate = e.target.value;
      queryState.page = 1;
      fetchAndRender(true);
    });

    document.getElementById('txnFilterEnd')?.addEventListener('change', (e) => {
      queryState.endDate = e.target.value;
      queryState.page = 1;
      fetchAndRender(true);
    });

    document.getElementById('txnPageSizeSelect')?.addEventListener('change', (e) => {
      queryState.pageSize = parseInt(e.target.value, 10) || 12;
      queryState.page = 1;
      fetchAndRender(true);
    });

    document.getElementById('txnResetFiltersBtn')?.addEventListener('click', () => {
      queryState.search = '';
      queryState.type = 'ALL';
      queryState.category = 'ALL';
      queryState.paymentMethod = 'ALL';
      queryState.startDate = '';
      queryState.endDate = '';
      queryState.sortBy = 'date_desc';
      queryState.page = 1;

      document.getElementById('txnSearchInput').value = '';
      document.getElementById('txnFilterType').value = 'ALL';
      document.getElementById('txnFilterCategory').value = 'ALL';
      document.getElementById('txnFilterMethod').value = 'ALL';
      document.getElementById('txnFilterStart').value = '';
      document.getElementById('txnFilterEnd').value = '';
      document.getElementById('txnSortSelect').value = 'date_desc';

      fetchAndRender(true);
    });

    document.getElementById('txnPrevPageBtn')?.addEventListener('click', () => {
      if (queryState.page > 1) {
        queryState.page -= 1;
        fetchAndRender(true);
      }
    });

    document.getElementById('txnNextPageBtn')?.addEventListener('click', () => {
      if (queryState.page < currentResult.pagination.totalPages) {
        queryState.page += 1;
        fetchAndRender(true);
      }
    });

    // Row actions delegation
    document.getElementById('txnTableContainer')?.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;
      if (!id) return;

      if (action === 'view') openDetailModal(id);
      else if (action === 'edit') openEditModal(id);
      else if (action === 'delete') openDeleteModal(id);
    });

    // Detail & Delete modal controls
    document.getElementById('closeTxnDetailModal')?.addEventListener('click', closeDetailModal);
    document.getElementById('closeTxnDetailBtn')?.addEventListener('click', closeDetailModal);
    document.getElementById('closeTxnDeleteModal')?.addEventListener('click', closeDeleteModal);
    document.getElementById('cancelTxnDeleteBtn')?.addEventListener('click', closeDeleteModal);

    document.getElementById('confirmTxnDeleteBtn')?.addEventListener('click', async () => {
      if (!pendingDeleteId) return;
      const delBtn = document.getElementById('confirmTxnDeleteBtn');
      delBtn.disabled = true;
      try {
        await window.MoneyWiseAPI.call('deleteTransaction', { Transaction_ID: pendingDeleteId }, { retries: 1, dedupe: false });
        window.MoneyWiseApp?.showToast('Transaction deleted from Google Sheets.', 'success');
        closeDeleteModal();
        await afterMutationRefresh();
      } catch (err) {
        window.MoneyWiseApp?.showToast(err.message || 'Failed to delete transaction.', 'error');
      } finally {
        delBtn.disabled = false;
      }
    });

    // Refresh when Quick Add modal creates a transaction
    document.addEventListener('mw3d:dataupdated', () => {
      if (document.getElementById('section-transactions')?.classList.contains('active')) {
        fetchAndRender(true);
      }
    });
  }

  function activate() {
    if (!isInitialized) {
      renderSectionMarkup();
      isInitialized = true;
    } else {
      populateFilterCategories();
    }
    fetchAndRender(false);
  }

  window.MoneyWiseApp?.onSectionActivate('transactions', activate);

  window.MoneyWiseTransactions = {
    activate,
    refresh: () => fetchAndRender(true)
  };
})(window);