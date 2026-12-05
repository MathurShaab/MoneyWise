/**
 * MoneyWise 3D - Web App API Entry Points & Action Router
 * File: Code.gs
 */

/**
 * Handles GET requests (health check & read actions via query parameters).
 */
function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    authorizeRequest(params.token);

    const action = params.action || 'ping';
    let payload = {};
    if (params.payload) {
      payload = JSON.parse(params.payload);
    }

    const result = dispatchAction(action, payload);
    return createApiResponse(true, 'Operation completed', result);
  } catch (err) {
    return createApiResponse(false, err.message || 'Unexpected server error', null);
  }
}

/**
 * Handles POST requests from the GitHub Pages frontend.
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      throw new Error('Empty request body.');
    }

    const body = JSON.parse(e.postData.contents);
    authorizeRequest(body.token);

    const action = body.action;
    if (!action) {
      throw new Error('Missing required "action" parameter.');
    }

    const payload = body.payload || {};
    const result = dispatchAction(action, payload);
    return createApiResponse(true, 'Operation completed', result);
  } catch (err) {
    return createApiResponse(false, err.message || 'Unexpected server error', null);
  }
}

/**
 * Central action router mapping API actions to service functions.
 */
function dispatchAction(action, payload) {
  switch (action) {
    // --- System & Database ---
    case 'ping':
      return {
        status: 'connected',
        app: 'MoneyWise 3D',
        serverTime: getNowIso()
      };

    case 'initDatabase':
      return initializeDatabase();

    case 'getBootstrapData': {
      initializeDatabase();
      return {
        settings: getSettings(),
        categories: getCategories(true),
        dashboard: getDashboardData(payload),
        budgets: getBudgetProgress(payload),
        goals: getGoalProgress()
      };
    }

    // --- Categories & Settings ---
    case 'getCategories':
      return getCategories(Boolean(payload.includeInactive));

    case 'addCategory':
      return addCategory(payload);

    case 'updateCategory':
      return updateCategory(payload);

    case 'getSettings':
      return getSettings();

    case 'updateSettings':
      return updateSettings(payload);

    // --- Transactions CRUD ---
    case 'getTransactions':
      return getTransactions();

    case 'getTransactionById':
      return getTransactionById(payload.Transaction_ID);

    case 'addTransaction':
      return addTransaction(payload);

    case 'updateTransaction':
      return updateTransaction(payload);

    case 'deleteTransaction':
      return deleteTransaction(payload.Transaction_ID);

    case 'filterTransactions':
      return filterTransactions(payload);

    // --- Analytics ---
    case 'getDashboardData':
      return getDashboardData(payload);

    case 'getMonthlyAnalytics':
      return getMonthlyAnalytics(payload.year);

    case 'getCategoryAnalytics':
      return getCategoryAnalytics(payload);

    case 'getDailySpending':
      return getDailySpending(payload.startDate, payload.endDate);

    case 'getIncomeExpenseComparison':
      return getIncomeExpenseComparison(payload.year);

    case 'getYearlyAnalytics':
      return getYearlyAnalytics();

    // --- Budgets ---
    case 'getBudgets':
      return getBudgets(payload);

    case 'addBudget':
      return addBudget(payload);

    case 'updateBudget':
      return updateBudget(payload);

    case 'deleteBudget':
      return deleteBudget(payload.Budget_ID);

    case 'getBudgetProgress':
      return getBudgetProgress(payload);

    // --- Savings Goals ---
    case 'getSavingsGoals':
      return getSavingsGoals();

    case 'addSavingsGoal':
      return addSavingsGoal(payload);

    case 'updateSavingsGoal':
      return updateSavingsGoal(payload);

    case 'deleteSavingsGoal':
      return deleteSavingsGoal(payload.Goal_ID);

    case 'addGoalContribution':
      return addGoalContribution(payload);

    case 'getGoalProgress':
      return getGoalProgress();

    // --- Reports ---
    case 'getFilteredTransactions':
      return getFilteredTransactions(payload.startDate, payload.endDate);

    case 'generateMonthlyReport':
      return generateMonthlyReport(payload.month, payload.year);

    case 'generateQuarterlyReport':
      return generateQuarterlyReport(payload.quarter, payload.year);

    case 'generateYearlyReport':
      return generateYearlyReport(payload.year);

    case 'generateCustomReport':
      return generateCustomReport(payload.startDate, payload.endDate, Boolean(payload.isCompleteExport));

    case 'exportReportToGoogleSheets': {
      let reportDataset = payload.reportData;
      if (!reportDataset) {
        if (payload.reportType === 'monthly') {
          reportDataset = generateMonthlyReport(payload.month, payload.year);
        } else if (payload.reportType === 'quarterly') {
          reportDataset = generateQuarterlyReport(payload.quarter, payload.year);
        } else if (payload.reportType === 'yearly') {
          reportDataset = generateYearlyReport(payload.year);
        } else {
          reportDataset = generateCustomReport(payload.startDate, payload.endDate, Boolean(payload.isCompleteExport));
        }
      }
      return exportReportToGoogleSheets(reportDataset);
    }

    default:
      throw new Error(`Unknown API action: '${action}'.`);
  }
}

/**
 * Manual helper function you can run directly inside the Apps Script Editor
 * to initialize the database and verify permissions on first setup.
 */
function runInitialSetup() {
  const result = initializeDatabase();
  Logger.log('MoneyWise 3D Database Initialized: ' + JSON.stringify(result));
}