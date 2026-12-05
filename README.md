# MoneyWise 3D — Personal Finance Management System

**Tagline:** *Understand Your Money. Control Your Future.*

MoneyWise 3D is a production-ready personal finance management web application built with a static **HTML5 / CSS3 / Vanilla ES6+** frontend (compatible with **GitHub Pages**) and a modular **Google Apps Script** backend backed by a private **Google Sheets** database (`MoneyWise_Database`).

## Key Features
- **Dashboard:** Dynamic KPI cards (*Total Balance*, *Total Income*, *Total Expenses*, *Total Savings*, *Savings Percentage*), period filters (*Current Month*, *Previous Month*, *Current Year*, *Custom Range*), month-over-month comparison, Chart.js trend & distribution charts, recent transactions, and Quick Add modal.
- **Transactions:** Full CRUD (`addTransaction`, `updateTransaction`, `deleteTransaction`, `getTransactionById`, `filterTransactions`) targeting `Transaction_ID`, debounced search, type/category/payment-method/date filters, sorting, pagination, detail view, and delete confirmation.
- **3D Analytics:** Interactive Three.js **3D Category Donut Chart**, **3D Monthly Expense Bars**, **3D Savings Progress Ring** (with pointer drag-rotate, wheel zoom, and hover raycast tooltips), Chart.js **Income vs Expense Graph**, ranked **Category Analysis**, and a **2D Lite** mode toggle for low-power devices.
- **Budgets:** Monthly (`TOTAL`) and category-wise budgets with live spending utilization, green/yellow/red progress indicators, and overrun/warning alerts.
- **Savings Goals:** Multiple savings goals (`Emergency Fund`, `New Car`, `New Bike`, `Vacation`, `New Laptop`, `House`, `Education`, `Custom Goal`), contribution logging (`Goal_Contributions`) without double-counting transactions, completion %, remaining balance, estimated completion date, and recommended monthly contribution.
- **Smart Insights:** Rule-based financial diagnostics analyzing spending habits, month-over-month changes, category surges, income-to-expense ratio, savings percentage, budget alerts, recurring expenses, saving opportunities, and daily saving quotes.
- **Reports & Export:** Monthly, Quarterly (`Q1`–`Q4`), Yearly, Custom inclusive date range, and Complete exports in **Excel (`.xlsx`)** (4 sheets: `Summary`, `Transactions`, `Category Analysis`, `Income and Expenses`), **CSV (`.csv`)**, **PDF (`.pdf`)**, and **Google Sheets** (creates a new spreadsheet in Google Drive without touching `MoneyWise_Database`).
- **Settings:** Currency formatting (defaulting to Indian Rupee `₹1,25,000.00`), date format, dark/light theme, budget threshold, category management, and API connection controls.

## Setup & Deployment
1. Create a private Google Spreadsheet named **`MoneyWise_Database`** and note its **Spreadsheet ID**.
2. Create an Apps Script project with all 8 files in `google-apps-script/` (`Code.gs`, `Database.gs`, `Transactions.gs`, `Analytics.gs`, `Budgets.gs`, `Goals.gs`, `Reports.gs`, `Utils.gs`).
3. In **Project Settings → Script Properties**, add `SPREADSHEET_ID` and `API_SECRET_TOKEN`.
4. Run `runInitialSetup` once to initialize all 6 worksheets (`Transactions`, `Categories`, `Budgets`, `Savings_Goals`, `Goal_Contributions`, `Settings`), default categories, and settings.
5. Deploy as a **Web app** (*Execute as: Me*, *Who has access: Anyone*) and copy the `/exec` URL.
6. Host the `moneywise/` folder on **GitHub Pages** (or open locally via a static HTTP server), enter your Web App URL and `API_SECRET_TOKEN` on `index.html`, and open `dashboard.html`.