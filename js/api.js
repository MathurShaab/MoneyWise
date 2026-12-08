/**
 * MoneyWise 3D — Google Apps Script Web App API Client
 * Features: Pre-set default credentials, persistent token storage, request deduplication,
 *           fetch timeout, exponential retry, and error normalization.
 */
(function (window) {
  'use strict';

  // Pre-set production/default credentials for seamless end-user auto-connection
  const DEFAULT_CONFIG = {
    baseUrl: 'https://script.google.com/macros/s/AKfycbwi5Qz0NucdJJSN2QPReVDGtS10NRuS2itBjDpiH5zWc1OkEQKHSvwND_6q6vVzNC9IZg/exec',
    token: 'jmaathi07u10r@n@high@2025@court',
    autoConnect: true
  };

  const STORAGE_KEYS = {
    URL: 'mw3d_gas_url',
    TOKEN: 'mw3d_gas_token'
  };

  const inflightRequests = new Map();

  function hasValidDefaultConfig() {
    const url = String(DEFAULT_CONFIG.baseUrl || '').trim();
    const token = String(DEFAULT_CONFIG.token || '').trim();
    return (
      Boolean(url && token) &&
      !url.includes('YOUR_DEPLOYMENT_ID') &&
      !token.includes('YOUR_ACCESS_TOKEN')
    );
  }

  function getStoredConfig() {
    const localUrl = (localStorage.getItem(STORAGE_KEYS.URL) || '').trim();
    const localToken = (localStorage.getItem(STORAGE_KEYS.TOKEN) || '').trim();
    const sessionUrl = (sessionStorage.getItem(STORAGE_KEYS.URL) || '').trim();
    const sessionToken = (sessionStorage.getItem(STORAGE_KEYS.TOKEN) || '').trim();

    if (localUrl && localToken) {
      return {
        baseUrl: localUrl,
        token: localToken,
        isPersisted: true,
        isDefault: false
      };
    }

    if (sessionUrl && sessionToken) {
      return {
        baseUrl: sessionUrl,
        token: sessionToken,
        isPersisted: false,
        isDefault: false
      };
    }

    // Automatically fall back to pre-set credentials and persist them in localStorage
    if (hasValidDefaultConfig()) {
      const cleanUrl = DEFAULT_CONFIG.baseUrl.trim();
      const cleanToken = DEFAULT_CONFIG.token.trim();
      try {
        localStorage.setItem(STORAGE_KEYS.URL, cleanUrl);
        localStorage.setItem(STORAGE_KEYS.TOKEN, cleanToken);
      } catch (_) {
        // Ignore storage quota / private mode issues
      }
      return {
        baseUrl: cleanUrl,
        token: cleanToken,
        isPersisted: true,
        isDefault: true
      };
    }

    return {
      baseUrl: '',
      token: '',
      isPersisted: false,
      isDefault: false
    };
  }

  function saveConfig(baseUrl, token, persist = true) {
    const cleanUrl = String(baseUrl || '').trim();
    const cleanToken = String(token || '').trim();

    localStorage.removeItem(STORAGE_KEYS.URL);
    localStorage.removeItem(STORAGE_KEYS.TOKEN);
    sessionStorage.removeItem(STORAGE_KEYS.URL);
    sessionStorage.removeItem(STORAGE_KEYS.TOKEN);

    if (persist) {
      localStorage.setItem(STORAGE_KEYS.URL, cleanUrl);
      localStorage.setItem(STORAGE_KEYS.TOKEN, cleanToken);
    } else {
      sessionStorage.setItem(STORAGE_KEYS.URL, cleanUrl);
      sessionStorage.setItem(STORAGE_KEYS.TOKEN, cleanToken);
    }
  }

  function clearConfig() {
    localStorage.removeItem(STORAGE_KEYS.URL);
    localStorage.removeItem(STORAGE_KEYS.TOKEN);
    sessionStorage.removeItem(STORAGE_KEYS.URL);
    sessionStorage.removeItem(STORAGE_KEYS.TOKEN);
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function postWithRetry(url, bodyObj, retries = 2, timeoutMs = 15000) {
    let lastError = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(bodyObj),
          signal: controller ? controller.signal : undefined
        });

        if (timer) clearTimeout(timer);

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: Failed to reach Google Apps Script endpoint.`);
        }

        const json = await response.json();
        if (!json || json.success !== true) {
          throw new Error((json && json.message) || 'Backend returned an unsuccessful response.');
        }

        return json;
      } catch (err) {
        if (timer) clearTimeout(timer);
        lastError = err && err.name === 'AbortError'
          ? new Error('Request timed out while contacting Google Sheets.')
          : err;

        // Do not retry auth errors
        if (lastError && /unauthorized/i.test(lastError.message)) {
          throw lastError;
        }
        if (attempt < retries) {
          await sleep(400 * Math.pow(2, attempt));
        }
      }
    }
    throw lastError || new Error('Network request failed.');
  }

  /**
   * Executes an action against the GAS Web App with deduplication for concurrent identical reads.
   */
  async function call(action, payload = {}, options = {}) {
    const cfg = getStoredConfig();
    if (!cfg.baseUrl || !cfg.token) {
      throw new Error('Backend URL or API Secret Token is not configured.');
    }

    const bodyObj = {
      action,
      token: cfg.token,
      payload: payload || {}
    };

    const dedupeKey = options.dedupe !== false
      ? `${action}::${JSON.stringify(payload || {})}`
      : null;

    if (dedupeKey && inflightRequests.has(dedupeKey)) {
      return inflightRequests.get(dedupeKey);
    }

    const promise = postWithRetry(
      cfg.baseUrl,
      bodyObj,
      options.retries ?? 2,
      options.timeoutMs ?? 15000
    ).finally(() => {
      if (dedupeKey) inflightRequests.delete(dedupeKey);
    });

    if (dedupeKey) {
      inflightRequests.set(dedupeKey, promise);
    }

    return promise;
  }

  window.MoneyWiseAPI = {
    DEFAULT_CONFIG,
    hasValidDefaultConfig,
    getStoredConfig,
    saveConfig,
    clearConfig,
    call
  };
})(window);