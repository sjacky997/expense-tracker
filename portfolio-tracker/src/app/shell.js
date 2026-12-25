// 版面外殼：側邊欄導航、頁面容器、通知區。
import { MODULE_PAGES } from "../modules/index.js";
import { getPreferences, setPreferences } from "../modules/settings/settings.service.js";
import { applyTheme, getAppliedTheme } from "../core/theme.js";

const NAV = [
  { route: "dashboard", hash: "#/dashboard", label: "Dashboard" },
  { route: "accounts", hash: "#/accounts", label: "帳戶" },
  { route: "products", hash: "#/products", label: "產品" },
  { route: "transactions", hash: "#/transactions", label: "交易" },
  { route: "dividends", hash: "#/dividends", label: "股息" },
  { route: "cashflows", hash: "#/cashflows", label: "現金流" },
  { route: "import-export", hash: "#/import-export", label: "匯入匯出" },
  { route: "settings", hash: "#/settings", label: "設定" },
];

const MOON_ICON =
  '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/></svg>';
const SUN_ICON =
  '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';

export function initShell(root) {
  root.innerHTML = `
    <div class="app-shell">
      <aside class="app-sidebar">
        <div class="brand-row">
          <div class="brand">Portfolio Tracker</div>
          <button id="theme-toggle" class="btn btn-sm theme-toggle" type="button" title="切換淺色／深色"></button>
        </div>
        <nav class="app-nav">
          ${NAV.map((n) => `<a href="${n.hash}" data-route="${n.route}">${n.label}</a>`).join("")}
        </nav>
      </aside>
      <main class="app-main" id="app-main"></main>
    </div>`;

  const main = root.querySelector("#app-main");
  const toggle = root.querySelector("#theme-toggle");

  function updateToggleIcon() {
    const dark = getAppliedTheme() === "dark";
    toggle.innerHTML = `${dark ? SUN_ICON : MOON_ICON}<span>${dark ? "淺色" : "深色"}</span>`;
    toggle.title = dark ? "切換為淺色模式" : "切換為深色模式";
    toggle.setAttribute("aria-label", dark ? "切換為淺色模式" : "切換為深色模式");
  }

  toggle.addEventListener("click", async () => {
    const next = getAppliedTheme() === "dark" ? "light" : "dark";
    const pref = await getPreferences();
    await setPreferences({ ...pref, theme: next });
    applyTheme(next);
    updateToggleIcon();
  });

  updateToggleIcon();

  function show(route) {
    document.querySelectorAll(".modal-overlay").forEach((m) => m.remove());
    root.querySelectorAll(".app-nav a").forEach((a) =>
      a.classList.toggle("active", a.dataset.route === route)
    );
    main.innerHTML = "";
    const page = MODULE_PAGES[route];
    if (page && typeof page.mount === "function") {
      page.mount(main, { route });
    } else {
      main.innerHTML = '<div class="card">頁面不存在</div>';
    }
  }

  return { show };
}
