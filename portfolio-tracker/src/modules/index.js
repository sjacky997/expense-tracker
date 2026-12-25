// 模組頁面路由對照。
import * as accounts from "./accounts/accounts.page.js";
import * as products from "./products/products.page.js";
import * as transactions from "./transactions/transactions.page.js";
import * as dividends from "./dividends/dividends.page.js";
import * as cashflows from "./cashflows/cashflows.page.js";
import * as snapshots from "./snapshots/snapshots.page.js";
import * as importExport from "./import-export/import-export.page.js";
import * as settings from "./settings/settings.page.js";
import * as dashboard from "./dashboard/dashboard.page.js";

export const MODULE_PAGES = {
  accounts,
  products,
  transactions,
  dividends,
  cashflows,
  snapshots,
  "import-export": importExport,
  settings,
  dashboard,
};
