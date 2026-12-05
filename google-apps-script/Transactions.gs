/**
 * MoneyWise 3D - Transactions CRUD & Query Engine
 * File: Transactions.gs
 */

const VALID_PAYMENT_METHODS = [
  'Cash', 'UPI', 'Credit Card', 'Debit Card', 'Bank Transfer', 'Other'
];

/**
 * Validates transaction payload fields.
 */
function validateTransactionInput(data) {
  const title = sanitizeString(data.Title, 140);
  if (!title) throw new Error('Transaction Title is required.');

  const type = sanitizeString(data.Type, 20);
  if (type !== 'Income' && type !== 'Expense') {
    throw new Error('Transaction Type must be either "Income" or "Expense".');
  }

  const category = sanitizeString(data.Category, 60);
  if (!category) throw new Error('Category is required.');

  const amount = parseAmount(data.Amount, false);
  const dateStr = normalizeDateString(data.Date);

  const paymentMethod = sanitizeString(data.Payment_Method || 'UPI', 40);
  if (VALID_PAYMENT_METHODS.indexOf(paymentMethod) === -1) {
    throw new Error(`Invalid Payment Method. Allowed: ${VALID_PAYMENT_METHODS.join(', ')}`);
  }

  const description = sanitizeString(data.Description || '', 500);

  return {
    Date: dateStr,
    Title: title,
    Type: type,
    Category: category,
    Amount: amount,
    Payment_Method: paymentMethod,
    Description: description
  };
}

/**
 * Returns all transactions sorted newest-first (stripping internal _rowIndex).
 */
function getTransactions() {
  const records = readAllRecords('Transactions');
  return records
    .map(function (r) {
      delete r._rowIndex;
      r.Amount = Number(r.Amount) || 0;
      return r;
    })
    .sort(function (a, b) {
      if (a.Date !== b.Date) return b.Date.localeCompare(a.Date);
      return String(b.Created_At).localeCompare(String(a.Created_At));
    });
}

/**
 * Retrieves a single transaction by Transaction_ID.
 */
function getTransactionById(transactionId) {
  const id = sanitizeString(transactionId, 50);
  if (!id) throw new Error('Transaction_ID is required.');

  const all = getTransactions();
  const match = all.find(function (t) { return t.Transaction_ID === id; });
  if (!match) throw new Error(`Transaction not found: ${id}`);
  return match;
}

/**
 * Creates a new transaction record with duplicate-request protection.
 */
function addTransaction(payload) {
  return withScriptLock(function () {
    const clean = validateTransactionInput(payload);
    const sheet = getValidatedSheet('Transactions');

    // Duplicate request guard using optional client Request_ID via CacheService
    if (payload.Request_ID) {
      const cache = CacheService.getScriptCache();
      const cacheKey = 'REQ_' + sanitizeString(payload.Request_ID, 64);
      const cached = cache.get(cacheKey);
      if (cached) {
        return JSON.parse(cached);
      }
    }

    const now = getNowIso();
    const id = generateUniqueId('TXN');
    const row = [
      id,
      clean.Date,
      clean.Title,
      clean.Type,
      clean.Category,
      clean.Amount,
      clean.Payment_Method,
      clean.Description,
      now,
      now
    ];

    sheet.appendRow(row);
    const lastRow = sheet.getLastRow();
    sheet.getRange(lastRow, 2).setNumberFormat('yyyy-mm-dd');
    sheet.getRange(lastRow, 6).setNumberFormat('#,##0.00');

    const createdRecord = {
      Transaction_ID: id,
      Date: clean.Date,
      Title: clean.Title,
      Type: clean.Type,
      Category: clean.Category,
      Amount: clean.Amount,
      Payment_Method: clean.Payment_Method,
      Description: clean.Description,
      Created_At: now,
      Updated_At: now
    };

    if (payload.Request_ID) {
      const cache = CacheService.getScriptCache();
      cache.put('REQ_' + sanitizeString(payload.Request_ID, 64), JSON.stringify(createdRecord), 300);
    }

    return createdRecord;
  });
}

/**
 * Updates an existing transaction matched strictly by Transaction_ID.
 * Preserves Created_At and updates Updated_At.
 */
function updateTransaction(payload) {
  return withScriptLock(function () {
    const id = sanitizeString(payload.Transaction_ID, 50);
    if (!id) throw new Error('Transaction_ID is required for update.');

    const clean = validateTransactionInput(payload);
    const sheet = getValidatedSheet('Transactions');
    const records = readAllRecords('Transactions');
    const target = records.find(function (r) { return r.Transaction_ID === id; });

    if (!target) {
      throw new Error(`Cannot update: Transaction_ID '${id}' does not exist.`);
    }

    const now = getNowIso();
    const updatedRow = [
      id,
      clean.Date,
      clean.Title,
      clean.Type,
      clean.Category,
      clean.Amount,
      clean.Payment_Method,
      clean.Description,
      target.Created_At || now,
      now
    ];

    sheet.getRange(target._rowIndex, 1, 1, SHEET_SCHEMAS.Transactions.length).setValues([updatedRow]);
    sheet.getRange(target._rowIndex, 2).setNumberFormat('yyyy-mm-dd');
    sheet.getRange(target._rowIndex, 6).setNumberFormat('#,##0.00');

    return {
      Transaction_ID: id,
      Date: clean.Date,
      Title: clean.Title,
      Type: clean.Type,
      Category: clean.Category,
      Amount: clean.Amount,
      Payment_Method: clean.Payment_Method,
      Description: clean.Description,
      Created_At: target.Created_At || now,
      Updated_At: now
    };
  });
}

/**
 * Deletes a transaction by dynamically locating its row via Transaction_ID.
 * Never deletes by hardcoded row index.
 */
function deleteTransaction(transactionId) {
  return withScriptLock(function () {
    const id = sanitizeString(transactionId, 50);
    if (!id) throw new Error('Transaction_ID is required for deletion.');

    const sheet = getValidatedSheet('Transactions');
    const records = readAllRecords('Transactions');
    const target = records.find(function (r) { return r.Transaction_ID === id; });

    if (!target) {
      throw new Error(`Cannot delete: Transaction_ID '${id}' was not found.`);
    }

    sheet.deleteRow(target._rowIndex);
    return { deletedId: id };
  });
}

/**
 * Server-side filtering, searching, sorting, and pagination for transactions.
 */
function filterTransactions(filters) {
  const f = filters || {};
  let list = getTransactions();

  // Search query across Title, Category, Description, Payment_Method, Transaction_ID
  if (f.search) {
    const q = String(f.search).trim().toLowerCase();
    list = list.filter(function (t) {
      return (
        String(t.Title).toLowerCase().indexOf(q) !== -1 ||
        String(t.Category).toLowerCase().indexOf(q) !== -1 ||
        String(t.Description).toLowerCase().indexOf(q) !== -1 ||
        String(t.Payment_Method).toLowerCase().indexOf(q) !== -1 ||
        String(t.Transaction_ID).toLowerCase().indexOf(q) !== -1
      );
    });
  }

  // Type filter: Income | Expense
  if (f.type && f.type !== 'ALL') {
    list = list.filter(function (t) { return t.Type === f.type; });
  }

  // Category filter
  if (f.category && f.category !== 'ALL') {
    list = list.filter(function (t) { return t.Category === f.category; });
  }

  // Payment method filter
  if (f.paymentMethod && f.paymentMethod !== 'ALL') {
    list = list.filter(function (t) { return t.Payment_Method === f.paymentMethod; });
  }

  // Inclusive date range filter (YYYY-MM-DD)
  if (f.startDate) {
    const start = normalizeDateString(f.startDate);
    list = list.filter(function (t) { return t.Date >= start; });
  }
  if (f.endDate) {
    const end = normalizeDateString(f.endDate);
    list = list.filter(function (t) { return t.Date <= end; });
  }

  // Sorting
  const sortBy = f.sortBy || 'date_desc';
  list.sort(function (a, b) {
    switch (sortBy) {
      case 'date_asc':
        return a.Date.localeCompare(b.Date);
      case 'amount_desc':
        return b.Amount - a.Amount;
      case 'amount_asc':
        return a.Amount - b.Amount;
      case 'date_desc':
      default:
        if (a.Date !== b.Date) return b.Date.localeCompare(a.Date);
        return String(b.Created_At).localeCompare(String(a.Created_At));
    }
  });

  const totalCount = list.length;
  const page = Math.max(1, parseInt(f.page, 10) || 1);
  const pageSize = Math.min(200, Math.max(1, parseInt(f.pageSize, 10) || 15));
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * pageSize;

  return {
    items: list.slice(offset, offset + pageSize),
    pagination: {
      page: safePage,
      pageSize: pageSize,
      totalCount: totalCount,
      totalPages: totalPages
    }
  };
}