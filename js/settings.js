/**
 * MoneyWise 3D — Settings, API Connection & Category Management Module
 * File: js/settings.js
 */
(function (window) {
  'use strict';

  let isInitialized = false;

  function renderSectionMarkup() {
    const section = document.getElementById('section-settings');
    if (!section) return;

    const st = window.MoneyWiseDB.state.settings || {};
    const cfg = window.MoneyWiseAPI.getStoredConfig();
    const esc = window.MoneyWiseApp.escapeHtml;

    section.innerHTML = `
      <div class="settings-grid-2">
        <!-- Application & Formatting Preferences -->
        <div class="glass-card settings-card">
          <h3>Application &amp; Display Preferences</h3>
          <p class="settings-card-desc">Saved to the Settings worksheet in MoneyWise_Database</p>

          <form id="appPreferencesForm" class="stack-form" novalidate>
            <div class="form-grid-2">
              <div class="form-group">
                <label for="prefAppName">Application Name</label>
                <input type="text" id="prefAppName" class="form-input form-input-sm" value="${esc(st.app_name || 'MoneyWise 3D')}" required />
              </div>
              <div class="form-group">
                <label for="prefCurrency">Currency</label>
                <select id="prefCurrency" class="form-select form-input-sm">
                  <option value="INR" ${(st.currency_code || 'INR') === 'INR' ? 'selected' : ''}>INR (₹) — Indian Rupee</option>
                  <option value="USD" ${st.currency_code === 'USD' ? 'selected' : ''}>USD ($)</option>
                  <option value="EUR" ${st.currency_code === 'EUR' ? 'selected' : ''}>EUR (€)</option>
                  <option value="GBP" ${st.currency_code === 'GBP' ? 'selected' : ''}>GBP (£)</option>
                </select>
              </div>
            </div>

            <div class="form-grid-3">
              <div class="form-group">
                <label for="prefDateFormat">Date Format</label>
                <select id="prefDateFormat" class="form-select form-input-sm">
                  <option value="DD-MM-YYYY" ${(st.date_format || 'DD-MM-YYYY') === 'DD-MM-YYYY' ? 'selected' : ''}>DD-MM-YYYY</option>
                  <option value="MM/DD/YYYY" ${st.date_format === 'MM/DD/YYYY' ? 'selected' : ''}>MM/DD/YYYY</option>
                  <option value="YYYY-MM-DD" ${st.date_format === 'YYYY-MM-DD' ? 'selected' : ''}>YYYY-MM-DD</option>
                </select>
              </div>

              <div class="form-group">
                <label for="prefTheme">Theme</label>
                <select id="prefTheme" class="form-select form-input-sm">
                  <option value="dark" ${(st.theme || 'dark') === 'dark' ? 'selected' : ''}>Dark Fintech</option>
                  <option value="light" ${st.theme === 'light' ? 'selected' : ''}>Light Mode</option>
                </select>
              </div>

              <div class="form-group">
                <label for="prefBudgetWarn">Warning Threshold (%)</label>
                <input type="number" min="10" max="100" id="prefBudgetWarn" class="form-input form-input-sm" value="${esc(st.budget_warning_threshold || '80')}" />
              </div>
            </div>

            <div class="settings-actions-row">
              <button type="submit" id="savePrefsBtn" class="btn btn-primary btn-sm">
                <i data-lucide="save"></i>
                <span>Save Preferences</span>
              </button>
            </div>
          </form>
        </div>

        <!-- Google Apps Script API Connection & Sync -->
        <div class="glass-card settings-card">
          <h3>Google Sheets &amp; API Connection</h3>
          <p class="settings-card-desc">Credentials are stored locally in this browser—never in repository files</p>

          <div class="connection-banner">
            <span id="settingsConnStatusText">Status: Checking connection...</span>
            <button type="button" id="testConnBtn" class="btn btn-secondary btn-sm">
              <i data-lucide="activity"></i>
              <span>Test Ping</span>
            </button>
          </div>

          <form id="apiConnectionForm" class="stack-form" novalidate>
            <div class="form-group">
              <label for="setApiUrl">Apps Script Web App URL</label>
              <input type="url" id="setApiUrl" class="form-input form-input-sm" value="${esc(cfg.baseUrl)}" required />
            </div>

            <div class="form-group">
              <label for="setApiToken">API Secret Token</label>
              <input type="password" id="setApiToken" class="form-input form-input-sm" value="${esc(cfg.token)}" required />
            </div>

            <div class="form-row-check">
              <label class="checkbox-label">
                <input type="checkbox" id="setPersistCheck" ${cfg.isPersisted ? 'checked' : ''} />
                <span>Persist on this device (localStorage)</span>
              </label>
            </div>

            <div class="settings-actions-row">
              <button type="submit" id="saveApiCfgBtn" class="btn btn-primary btn-sm">
                <i data-lucide="key-round"></i>
                <span>Update Endpoint</span>
              </button>
              <button type="button" id="verifySchemaBtn" class="btn btn-secondary btn-sm">
                <i data-lucide="database"></i>
                <span>Verify / Init Sheets</span>
              </button>
              <button type="button" id="clearCacheForceSyncBtn" class="btn btn-secondary btn-sm">
                <i data-lucide="refresh-cw"></i>
                <span>Flush Cache &amp; Sync</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <!-- Category Management -->
      <div class="glass-card category-manager-card">
        <div>
          <h3>Category Management</h3>
          <p class="settings-card-desc">Add custom Income or Expense categories or toggle active status in Categories sheet</p>
        </div>

        <form id="addCategoryForm" class="category-add-form" novalidate>
          <div class="form-group">
            <label for="newCatName">New Category Name</label>
            <input type="text" id="newCatName" class="form-input form-input-sm" placeholder="e.g., Insurance, Dividends" required />
          </div>
          <div class="form-group">
            <label for="newCatType">Category Type</label>
            <select id="newCatType" class="form-select form-input-sm">
              <option value="Expense">Expense</option>
              <option value="Income">Income</option>
            </select>
          </div>
          <div class="form-group">
            <label for="newCatColor">Accent Color</label>
            <input type="color" id="newCatColor" class="form-input form-input-sm" value="#8b5cf6" style="height:34px;padding:2px;" />
          </div>
          <button type="submit" id="addCatSubmitBtn" class="btn btn-primary btn-sm">
            <i data-lucide="plus"></i>
            <span>Add Category</span>
          </button>
        </form>

        <div class="category-columns-grid">
          <div class="category-group-box">
            <h4>Expense Categories</h4>
            <div id="expenseCategoriesList" class="category-tag-list"></div>
          </div>
          <div class="category-group-box">
            <h4>Income Categories</h4>
            <div id="incomeCategoriesList" class="category-tag-list"></div>
          </div>
        </div>
      </div>
    `;

    if (window.lucide) lucide.createIcons();
    renderCategoriesList();
    bindSettingsEvents();
  }

  function renderCategoriesList() {
    const expEl = document.getElementById('expenseCategoriesList');
    const incEl = document.getElementById('incomeCategoriesList');
    if (!expEl || !incEl) return;

    const cats = window.MoneyWiseDB.state.categories || [];
    const esc = window.MoneyWiseApp.escapeHtml;

    const buildPills = (type) => {
      const filtered = cats.filter((c) => c.Category_Type === type);
      if (filtered.length === 0) {
        return '<span style="font-size:0.8rem;color:var(--text-muted);">No categories found.</span>';
      }
      return filtered.map((c) => {
        const isActive = c.Status === 'Active';
        return `
          <span class="category-pill-item ${isActive ? '' : 'inactive'}">
            <span class="category-dot" style="background:${esc(c.Color || '#8b5cf6')};"></span>
            <span>${esc(c.Category_Name)}</span>
            <button
              type="button"
              class="category-toggle-btn"
              data-cat-id="${esc(c.Category_ID)}"
              data-next-status="${isActive ? 'Inactive' : 'Active'}"
              title="Toggle Active/Inactive"
            >${isActive ? 'Disable' : 'Enable'}</button>
          </span>
        `;
      }).join('');
    };

    expEl.innerHTML = buildPills('Expense');
    incEl.innerHTML = buildPills('Income');
  }

  async function runConnectionPing() {
    const statusEl = document.getElementById('settingsConnStatusText');
    if (statusEl) statusEl.textContent = 'Status: Pinging Apps Script Web App...';
    try {
      const res = await window.MoneyWiseAPI.call('ping', {}, { retries: 1, dedupe: false });
      const msg = `Connected (${res.data.app}) • Server: ${String(res.data.serverTime || '').slice(0, 19)}`;
      if (statusEl) statusEl.textContent = `Status: ${msg}`;
      window.MoneyWiseApp?.setConnectionIndicator(true, 'Google Sheets Connected');
      return true;
    } catch (err) {
      if (statusEl) statusEl.textContent = `Status: Offline (${err.message})`;
      window.MoneyWiseApp?.setConnectionIndicator(false, 'Connection Error');
      return false;
    }
  }

  function bindSettingsEvents() {
    document.getElementById('appPreferencesForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('savePrefsBtn');
      const updates = {
        app_name: document.getElementById('prefAppName').value.trim() || 'MoneyWise 3D',
        currency_code: document.getElementById('prefCurrency').value,
        date_format: document.getElementById('prefDateFormat').value,
        theme: document.getElementById('prefTheme').value,
        budget_warning_threshold: String(Math.min(100, Math.max(10, parseInt(document.getElementById('prefBudgetWarn').value, 10) || 80)))
      };

      btn.disabled = true;
      try {
        const res = await window.MoneyWiseAPI.call('updateSettings', updates, { retries: 1, dedupe: false });
        window.MoneyWiseDB.state.settings = { ...window.MoneyWiseDB.state.settings, ...(res.data || updates) };
        window.MoneyWiseApp.applyTheme(window.MoneyWiseDB.state.settings.theme);
        window.MoneyWiseDB.invalidateCache();
        window.MoneyWiseApp.showToast('Preferences saved to Google Sheets.', 'success');
        await window.MoneyWiseDashboard?.loadAndRender(true);
      } catch (err) {
        window.MoneyWiseApp.showToast(err.message || 'Failed to save preferences.', 'error');
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('testConnBtn')?.addEventListener('click', async () => {
      const ok = await runConnectionPing();
      window.MoneyWiseApp.showToast(ok ? 'Backend connection healthy.' : 'Connection check failed.', ok ? 'success' : 'error');
    });

    document.getElementById('apiConnectionForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const url = document.getElementById('setApiUrl').value.trim();
      const token = document.getElementById('setApiToken').value.trim();
      const persist = document.getElementById('setPersistCheck').checked;
      if (!url || !token) {
        window.MoneyWiseApp.showToast('Both Web App URL and API Secret Token are required.', 'error');
        return;
      }
      window.MoneyWiseAPI.saveConfig(url, token, persist);
      window.MoneyWiseDB.invalidateCache();
      const ok = await runConnectionPing();
      if (ok) {
        await window.MoneyWiseDB.bootstrap(true);
        await window.MoneyWiseDashboard?.renderFromState();
        renderCategoriesList();
        window.MoneyWiseApp.showToast('API endpoint updated and synchronized.', 'success');
      }
    });

    document.getElementById('verifySchemaBtn')?.addEventListener('click', async () => {
      try {
        const res = await window.MoneyWiseAPI.call('initDatabase', {}, { retries: 1, dedupe: false });
        const catRes = await window.MoneyWiseAPI.call('getCategories', { includeInactive: true }, { dedupe: false });
        window.MoneyWiseDB.state.categories = catRes.data || [];
        renderCategoriesList();
        window.MoneyWiseApp.showToast(
          `Verified ${res.data.spreadsheetName}. New sheets: ${res.data.initializedSheets.length}`,
          'success'
        );
      } catch (err) {
        window.MoneyWiseApp.showToast(err.message || 'Database verification failed.', 'error');
      }
    });

    document.getElementById('clearCacheForceSyncBtn')?.addEventListener('click', async () => {
      window.MoneyWiseDB.invalidateCache();
      await window.MoneyWiseDB.bootstrap(true);
      await window.MoneyWiseDashboard?.renderFromState();
      renderCategoriesList();
      window.MoneyWiseApp.showToast('Cache flushed and fresh data synced.', 'success');
    });

    document.getElementById('addCategoryForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('newCatName').value.trim();
      const type = document.getElementById('newCatType').value;
      const color = document.getElementById('newCatColor').value;

      if (!name) {
        window.MoneyWiseApp.showToast('Enter a category name.', 'error');
        return;
      }

      const btn = document.getElementById('addCatSubmitBtn');
      btn.disabled = true;
      try {
        const res = await window.MoneyWiseAPI.call('addCategory', {
          Category_Name: name,
          Category_Type: type,
          Color: color,
          Icon: 'tag'
        }, { retries: 1, dedupe: false });

        window.MoneyWiseDB.state.categories.push(res.data);
        document.getElementById('newCatName').value = '';
        renderCategoriesList();
        window.MoneyWiseApp.populateQuickCategorySelect();
        window.MoneyWiseApp.showToast(`Added ${type} category "${name}".`, 'success');
      } catch (err) {
        window.MoneyWiseApp.showToast(err.message || 'Failed to add category.', 'error');
      } finally {
        btn.disabled = false;
      }
    });

    const handleCategoryToggle = async (e) => {
      const btn = e.target.closest('button[data-cat-id]');
      if (!btn) return;
      const catId = btn.dataset.catId;
      const nextStatus = btn.dataset.nextStatus;
      try {
        const res = await window.MoneyWiseAPI.call('updateCategory', {
          Category_ID: catId,
          Status: nextStatus
        }, { retries: 1, dedupe: false });

        window.MoneyWiseDB.state.categories = (window.MoneyWiseDB.state.categories || []).map((c) =>
          c.Category_ID === catId ? res.data : c
        );
        renderCategoriesList();
        window.MoneyWiseApp.populateQuickCategorySelect();
        window.MoneyWiseApp.showToast(`Category marked ${nextStatus}.`, 'success');
      } catch (err) {
        window.MoneyWiseApp.showToast(err.message || 'Failed to update category.', 'error');
      }
    };

    document.getElementById('expenseCategoriesList')?.addEventListener('click', handleCategoryToggle);
    document.getElementById('incomeCategoriesList')?.addEventListener('click', handleCategoryToggle);
  }

  function activate() {
    if (!isInitialized) {
      renderSectionMarkup();
      isInitialized = true;
    } else {
      renderCategoriesList();
    }
    runConnectionPing();
  }

  window.MoneyWiseApp?.onSectionActivate('settings', activate);

  window.MoneyWiseSettings = {
    activate
  };
})(window);