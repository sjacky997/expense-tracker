// 啟動入口：初始化 DB、外殼與路由，依環境決定是否註冊 Service Worker。
import { openDB } from "./core/db.js";
import { initRouter } from "./app/router.js";
import { getPreferences } from "./modules/settings/settings.service.js";
import { applyTheme } from "./core/theme.js";
import { isDevHost } from "./core/env.js";

async function setupServiceWorker() {
  if (!("serviceWorker" in navigator)) return;

  if (isDevHost(location)) {
    // 開發環境：移除舊 SW 與快取，避免覆蓋檔案後仍讀到舊版；不重新註冊。
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((r) => r.unregister()));
    if (window.caches) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    return;
  }

  navigator.serviceWorker.register("public/sw.js").catch(() => {});
}

async function main() {
  await openDB();
  const pref = await getPreferences();
  applyTheme(pref.theme);

  const root = document.getElementById("app");
  initRouter(root);

  await setupServiceWorker();
}

main();
