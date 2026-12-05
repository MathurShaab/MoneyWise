/**
 * MoneyWise 3D - Google Sheets Database Engine
 * File: Database.gs
 */

const DB_NAME = 'MoneyWise_Database';

const SHEET_SCHEMAS = {
  Transactions: [
    'Transaction_ID', 'Date', 'Title', 'Type', 'Category',
    'Amount', 'Payment_Method', 'Description', 'Created_At', 'Updated_At'
  ],
  Categories: [
    'Category_ID', 'Category_Name', 'Category_Type', 'Icon', 'Color', 'Status'
  ],
  Budgets: [
    'Budget_ID', 'Month', 'Year', 'Category', 'Budget_Amount', 'Created_At', 'Updated_At'
  ],
  Savings_Goals: [
    'Goal_ID', 'Goal_Name', 'Target_Amount', 'Current_Amount',
    'Start_Date', 'Target_Date', 'Category', 'Status', 'Description',
    'Created_At', 'Updated_At'
  ],
  Goal_Contributions: [
    'Contribution_ID', 'Goal_ID', 'Date', 'Amount', 'Description', 'Created_At'
  ],
  Settings: [
    'Setting_Key', 'Setting_Value'
  ]
};

const DEFAULT_CATEGORIES = [
  // Expense Categories
  { name: 'Food', type: 'Expense', icon: 'utensils', color: '#8b5cf6' },
  { name: 'Groceries', type: 'Expense', icon: 'shopping-cart', color: '#10b981' },
  { name: 'Travel', type: 'Expense', icon: 'plane', color: '#06b6d4' },
  { name: 'Fuel', type: 'Expense', icon: 'fuel', color: '#f59e0b' },
  { name: 'Shopping', type: 'Expense', icon: 'shopping-bag', color: '#ec4899' },
  { name: 'Rent', type: 'Expense', icon: 'home', color: '#6366f1' },
  { name: 'Bills', type: 'Expense', icon: 'file-text', color: '#f97316' },
  { name: 'Utilities', type: 'Expense', icon: 'zap', color: '#eab308' },
  { name: 'Health', type: 'Expense', icon: 'heart-pulse', color: '#ef4444' },
  { name: 'Education', type: 'Expense', icon: 'graduation-cap', color: '#3b82f6' },
  { name: 'Entertainment', type: 'Expense', icon: 'film', color: '#a855f7' },
  { name: 'Subscriptions', type: 'Expense', icon: 'repeat', color: '#14b8a6' },
  { name: 'EMI', type: 'Expense', icon: 'credit-card', color: '#f43f5e' },
  { name: 'Personal Care', type: 'Expense', icon: 'sparkles', color: '#d946ef' },
  { name: 'Gifts', type: 'Expense', icon: 'gift', color: '#fb7185' },
  { name: 'Others', type: 'Expense', icon: 'more-horizontal', color: '#64748b' },
  // Income Categories
  { name: 'Salary', type: 'Income', icon: 'briefcase', color: '#10b981' },
  { name: 'Freelance', type: 'Income', icon: 'laptop', color: '#06b6d4' },
  { name: 'Business', type: 'Income', icon: 'building-2', color: '#8b5cf6' },
  { name: 'Investment Returns', type: 'Income', icon: 'trending-up', color: '#3b82f6' },
  { name: 'Bonus', type: 'Income', icon: 'award', color: '#f59e0b' },
  { name: 'Other Income', type: 'Income', icon: 'plus-circle', color: '#6366f1' }
];

const DEFAULT_SETTINGS = [
  ['app_name', 'MoneyWise 3D'],
  ['currency_code', 'INR'],
  ['currency_symbol', '₹'],
  ['date_format', 'DD-MM-YYYY'],
  ['theme', 'dark'],
  ['default_period', 'current_month'],
  ['budget_warning_threshold', '80']
];

/**
 * Retrieves the MoneyWise_Database Spreadsheet instance via Script Properties,
 * or locates/creates it automatically if not yet linked.
 */
function getDatabaseSpreadsheet() {
  const props = PropertiesService.getScriptProperties();
  const spreadsheetId = props.getProperty('SPREADSHEET_ID');

  if (spreadsheetId) {
    try {
      return SpreadsheetApp.openById(spreadsheetId);
    } catch (e) {
      throw new Error('Configured SPREADSHEET_ID could not be opened. Verify permissions or update Script Properties.');
    }
  }

  // Fallback search by exact name in user's Drive
  const files = DriveApp.getFilesByName(DB_NAME);
  if (files.hasNext()) {
    const file = files.next();
    props.setProperty('SPREADSHEET_ID', file.getId());
    return SpreadsheetApp.openById(file.getId());
  }

  // Auto-create database spreadsheet if none exists
  const ss = SpreadsheetApp.create(DB_NAME);
  props.setProperty('SPREADSHEET_ID', ss.getId());
  return ss;
}

/**
 * Non-destructively initializes all required sheets, headers, default categories,
 * and default settings. Never overwrites existing records.
 */
function initializeDatabase() {
  return withScriptLock(function () {
    const ss = getDatabaseSpreadsheet();
    const sheetNames = Object.keys(SHEET_SCHEMAS);
    const summary = {
      spreadsheetName: ss.getName(),
      spreadsheetUrl: ss.getUrl(),
      initializedSheets: [],
      seededCategories: 0,
      seededSettings: 0
    };

    sheetNames.forEach(function (name) {
      const headers = SHEET_SCHEMAS[name];
      let sheet = ss.getSheetByName(name);

      if (!sheet) {
        sheet = ss.insertSheet(name);
        sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
        sheet.getRange(1, 1, 1, headers.length)
          .setFontWeight('bold')
          .setBackground('#1e1b4b')
          .setFontColor('#ffffff');
        sheet.setFrozenRows(1);
        summary.initializedSheets.push(name);
      } else if (sheet.getLastRow() === 0) {
        sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
        sheet.getRange(1, 1, 1, headers.length)
          .setFontWeight('bold')
          .setBackground('#1e1b4b')
          .setFontColor('#ffffff');
        sheet.setFrozenRows(1);
        summary.initializedSheets.push(name);
      }
    });

    // Remove default "Sheet1" if empty and other sheets exist
    const defaultSheet = ss.getSheetByName('Sheet1');
    if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
      ss.deleteSheet(defaultSheet);
    }

    // Seed Categories only if Categories sheet has only the header row
    const catSheet = ss.getSheetByName('Categories');
    if (catSheet.getLastRow() <= 1) {
      const catRows = DEFAULT_CATEGORIES.map(function (c) {
        return [
          generateUniqueId('CAT'),
          c.name,
          c.type,
          c.icon,
          c.color,
          'Active'
        ];
      });
      if (catRows.length > 0) {
        catSheet.getRange(2, 1, catRows.length, SHEET_SCHEMAS.Categories.length).setValues(catRows);
        summary.seededCategories = catRows.length;
      }
    }

    // Seed Settings only if Settings sheet has only the header row
    const settingsSheet = ss.getSheetByName('Settings');
    if (settingsSheet.getLastRow() <= 1) {
      settingsSheet.getRange(2, 1, DEFAULT_SETTINGS.length, 2).setValues(DEFAULT_SETTINGS);
      summary.seededSettings = DEFAULT_SETTINGS.length;
    }

    // Enforce consistent formatting on Transactions & Goals sheets
    const txnSheet = ss.getSheetByName('Transactions');
    txnSheet.getRange('B2:B').setNumberFormat('yyyy-mm-dd');
    txnSheet.getRange('F2:F').setNumberFormat('#,##0.00');

    const goalSheet = ss.getSheetByName('Savings_Goals');
    goalSheet.getRange('C2:D').setNumberFormat('#,##0.00');
    goalSheet.getRange('E2:F').setNumberFormat('yyyy-mm-dd');

    const contribSheet = ss.getSheetByName('Goal_Contributions');
    contribSheet.getRange('C2:C').setNumberFormat('yyyy-mm-dd');
    contribSheet.getRange('D2:D').setNumberFormat('#,##0.00');

    return summary;
  });
}

/**
 * Ensures a sheet exists and returns it; auto-initializes schema if missing.
 */
function getValidatedSheet(sheetName) {
  if (!SHEET_SCHEMAS[sheetName]) {
    throw new Error(`Access denied: Invalid worksheet '${sheetName}'.`);
  }
  const ss = getDatabaseSpreadsheet();
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() === 0) {
    initializeDatabase();
    sheet = ss.getSheetByName(sheetName);
  }
  return sheet;
}

/**
 * Reads all rows from a validated worksheet and maps them to objects keyed by schema headers.
 * Safely handles empty sheets (returns []).
 */
function readAllRecords(sheetName) {
  const sheet = getValidatedSheet(sheetName);
  const lastRow = sheet.getLastRow();
  const headers = SHEET_SCHEMAS[sheetName];

  if (lastRow <= 1) {
    return [];
  }

  const rawValues = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  const records = [];

  for (let i = 0; i < rawValues.length; i++) {
    const row = rawValues[i];
    // Skip completely blank rows
    if (row.every(function (cell) { return cell === '' || cell === null; })) {
      continue;
    }
    const obj = { _rowIndex: i + 2 };
    for (let j = 0; j < headers.length; j++) {
      const key = headers[j];
      let val = row[j];
      if (val instanceof Date) {
        if (key === 'Date' || key === 'Start_Date' || key === 'Target_Date') {
          val = Utilities.formatDate(val, APP_TIMEZONE, 'yyyy-MM-dd');
        } else {
          val = val.toISOString();
        }
      }
      obj[key] = val;
    }
    records.push(obj);
  }
  return records;
}

/**
 * Retrieves all categories (optionally filtered by status).
 */
function getCategories(includeInactive) {
  const all = readAllRecords('Categories').map(function (r) {
    delete r._rowIndex;
    return r;
  });
  if (includeInactive) return all;
  return all.filter(function (c) { return c.Status === 'Active'; });
}

/**
 * Adds a new custom category.
 */
function addCategory(payload) {
  return withScriptLock(function () {
    const name = sanitizeString(payload.Category_Name, 60);
    const type = sanitizeString(payload.Category_Type, 20);
    const icon = sanitizeString(payload.Icon || 'tag', 40);
    const color = sanitizeString(payload.Color || '#8b5cf6', 20);

    if (!name) throw new Error('Category name is required.');
    if (type !== 'Income' && type !== 'Expense') {
      throw new Error('Category type must be Income or Expense.');
    }

    const existing = readAllRecords('Categories');
    const duplicate = existing.some(function (c) {
      return c.Category_Name.toLowerCase() === name.toLowerCase() && c.Category_Type === type;
    });
    if (duplicate) {
      throw new Error(`Category '${name}' already exists under ${type}.`);
    }

    const sheet = getValidatedSheet('Categories');
    const id = generateUniqueId('CAT');
    const row = [id, name, type, icon, color, 'Active'];
    sheet.appendRow(row);

    return {
      Category_ID: id,
      Category_Name: name,
      Category_Type: type,
      Icon: icon,
      Color: color,
      Status: 'Active'
    };
  });
}

/**
 * Updates category status or appearance.
 */
function updateCategory(payload) {
  return withScriptLock(function () {
    const id = sanitizeString(payload.Category_ID, 40);
    if (!id) throw new Error('Category_ID is required.');

    const sheet = getValidatedSheet('Categories');
    const records = readAllRecords('Categories');
    const target = records.find(function (r) { return r.Category_ID === id; });
    if (!target) throw new Error(`Category not found: ${id}`);

    const name = payload.Category_Name ? sanitizeString(payload.Category_Name, 60) : target.Category_Name;
    const type = payload.Category_Type ? sanitizeString(payload.Category_Type, 20) : target.Category_Type;
    const icon = payload.Icon ? sanitizeString(payload.Icon, 40) : target.Icon;
    const color = payload.Color ? sanitizeString(payload.Color, 20) : target.Color;
    const status = payload.Status ? sanitizeString(payload.Status, 20) : target.Status;

    sheet.getRange(target._rowIndex, 1, 1, 6).setValues([[id, name, type, icon, color, status]]);
    return { Category_ID: id, Category_Name: name, Category_Type: type, Icon: icon, Color: color, Status: status };
  });
}

/**
 * Retrieves all key-value settings as an object.
 */
function getSettings() {
  const rows = readAllRecords('Settings');
  const map = {};
  rows.forEach(function (r) {
    if (r.Setting_Key) {
      map[r.Setting_Key] = String(r.Setting_Value);
    }
  });
  return map;
}

/**
 * Batch updates settings in the Settings worksheet.
 */
function updateSettings(updates) {
  return withScriptLock(function () {
    if (!updates || typeof updates !== 'object') {
      throw new Error('Invalid settings payload.');
    }
    const sheet = getValidatedSheet('Settings');
    const records = readAllRecords('Settings');
    const indexByKey = {};
    records.forEach(function (r) {
      indexByKey[r.Setting_Key] = r._rowIndex;
    });

    Object.keys(updates).forEach(function (key) {
      const cleanKey = sanitizeString(key, 60);
      const cleanVal = sanitizeString(updates[key], 250);
      if (!cleanKey) return;

      if (indexByKey[cleanKey]) {
        sheet.getRange(indexByKey[cleanKey], 2).setValue(cleanVal);
      } else {
        sheet.appendRow([cleanKey, cleanVal]);
      }
    });

    return getSettings();
  });
}