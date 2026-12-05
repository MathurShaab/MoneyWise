/**
 * MoneyWise 3D — Client State & TTL Cache Manager
 * Caches non-sensitive aggregated responses and coordinates cross-module refreshes.
 */
(function (window) {
  'use strict';

  const CACHE_TTL_MS = 45000; // 45s TTL for non-sensitive computed aggregations
  const cacheStore = new Map();

  const state = {
    settings: {
      app_name: 'MoneyWise 3D',
      currency_code: 'INR',
      currency_symbol: '₹',
      date_format: 'DD-MM-YYYY',
      theme: localStorage.getItem('mw3d_theme') || 'dark',
      default_period: 'current_month',
      budget_warning_threshold: '80'
    },
    categories: [],
    dashboard: null,
    budgets: null,
    goals: null,
    transactions: [],
    activePeriod: {
      period: 'current_month',
      year: new Date().getFullYear(),
      month: new Date().getMonth() + 1,
      startDate: '',
      endDate: ''
    }
  };

  function setCache(key, data) {
    cacheStore.set(key, {
      data,
      expiresAt: Date.now() + CACHE_TTL_MS
    });
  }

  function getCache(key) {
    const entry = cacheStore.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      cacheStore.delete(key);
      return null;
    }
    return entry.data;
  }

  function invalidateCache(prefix) {
    if (!prefix) {
      cacheStore.clear();
      return;
    }
    for (const key of cacheStore.keys()) {
      if (key.startsWith(prefix)) cacheStore.delete(key);
    }
  }

  async function bootstrap(forceRefresh = false) {
    const cacheKey = `bootstrap::${JSON.stringify(state.activePeriod)}`;
    if (!forceRefresh) {
      const cached = getCache(cacheKey);
      if (cached) {
        applyBootstrapPayload(cached);
        return cached;
      }
    }

    const res = await window.MoneyWiseAPI.call('getBootstrapData', {
      period: state.activePeriod.period,
      year: state.activePeriod.year,
      month: state.activePeriod.month,
      startDate: state.activePeriod.startDate,
      endDate: state.activePeriod.endDate
    });

    setCache(cacheKey, res.data);
    applyBootstrapPayload(res.data);
    return res.data;
  }

  function applyBootstrapPayload(data) {
    if (!data) return;
    if (data.settings) state.settings = { ...state.settings, ...data.settings };
    if (Array.isArray(data.categories)) state.categories = data.categories;
    if (data.dashboard) state.dashboard = data.dashboard;
    if (data.budgets) state.budgets = data.budgets;
    if (data.goals) state.goals = data.goals;
  }

  async function refreshDashboard(forceRefresh = true) {
    const key = `dashboard::${JSON.stringify(state.activePeriod)}`;
    if (!forceRefresh) {
      const cached = getCache(key);
      if (cached) {
        state.dashboard = cached;
        return cached;
      }
    }

    const res = await window.MoneyWiseAPI.call('getDashboardData', {
      period: state.activePeriod.period,
      year: state.activePeriod.year,
      month: state.activePeriod.month,
      startDate: state.activePeriod.startDate,
      endDate: state.activePeriod.endDate
    }, { dedupe: false });

    state.dashboard = res.data;
    setCache(key, res.data);
    return res.data;
  }

  function setPeriod(periodConfig) {
    state.activePeriod = { ...state.activePeriod, ...periodConfig };
  }

  function getState() {
    return state;
  }

  window.MoneyWiseDB = {
    state,
    getState,
    setPeriod,
    bootstrap,
    refreshDashboard,
    invalidateCache
  };
})(window);