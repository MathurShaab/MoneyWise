/**
 * MoneyWise 3D — Google Apps Script Web App API Client
 * Features: Token storage, request deduplication, exponential retry, error normalization.
 */
(function (window) {
  'use strict';

  const STORAGE_KEYS = {
    URL: 'mw3d_gas_url',
    TOKEN: 'mw3d_gas_token'
  };

  const inflightRequests = new Map();

  function getStoredConfig() {
    const localUrl = localStorage.getItem(STORAGE_KEYS.URL) || '';
    const localToken = localStorage.getItem(STORAGE_KEYS.TOKEN) || '';
    const sessionUrl = sessionStorage.getItem(STORAGE_KEYS.URL) || '';
    const sessionToken = sessionStorage.getItem(STORAGE_KEYS.TOKEN) || '';

    return {
      baseUrl: (localUrl || sessionUrl).trim(),
      token: (localToken || sessionToken).trim(),
      isPersisted: Boolean(localUrl && localToken)
    };
  }

  function saveConfig(baseUrl, token, persist) {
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

  async function postWithRetry(url, bodyObj, retries = 2) {
    let lastError = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(bodyObj)
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: Failed to reach Google Apps Script endpoint.`);
        }

        const json = await response.json();
        if (!json || json.success !== true) {
          throw new Error((json && json.message) || 'Backend returned an unsuccessful response.');
        }

        return json;
      } catch (err) {
        lastError = err;
        // Do not retry auth errors
        if (err && /unauthorized/i.test(err.message)) {
          throw err;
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

    const promise = postWithRetry(cfg.baseUrl, bodyObj, options.retries ?? 2).finally(() => {
      if (dedupeKey) inflightRequests.delete(dedupeKey);
    });

    if (dedupeKey) {
      inflightRequests.set(dedupeKey, promise);
    }

    return promise;
  }

  window.MoneyWiseAPI = {
    getStoredConfig,
    saveConfig,
    clearConfig,
    call
  };
})(window);