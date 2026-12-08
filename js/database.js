/**
 * MoneyWise 3D — Client State, Persistent Snapshot & Smart Cache Manager
 */
(function (window) {
  'use strict';

  const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes cache window to avoid repeated network calls
  const SNAPSHOT_STORAGE_KEY = 'mw3d_persistent_snapshot_v2';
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
    },
    meta: {
      hasHydratedCache: false,
      lastSyncedAt: null,
      isOfflineFallback: false
    }
  };

  function getPeriodKey(periodObj = state.activePeriod) {
    return `${periodObj.period || 'current_month'}::${periodObj.year || ''}::${periodObj.month || ''}::${periodObj.startDate || ''}::${periodObj.endDate || ''}`;
  }

  function loadAllSnapshots() {
    try {
      const raw = localStorage.getItem(SNAPSHOT_STORAGE_KEY);
      if (!raw) return { byPeriod: {}, settings: null, categories: null, budgets: null, goals: null, savedAt: null };
      const parsed = JSON.parse(raw);
      return {
        byPeriod: parsed.byPeriod && typeof parsed.byPeriod === 'object' ? parsed.byPeriod : {},
        settings: parsed.settings || null,
        categories: Array.isArray(parsed.categories) ? parsed.categories : null,
        budgets: parsed.budgets || null,
        goals: parsed.goals || null,
        savedAt: parsed.savedAt || null
      };
    } catch (_) {
      return { byPeriod: {}, settings: null, categories: null, budgets: null, goals: null, savedAt: null };
    }
  }

  function persistSnapshot() {
    try {
      const existing = loadAllSnapshots();
      const pKey = getPeriodKey(state.activePeriod);
      if (state.dashboard) {
        existing.byPeriod[pKey] = state.dashboard;
      }
      const payload = {
        savedAt: Date.now(),
        settings: state.settings,
        categories: state.categories,
        budgets: state.budgets,
        goals: state.goals,
        byPeriod: existing.byPeriod
      };
      localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {
      // Ignore storage quota errors
    }
  }

  function hydrateFromSnapshot(targetPeriod = state.activePeriod) {
    const snap = loadAllSnapshots();
    const pKey = getPeriodKey(targetPeriod);
    const periodDash = snap.byPeriod[pKey] || Object.values(snap.byPeriod)[0] || null;

    if (snap.settings) state.settings = { ...state.settings, ...snap.settings };
    if (Array.isArray(snap.categories)) state.categories = snap.categories;
    if (snap.budgets) state.budgets = snap.budgets;
    if (snap.goals) state.goals = snap.goals;
    if (periodDash) state.dashboard = periodDash;

    state.meta.hasHydratedCache = Boolean(state.dashboard || state.categories.length > 0);
    state.meta.lastSyncedAt = snap.savedAt || null;
    return state.meta.hasHydratedCache;
  }

  hydrateFromSnapshot();

  function setCache(key, data) {
    cacheStore.set(key, {
      data,
      expiresAt: Date.now() + CACHE_TTL_MS
    });
  }

  function getCache(key, ignoreExpiry = false) {
    const entry = cacheStore.get(key);
    if (!entry) return null;
    if (!ignoreExpiry && Date.now() > entry.expiresAt) {
      return entry.data; // Still usable as warm cache unless forceRefresh=true
    }
    return entry.data;
  }

  function isCacheFresh(key) {
    const entry = cacheStore.get(key);
    return Boolean(entry && Date.now() <= entry.expiresAt);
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

  function applyBootstrapPayload(data) {
    if (!data) return;
    if (data.settings) state.settings = { ...state.settings, ...data.settings };
    if (Array.isArray(data.categories)) state.categories = data.categories;
    if (data.dashboard) {
      state.dashboard = data.dashboard;
      setCache(`dashboard::${getPeriodKey(state.activePeriod)}`, data.dashboard);
    }
    if (data.budgets) state.budgets = data.budgets;
    if (data.goals) state.goals = data.goals;

    state.meta.hasHydratedCache = true;
    state.meta.lastSyncedAt = Date.now();
    state.meta.isOfflineFallback = false;
    persistSnapshot();
  }

  async function bootstrap(forceRefresh = false) {
    const pKey = getPeriodKey(state.activePeriod);
    const cacheKey = `bootstrap::${pKey}`;

    if (!forceRefresh && isCacheFresh(cacheKey)) {
      const cached = getCache(cacheKey, true);
      if (cached) {
        applyBootstrapPayload(cached);
        return cached;
      }
    }

    // If we already have a persisted snapshot and aren't forcing refresh, use it immediately
    if (!forceRefresh && state.meta.hasHydratedCache && state.dashboard) {
      setCache(cacheKey, {
        settings: state.settings,
        categories: state.categories,
        dashboard: state.dashboard,
        budgets: state.budgets,
        goals: state.goals
      });
      return {
        settings: state.settings,
        categories: state.categories,
        dashboard: state.dashboard,
        budgets: state.budgets,
        goals: state.goals,
        _fromCache: true
      };
    }

    try {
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
    } catch (err) {
      if (state.meta.hasHydratedCache || hydrateFromSnapshot()) {
        state.meta.isOfflineFallback = true;
        return {
          settings: state.settings,
          categories: state.categories,
          dashboard: state.dashboard,
          budgets: state.budgets,
          goals: state.goals,
          _fromOfflineCache: true
        };
      }
      throw err;
    }
  }

  async function refreshDashboard(forceRefresh = false) {
    const pKey = getPeriodKey(state.activePeriod);
    const key = `dashboard::${pKey}`;

    // Check saved snapshot for this period first so switching periods feels instant
    const snap = loadAllSnapshots();
    if (!forceRefresh && snap.byPeriod[pKey] && !cacheStore.has(key)) {
      state.dashboard = snap.byPeriod[pKey];
      setCache(key, snap.byPeriod[pKey]);
      return state.dashboard;
    }

    if (!forceRefresh && isCacheFresh(key)) {
      const cached = getCache(key, true);
      if (cached) {
        state.dashboard = cached;
        return cached;
      }
    }

    try {
      const res = await window.MoneyWiseAPI.call('getDashboardData', {
        period: state.activePeriod.period,
        year: state.activePeriod.year,
        month: state.activePeriod.month,
        startDate: state.activePeriod.startDate,
        endDate: state.activePeriod.endDate
      }, { dedupe: false });

      state.dashboard = res.data;
      state.meta.lastSyncedAt = Date.now();
      state.meta.isOfflineFallback = false;
      setCache(key, res.data);
      persistSnapshot();
      return res.data;
    } catch (err) {
      if (state.dashboard) {
        state.meta.isOfflineFallback = true;
        return state.dashboard;
      }
      throw err;
    }
  }

  function setPeriod(periodConfig) {
    state.activePeriod = { ...state.activePeriod, ...periodConfig };
    const snap = loadAllSnapshots();
    const pKey = getPeriodKey(state.activePeriod);
    if (snap.byPeriod[pKey]) {
      state.dashboard = snap.byPeriod[pKey];
    }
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
    invalidateCache,
    hydrateFromSnapshot,
    persistSnapshot
  };
})(window);