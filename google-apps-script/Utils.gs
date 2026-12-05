/**
 * MoneyWise 3D - Utility, Security & Formatting Layer
 * File: Utils.gs
 */

const APP_TIMEZONE = 'Asia/Kolkata';

/**
 * Standardized JSON response builder for Web App API.
 */
function createApiResponse(success, message, data) {
  const payload = {
    success: Boolean(success),
    message: String(message || ''),
    data: data !== undefined ? data : null,
    timestamp: new Date().toISOString()
  };
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Constant-time string comparison to mitigate timing attacks on token checks.
 */
function secureCompare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

/**
 * Validates incoming API request token against Script Properties.
 */
function authorizeRequest(token) {
  const props = PropertiesService.getScriptProperties();
  const expectedToken = props.getProperty('API_SECRET_TOKEN');

  if (!expectedToken) {
    throw new Error('Server configuration error: API_SECRET_TOKEN is not configured in Script Properties.');
  }
  if (!token || !secureCompare(String(token).trim(), String(expectedToken).trim())) {
    throw new Error('Unauthorized: Invalid or missing API security token.');
  }
  return true;
}

/**
 * Generates collision-resistant unique record IDs with entity prefixes.
 * Example: TXN-20261204-8F3A2C
 */
function generateUniqueId(prefix) {
  const cleanPrefix = String(prefix || 'REC').toUpperCase().replace(/[^A-Z]/g, '');
  const datePart = Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyyMMdd');
  const uuidPart = Utilities.getUuid().replace(/-/g, '').substring(0, 8).toUpperCase();
  return `${cleanPrefix}-${datePart}-${uuidPart}`;
}

/**
 * Sanitizes text input to prevent formula injection (=, +, -, @) and excess whitespace.
 */
function sanitizeString(value, maxLength) {
  if (value === null || value === undefined) return '';
  let str = String(value).trim();
  // Prevent spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  if (maxLength && str.length > maxLength) {
    str = str.substring(0, maxLength);
  }
  return str;
}

/**
 * Parses and validates positive or non-negative numeric currency values.
 */
function parseAmount(value, allowZero) {
  const num = Number(value);
  if (isNaN(num) || !isFinite(num)) {
    throw new Error('Invalid numeric amount provided.');
  }
  const rounded = Math.round(num * 100) / 100;
  if (allowZero ? rounded < 0 : rounded <= 0) {
    throw new Error(allowZero ? 'Amount cannot be negative.' : 'Amount must be greater than zero.');
  }
  return rounded;
}

/**
 * Normalizes any valid date string or Date object into strict YYYY-MM-DD format
 * respecting the configured timezone without UTC off-by-one shifts.
 */
function normalizeDateString(dateInput) {
  if (!dateInput) {
    return Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyy-MM-dd');
  }
  if (dateInput instanceof Date) {
    if (isNaN(dateInput.getTime())) throw new Error('Invalid Date object.');
    return Utilities.formatDate(dateInput, APP_TIMEZONE, 'yyyy-MM-dd');
  }
  const str = String(dateInput).trim();
  // Direct YYYY-MM-DD match
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10);
    const day = parseInt(isoMatch[3], 10);
    const check = new Date(year, month - 1, day);
    if (check.getFullYear() === year && check.getMonth() === month - 1 && check.getDate() === day) {
      return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    }
    throw new Error(`Invalid calendar date: ${str}`);
  }
  const parsed = new Date(str);
  if (isNaN(parsed.getTime())) {
    throw new Error(`Unrecognized date format: ${str}`);
  }
  return Utilities.formatDate(parsed, APP_TIMEZONE, 'yyyy-MM-dd');
}

/**
 * Returns current ISO timestamp string.
 */
function getNowIso() {
  return new Date().toISOString();
}

/**
 * Formats numbers using Indian numbering system (e.g. ₹1,25,000.00) for server reports.
 */
function formatINR(amount) {
  const num = Number(amount) || 0;
  const isNegative = num < 0;
  const absFixed = Math.abs(num).toFixed(2);
  const parts = absFixed.split('.');
  let intPart = parts[0];
  const decPart = parts[1];

  if (intPart.length > 3) {
    const lastThree = intPart.slice(-3);
    const otherDigits = intPart.slice(0, -3);
    intPart = otherDigits.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + lastThree;
  }
  return `${isNegative ? '-' : ''}₹${intPart}.${decPart}`;
}

/**
 * Acquires script lock for safe concurrent writes.
 */
function withScriptLock(callback) {
  const lock = LockService.getScriptLock();
  const acquired = lock.tryLock(15000);
  if (!acquired) {
    throw new Error('System is busy processing another write request. Please retry in a moment.');
  }
  try {
    return callback();
  } finally {
    lock.releaseLock();
  }
}