// IndexedDB 結構定義。
export const DB_NAME = "portfolio_tracker_db";
export const DB_VERSION = 1;

export const STORES = [
  { name: "accounts", keyPath: "id", indexes: [{ keyPath: "currency" }] },
  { name: "products", keyPath: "id", indexes: [{ keyPath: "product_type" }, { keyPath: "sector" }] },
  { name: "transactions", keyPath: "id", indexes: [{ keyPath: "account_id" }, { keyPath: "product_id" }, { keyPath: "trade_date" }] },
  { name: "dividends", keyPath: "id", indexes: [{ keyPath: "account_id" }, { keyPath: "product_id" }, { keyPath: "pay_date" }] },
  { name: "cashflows", keyPath: "id", indexes: [{ keyPath: "account_id" }, { keyPath: "product_id" }, { keyPath: "maturity_date" }] },
  { name: "prices", keyPath: "id", indexes: [{ keyPath: "product_id" }] },
  { name: "fxRates", keyPath: "currency" },
  { name: "monthlySnapshots", keyPath: "month" },
  { name: "settings", keyPath: "key" },
  { name: "importBatches", keyPath: "id", indexes: [{ keyPath: "imported_at" }] },
];

// 業務紀錄 store：清除紀錄時會清空；settings 保留（主題、基準幣種等偏好）。
export const RECORD_STORES = STORES.filter((s) => s.name !== "settings").map((s) => s.name);
