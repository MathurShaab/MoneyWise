/**
 * MoneyWise 3D — Application Controller, Navigation, Theme & Shared Formatters
 */
(function (window) {
  'use strict';

  const SECTION_META = {
    dashboard: {
      title: 'Dashboard',
      subtitle: 'Real-time cashflow, savings velocity & spending overview'
    },
    transactions: {
      title: 'Transactions',
      subtitle: 'Add, search, filter, edit, and manage income & expense records'
    },
    analytics: {
      title: '3D Analytics',
      subtitle: 'Interactive Three.js 3D visualizations & comparative financial graphs'
    },
    budgets: {
      title: 'Budgets',
      subtitle: 'Monthly & category limits with real-time utilization alerts'
    },
    goals: {
      title: 'Savings Goals',
      subtitle: 'Track milestones, log contributions, and forecast completion'
    },
    insights: {
      title: 'Smart Insights',
      subtitle: 'Rule-based spending diagnostics & actionable saving recommendations'
    },
    reports: {
      title: 'Reports & Export',
      subtitle: 'Export Monthly, Quarterly, Yearly, or Custom reports in XLSX, CSV, PDF & Drive Sheets'
    },
    settings: {
      title: 'Settings',
      subtitle: 'Currency, date format, theme, categories & Google Sheets connection'
    }
  };

  const sectionListeners = new Map();
  let isInitialized = false;

  function onSectionActivate(sectionName, handler) {
    if (!sectionName || typeof handler !== 'function') return;
    if (!sectionListeners.has(sectionName)) {
      sectionListeners.set(sectionName, []);
    }
    sectionListeners.get(sectionName).push(handler);
  }

  function setSplashState(visible, statusText) {
    const splash = document.getElementById('mwSplashLoader');
    const txt = document.getElementById('mwSplashText');
    if (txt && statusText) txt.textContent = statusText;
    if (!splash) return;
    splash.classList.toggle('is-hidden', !visible);
  }

  function setSyncButtonLoading(isSyncing) {
    const syncBtn = document.getElementById('refreshAllBtn');
    if (!syncBtn) return;
    syncBtn.disabled = isSyncing;
    const label = syncBtn.querySelector('span');
    if (label) label.textContent = isSyncing ? 'Syncing...' : 'Sync';
  }

  function formatCurrency(amount, currencyCode = 'INR') {
    const num = Number(amount) || 0;
    const isNeg = num < 0;
    const absVal = Math.abs(num);

    if (currencyCode === 'INR') {
      const fixed = absVal.toFixed(2);
      const [intPart, decPart] = fixed.split('.');
      let formattedInt = intPart;
      if (intPart.length > 3) {
        const last3 = intPart.slice(-3);
        const rest = intPart.slice(0, -3);
        formattedInt = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3;
      }
      return `${isNeg ? '-' : ''}₹${formattedInt}.${decPart}`;
    }

    try {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: currencyCode,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(num);
    } catch (_) {
      return `${isNeg ? '-' : ''}₹${absVal.toFixed(2)}`;
    }
  }

  function formatDateDisplay(isoDate, formatPref = 'DD-MM-YYYY') {
    if (!isoDate) return '--';
    const match = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return String(isoDate);
    const [, yyyy, mm, dd] = match;
    if (formatPref === 'MM/DD/YYYY') return `${mm}/${dd}/${yyyy}`;
    if (formatPref === 'YYYY-MM-DD') return `${yyyy}-${mm}-${dd}`;
    return `${dd}-${mm}-${yyyy}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const iconMap = {
      success: 'check-circle-2',
      error: 'alert-circle',
      info: 'info'
    };

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<i data-lucide="${iconMap[type] || 'info'}"></i><span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);

    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'all 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 3600);
  }

  function applyTheme(theme) {
    const safeTheme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', safeTheme);

    try {
      localStorage.setItem('mw3d_theme', safeTheme);
    } catch (_) {}

    if (window.MoneyWiseDB && window.MoneyWiseDB.state) {
      window.MoneyWiseDB.state.settings = {
        ...(window.MoneyWiseDB.state.settings || {}),
        theme: safeTheme
      };
    }

    const btn = document.getElementById('themeToggleBtn');
    if (btn) {
      btn.innerHTML = `<i data-lucide="${safeTheme === 'dark' ? 'sun' : 'moon'}"></i>`;
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    }

    document.dispatchEvent(new CustomEvent('mw3d:themechange', { detail: { theme: safeTheme } }));
  }

  function openMobileSidebar() {
    document.getElementById('sidebar')?.classList.add('open');
    document.getElementById('sidebarBackdrop')?.classList.remove('hidden');
  }

  function closeMobileSidebar() {
    document.getElementById('sidebar')?.classList.remove('open');
    document.getElementById('sidebarBackdrop')?.classList.add('hidden');
  }

  function navigateTo(sectionName) {
    const cleanName = String(sectionName || '').trim();
    if (!SECTION_META[cleanName]) return;

    document.querySelectorAll('.app-section').forEach((sec) => {
      const isTarget = sec.id === `section-${cleanName}`;
      sec.classList.toggle('active', isTarget);
      sec.classList.toggle('hidden', !isTarget);
    });

    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.section === cleanName);
    });

    document.querySelectorAll('.mobile-nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.section === cleanName);
    });

    const meta = SECTION_META[cleanName];
    const titleEl = document.getElementById('pageTitle');
    const subEl = document.getElementById('pageSubtitle');
    if (titleEl) titleEl.textContent = meta.title;
    if (subEl) subEl.textContent = meta.subtitle;

    closeMobileSidebar();

    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }

    const handlers = sectionListeners.get(cleanName) || [];
    handlers.forEach((fn) => {
      try {
        fn();
      } catch (err) {
        console.error(`Error activating section "${cleanName}":`, err);
      }
    });
  }

  function populateQuickCategorySelect() {
    const typeSelect = document.getElementById('qTxnType');
    const catSelect = document.getElementById('qTxnCategory');
    if (!typeSelect || !catSelect) return;

    const selectedType = typeSelect.value || 'Expense';
    const cats = (window.MoneyWiseDB?.state?.categories || []).filter(
      (c) => c.Status === 'Active' && c.Category_Type === selectedType
    );

    const fallback = selectedType === 'Income'
      ? ['Salary', 'Freelance', 'Business', 'Investment Returns', 'Bonus', 'Other Income']
      : [
          'Food', 'Groceries', 'Travel', 'Fuel', 'Shopping', 'Rent', 'Bills',
          'Utilities', 'Health', 'Education', 'Entertainment', 'Subscriptions',
          'EMI', 'Personal Care', 'Gifts', 'Others'
        ];

    const options = cats.length > 0 ? cats.map((c) => c.Category_Name) : fallback;
    catSelect.innerHTML = options
      .map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`)
      .join('');
  }

  function openQuickTxnModal() {
    populateQuickCategorySelect();
    const dateInput = document.getElementById('qTxnDate');
    if (dateInput && !dateInput.value) {
      dateInput.value = new Date().toISOString().slice(0, 10);
    }
    document.getElementById('quickTxnModal')?.classList.remove('hidden');
  }

  function closeQuickTxnModal() {
    document.getElementById('quickTxnModal')?.classList.add('hidden');
    document.getElementById('quickTxnForm')?.reset();
  }

  function setConnectionIndicator(connected, labelText) {
    const dot = document.querySelector('#sidebarConnectionBadge .status-dot');
    const text = document.querySelector('#sidebarConnectionBadge span:last-child');
    if (dot) dot.classList.toggle('offline', !connected);
    if (text && labelText) text.textContent = labelText;
  }

  async function handleSyncClick() {
    setSyncButtonLoading(true);
    try {
      window.MoneyWiseDB?.invalidateCache?.();
      showToast('Syncing latest records from Google Sheets...', 'info');
      if (typeof window.MoneyWiseDashboard?.loadAndRender === 'function') {
        await window.MoneyWiseDashboard.loadAndRender(true);
      }
      setConnectionIndicator(true, 'Google Sheets Connected');
      document.dispatchEvent(new CustomEvent('mw3d:dataupdated'));
      showToast('Financial data synchronized.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to synchronize data.', 'error');
    } finally {
      setSyncButtonLoading(false);
    }
  }

  function bindDelegatedControls() {
    document.addEventListener('click', (e) => {
      const target = e.target;
      if (!target || typeof target.closest !== 'function') return;

      const sectionBtn = target.closest('[data-section]');
      if (sectionBtn && sectionBtn.dataset.section) {
        e.preventDefault();
        navigateTo(sectionBtn.dataset.section);
        return;
      }

      const jumpBtn = target.closest('[data-jump-section]');
      if (jumpBtn && jumpBtn.dataset.jumpSection) {
        e.preventDefault();
        navigateTo(jumpBtn.dataset.jumpSection);
        return;
      }

      if (target.closest('#openSidebarBtn')) {
        e.preventDefault();
        openMobileSidebar();
        return;
      }

      if (target.closest('#closeSidebarBtn, #sidebarBackdrop')) {
        e.preventDefault();
        closeMobileSidebar();
        return;
      }

      if (target.closest('#themeToggleBtn')) {
        e.preventDefault();
        const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        return;
      }

      if (target.closest('#refreshAllBtn')) {
        e.preventDefault();
        handleSyncClick();
        return;
      }

      if (target.closest('#quickAddTxnBtn')) {
        e.preventDefault();
        openQuickTxnModal();
        return;
      }

      if (target.closest('#closeQuickTxnModal, #cancelQuickTxnBtn')) {
        e.preventDefault();
        closeQuickTxnModal();
      }
    });

    document.addEventListener('change', (e) => {
      if (e.target && e.target.id === 'qTxnType') {
        populateQuickCategorySelect();
      }
    });

    document.addEventListener('submit', async (e) => {
      if (!e.target || e.target.id !== 'quickTxnForm') return;
      e.preventDefault();

      const saveBtn = document.getElementById('saveQuickTxnBtn');
      const payload = {
        Type: document.getElementById('qTxnType')?.value || 'Expense',
        Amount: parseFloat(document.getElementById('qTxnAmount')?.value),
        Title: (document.getElementById('qTxnTitle')?.value || '').trim(),
        Category: document.getElementById('qTxnCategory')?.value || 'Others',
        Date: document.getElementById('qTxnDate')?.value || '',
        Payment_Method: document.getElementById('qTxnMethod')?.value || 'UPI',
        Description: (document.getElementById('qTxnDesc')?.value || '').trim(),
        Request_ID: `QTXN_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
      };

      if (!payload.Title || !Number.isFinite(payload.Amount) || payload.Amount <= 0 || !payload.Date) {
        showToast('Please enter a valid title, positive amount, and date.', 'error');
        return;
      }

      if (saveBtn) saveBtn.disabled = true;
      try {
        await window.MoneyWiseAPI.call('addTransaction', payload, { retries: 1, dedupe: false });
        window.MoneyWiseDB?.invalidateCache?.();
        closeQuickTxnModal();
        showToast('Transaction saved to Google Sheets.', 'success');
        if (typeof window.MoneyWiseDashboard?.loadAndRender === 'function') {
          await window.MoneyWiseDashboard.loadAndRender(true);
        }
        document.dispatchEvent(new CustomEvent('mw3d:dataupdated'));
      } catch (err) {
        showToast(err.message || 'Failed to add transaction.', 'error');
      } finally {
        if (saveBtn) saveBtn.disabled = false;
      }
    });
  }

  async function initApp() {
    if (isInitialized) return;
    isInitialized = true;

    bindDelegatedControls();

    const savedTheme = localStorage.getItem('mw3d_theme') || 'dark';
    applyTheme(savedTheme);

    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }

    const cfg = window.MoneyWiseAPI?.getStoredConfig?.() || {};
    if (!cfg.baseUrl || !cfg.token) {
      window.location.href = 'index.html?setup=1';
      return;
    }

    // Safety timer so splash never traps the user on slow/offline networks
    const splashSafetyTimer = setTimeout(() => setSplashState(false), 6000);

    const hasCachedSnapshot = Boolean(
      window.MoneyWiseDB?.state?.meta?.hasHydratedCache &&
      window.MoneyWiseDB?.state?.dashboard
    );

    if (hasCachedSnapshot) {
      // Cached snapshot exists: render immediately, dismiss splash, and avoid redundant network calls
      applyTheme(window.MoneyWiseDB.state?.settings?.theme || savedTheme);
      setConnectionIndicator(true, 'Loaded from Cache');
      if (typeof window.MoneyWiseDashboard?.renderFromState === 'function') {
        await window.MoneyWiseDashboard.renderFromState();
      }
      clearTimeout(splashSafetyTimer);
      setSplashState(false);
      return;
    }

    // First launch with empty cache: keep splash + YouTube shimmer skeletons visible until data arrives
    setSplashState(true, 'Syncing your MoneyWise Vault...');
    window.MoneyWiseDashboard?.setSkeletonState?.(true);

    try {
      const data = await window.MoneyWiseDB.bootstrap(true);
      applyTheme(window.MoneyWiseDB.state?.settings?.theme || savedTheme);

      if (data && data._fromOfflineCache) {
        setConnectionIndicator(false, 'Offline • Cached Snapshot');
        showToast('Offline mode — showing saved data.', 'info');
      } else {
        setConnectionIndicator(true, 'Google Sheets Connected');
      }

      if (typeof window.MoneyWiseDashboard?.renderFromState === 'function') {
        await window.MoneyWiseDashboard.renderFromState();
      }
    } catch (err) {
      window.MoneyWiseDashboard?.setSkeletonState?.(false);
      setConnectionIndicator(false, 'Connection Error');
      showToast(err.message || 'Unable to load initial data.', 'error');
    } finally {
      clearTimeout(splashSafetyTimer);
      setSplashState(false);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }

  window.MoneyWiseApp = {
    navigateTo,
    onSectionActivate,
    formatCurrency,
    formatDateDisplay,
    escapeHtml,
    showToast,
    applyTheme,
    setConnectionIndicator,
    setSplashState,
    openQuickTxnModal,
    closeQuickTxnModal,
    populateQuickCategorySelect
  };
})(window);