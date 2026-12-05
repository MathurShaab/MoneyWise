    /**
    * MoneyWise 3D - Budgets & Utilization Engine
    * File: Budgets.gs
    */

    /**
    * Retrieves budgets optionally filtered by Month and Year.
    */
    function getBudgets(filters) {
    const f = filters || {};
    let budgets = readAllRecords('Budgets').map(function (b) {
        delete b._rowIndex;
        b.Month = parseInt(b.Month, 10);
        b.Year = parseInt(b.Year, 10);
        b.Budget_Amount = Number(b.Budget_Amount) || 0;
        return b;
    });

    if (f.month) {
        const m = parseInt(f.month, 10);
        budgets = budgets.filter(function (b) { return b.Month === m; });
    }
    if (f.year) {
        const y = parseInt(f.year, 10);
        budgets = budgets.filter(function (b) { return b.Year === y; });
    }
    return budgets;
    }

    /**
    * Adds a new budget (or prevents duplicate Month + Year + Category entries).
    */
    function addBudget(payload) {
    return withScriptLock(function () {
        const month = parseInt(payload.Month, 10);
        const year = parseInt(payload.Year, 10);
        const category = sanitizeString(payload.Category, 60);
        const amount = parseAmount(payload.Budget_Amount, false);

        if (!month || month < 1 || month > 12) throw new Error('Month must be between 1 and 12.');
        if (!year || year < 2000 || year > 2100) throw new Error('Valid Year is required.');
        if (!category) throw new Error('Budget Category is required (use "TOTAL" for overall monthly budget).');

        const existing = readAllRecords('Budgets');
        const dup = existing.find(function (b) {
        return parseInt(b.Month, 10) === month &&
                parseInt(b.Year, 10) === year &&
                String(b.Category).toLowerCase() === category.toLowerCase();
        });

        if (dup) {
        throw new Error(`A budget for '${category}' in ${month}/${year} already exists. Edit the existing budget instead.`);
        }

        const sheet = getValidatedSheet('Budgets');
        const id = generateUniqueId('BDG');
        const now = getNowIso();

        sheet.appendRow([id, month, year, category, amount, now, now]);
        const lastRow = sheet.getLastRow();
        sheet.getRange(lastRow, 5).setNumberFormat('#,##0.00');

        return {
        Budget_ID: id,
        Month: month,
        Year: year,
        Category: category,
        Budget_Amount: amount,
        Created_At: now,
        Updated_At: now
        };
    });
    }

    /**
    * Updates an existing budget by Budget_ID.
    */
    function updateBudget(payload) {
    return withScriptLock(function () {
        const id = sanitizeString(payload.Budget_ID, 50);
        if (!id) throw new Error('Budget_ID is required.');

        const sheet = getValidatedSheet('Budgets');
        const records = readAllRecords('Budgets');
        const target = records.find(function (b) { return b.Budget_ID === id; });
        if (!target) throw new Error(`Budget not found: ${id}`);

        const month = payload.Month ? parseInt(payload.Month, 10) : parseInt(target.Month, 10);
        const year = payload.Year ? parseInt(payload.Year, 10) : parseInt(target.Year, 10);
        const category = payload.Category ? sanitizeString(payload.Category, 60) : target.Category;
        const amount = payload.Budget_Amount !== undefined
        ? parseAmount(payload.Budget_Amount, false)
        : Number(target.Budget_Amount);
        const now = getNowIso();

        sheet.getRange(target._rowIndex, 1, 1, SHEET_SCHEMAS.Budgets.length).setValues([[
        id, month, year, category, amount, target.Created_At || now, now
        ]]);
        sheet.getRange(target._rowIndex, 5).setNumberFormat('#,##0.00');

        return {
        Budget_ID: id,
        Month: month,
        Year: year,
        Category: category,
        Budget_Amount: amount,
        Created_At: target.Created_At || now,
        Updated_At: now
        };
    });
    }

    /**
    * Deletes a budget by Budget_ID.
    */
    function deleteBudget(budgetId) {
    return withScriptLock(function () {
        const id = sanitizeString(budgetId, 50);
        if (!id) throw new Error('Budget_ID is required.');

        const sheet = getValidatedSheet('Budgets');
        const records = readAllRecords('Budgets');
        const target = records.find(function (b) { return b.Budget_ID === id; });
        if (!target) throw new Error(`Budget not found: ${id}`);

        sheet.deleteRow(target._rowIndex);
        return { deletedId: id };
    });
    }

    /**
    * Calculates budget utilization against actual Expense transactions for a given Month/Year.
    */
    function getBudgetProgress(filters) {
    const f = filters || {};
    const now = new Date();
    const month = parseInt(f.month, 10) || parseInt(Utilities.formatDate(now, APP_TIMEZONE, 'MM'), 10);
    const year = parseInt(f.year, 10) || parseInt(Utilities.formatDate(now, APP_TIMEZONE, 'yyyy'), 10);

    const budgets = getBudgets({ month: month, year: year });
    const bounds = resolvePeriodBounds({ period: 'custom_month', month: month, year: year });
    const txns = getTransactions().filter(function (t) {
        return t.Type === 'Expense' && t.Date >= bounds.startDate && t.Date <= bounds.endDate;
    });

    const spentByCategory = {};
    let totalSpent = 0;

    txns.forEach(function (t) {
        spentByCategory[t.Category] = (spentByCategory[t.Category] || 0) + t.Amount;
        totalSpent += t.Amount;
    });

    const settings = getSettings();
    const warningThreshold = parseFloat(settings.budget_warning_threshold) || 80;

    const items = budgets.map(function (b) {
        const isOverall = String(b.Category).toUpperCase() === 'TOTAL' || String(b.Category).toLowerCase() === 'overall monthly';
        const spent = Math.round((isOverall ? totalSpent : (spentByCategory[b.Category] || 0)) * 100) / 100;
        const remaining = Math.round((b.Budget_Amount - spent) * 100) / 100;
        const percentage = b.Budget_Amount > 0
        ? Math.round((spent / b.Budget_Amount) * 10000) / 100
        : 0;

        let status = 'within_budget'; // Green
        if (percentage > 100) {
        status = 'exceeded'; // Red
        } else if (percentage >= warningThreshold) {
        status = 'approaching_limit'; // Yellow
        }

        return {
        Budget_ID: b.Budget_ID,
        Month: b.Month,
        Year: b.Year,
        Category: b.Category,
        isOverall: isOverall,
        budgetAmount: b.Budget_Amount,
        spentAmount: spent,
        remainingAmount: remaining,
        utilizationPct: percentage,
        status: status
        };
    });

    // Aggregate summary of category budgets (excluding TOTAL row to avoid double-counting)
    const categoryItems = items.filter(function (i) { return !i.isOverall; });
    const totalAllocated = categoryItems.reduce(function (sum, i) { return sum + i.budgetAmount; }, 0);
    const totalCategorySpent = categoryItems.reduce(function (sum, i) { return sum + i.spentAmount; }, 0);

    return {
        month: month,
        year: year,
        warningThreshold: warningThreshold,
        summary: {
        totalAllocated: Math.round(totalAllocated * 100) / 100,
        totalSpentInBudgetedCategories: Math.round(totalCategorySpent * 100) / 100,
        totalOverallSpent: Math.round(totalSpent * 100) / 100,
        exceededCount: items.filter(function (i) { return i.status === 'exceeded'; }).length,
        warningCount: items.filter(function (i) { return i.status === 'approaching_limit'; }).length
        },
        budgets: items
    };
    }