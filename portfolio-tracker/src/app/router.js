// 前端路由：頁面切換、參數解析、預設首頁。
import { initShell } from "./shell.js";

const ROUTES = {
  "#/dashboard": "dashboard",
  "#/accounts": "accounts",
  "#/products": "products",
  "#/transactions": "transactions",
  "#/dividends": "dividends",
  "#/cashflows": "cashflows",
  "#/import-export": "import-export",
  "#/settings": "settings",
};

export function currentRoute() {
  return ROUTES[window.location.hash] || "dashboard";
}

export function initRouter(root) {
  const shell = initShell(root);
  const sync = () => shell.show(currentRoute());
  window.addEventListener("hashchange", sync);
  sync();
}
