/* =========================================================
 * src/main.js — 方案一共用入口
 * ---------------------------------------------------------
 * 職責：
 *   1. 偵測當前頁面（dashboard / transactions / prices / compare / settings）
 *   2. 註冊 Service Worker + 更新提示
 *   3. 自動標記導航 active 狀態
 *   4. 共用工具：toast、fmtMoney、uuid、escapeHtml、nowISO
 *   5. 全域錯誤處理（error / unhandledrejection）
 *   6. PWA 安裝提示（beforeinstallprompt）
 *   7. 可選：動態載入對應 page controller（若 HTML 已模組化）
 *
 * 使用方式：
 *   - 在每個 HTML 的 </body> 前加：
 *       <script type="module" src="src/main.js"></script>
 *   - 現有自包含 HTML 的內聯 <script> 可保留，main.js 不會干擾它。
 *   - 若 HTML 已改成純模組化（移除內聯 script），
 *     main.js 會嘗試 import 對應的 page controller 並呼叫 init()。
 *
 * 注意：
 *   - 這是 ES module，必須用 <script type="module"> 載入。
 *   - Service Worker 需要 http://localhost 或 https://，file:// 不支援。
 *   - main.js 不碰 IndexedDB；資料層仍由各頁或 page controller 負責。
 * ========================================================= */

/* ---------- 常數 ---------- */
const APP_VERSION = '0.1.0';
const SW_URL = './service-worker.js';
const SW_SCOPE = './';

/* 頁面別名：pathname 檔名 -> page key */
const PAGE_ALIASES = {
  '': 'dashboard',
  'index': 'dashboard',
  'index.html': 'dashboard',
  'transactions': 'transactions',
  'transactions.html': 'transactions',
  'prices': 'prices',
  'prices.html': 'prices',
  'compare': 'compare',
  'compare.html': 'compare',
  'settings': 'settings',
  'settings.html': 'settings',
};

/* page key -> 動態 import 的 page controller（可選） */
const PAGE_MODULES = {
  dashboard: () => import('./ui/pages/dashboard-page.js'),
  transactions: () => import('./ui/pages/transactions-page.js'),
  prices: () => import('./ui/pages/prices-page.js'),
  compare: () => import('./ui/pages/compare-page.js'),
  settings: () => import('./ui/pages/settings-page.js'),
};

/* ---------- 頁面偵測 ---------- */
function detectPage() {
  const fromBody = document.body?.dataset?.page;
  if (fromBody) return fromBody;

  const path = location.pathname;
  const file = path.split('/').pop() || '';
  return PAGE_ALIASES[file] || PAGE_ALIASES[file.replace('.html', '')] || 'dashboard';
}

/* ---------- 共用工具 ---------- */

/**
 * UUID v4；優先使用 crypto.randomUUID，否則 fallback
 */
export function uuid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * ISO 時間戳
 */
export function nowISO() {
  return new Date().toISOString();
}

/**
 * 今日 ISO 日期 YYYY-MM-DD
 */
export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * 幣種最小單位：JPY/KRW 為 1，其餘為 100
 */
export function minorUnitOf(currency) {
  return currency === 'JPY' || currency === 'KRW' ? 1 : 100;
}

/**
 * 格式化金額：minor 為整數最小單位
 */
export function fmtMoney(minor, currency) {
  const unit = minorUnitOf(currency);
  const digits = unit === 1 ? 0 : 2;
  const value = Number(minor || 0) / unit;
  try {
    return new Intl.NumberFormat('zh-HK', {
      style: 'currency',
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(digits)}`;
  }
}

/**
 * HTML escape
 */
export function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

/**
 * Toast：若頁面已有 #toast 元素則共用；否則動態建立
 * type: '' | 'success' | 'error'
 */
export function toast(msg, type = '') {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.remove('error', 'success');
  if (type === 'error') el.classList.add('error');
  if (type === 'success') el.classList.add('success');
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), 2200);
}

/* ---------- 導航 active ---------- */
function markActiveNav() {
  const file = (location.pathname.split('/').pop() || 'index.html');
  document.querySelectorAll('.nav a').forEach((a) => {
    const href = a.getAttribute('href') || '';
    const target = href.split('/').pop() || 'index.html';
    a.classList.toggle('active', target === file);
  });
}

/* ---------- Service Worker ---------- */
let swRegistration = null;

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) {
    console.info('[main] 此瀏覽器不支援 Service Worker');
    return;
  }

  // file:// 不支援 SW
  if (location.protocol !== 'http:' && location.protocol !== 'https:') {
    console.info('[main] 非 http(s) 環境，略過 SW 註冊');
    return;
  }

  try {
    swRegistration = await navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE });
    console.info('[main] SW registered, scope:', swRegistration.scope);

    // 更新提示
    swRegistration.addEventListener('updatefound', () => {
      const newWorker = swRegistration.installing;
      if (!newWorker) return;
      newWorker.addEventListener('statechange', () => {
        if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
          // 有新版本在等待
          console.info('[main] 新版本已安裝，重新整理後生效');
          // 若頁面想主動提示，可監聽自訂事件：
          window.dispatchEvent(new CustomEvent('sw:update-available'));
        }
      });
    });

    // 首次控制變化時重新整理（可選，較積極）
    // navigator.serviceWorker.addEventListener('controllerchange', () => {
    //   if (location.reload._swReloading) return;
    //   location.reload._swReloading = true;
    //   location.reload();
    // });
  } catch (err) {
    console.warn('[main] SW 註冊失敗:', err);
  }
}

/**
 * 主動跳過等待，讓新 SW 立即生效
 */
export async function applyServiceWorkerUpdate() {
  if (!swRegistration) return;
  const waiting = swRegistration.waiting;
  if (waiting) {
    waiting.postMessage({ type: 'SKIP_WAITING' });
  }
}

/* ---------- PWA 安裝提示 ---------- */
let deferredInstallPrompt = null;

function setupInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    window.dispatchEvent(new CustomEvent('pwa:install-available'));
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    console.info('[main] PWA 已安裝');
  });
}

/**
 * 觸發安裝提示；若不可用回傳 false
 */
export async function promptInstall() {
  if (!deferredInstallPrompt) return false;
  deferredInstallPrompt.prompt();
  const choice = await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  return choice?.outcome === 'accepted';
}

/* ---------- Page controller 動態載入 ---------- */
async function loadPageController(page) {
  // 若頁面自包含已初始化（可選旗標），跳過
  if (window.__PAGE_INITIALIZED__ === true) {
    console.info('[main] 頁面自包含已初始化，略過 page controller');
    return;
  }

  const loader = PAGE_MODULES[page];
  if (!loader) return;

  try {
    const mod = await loader();
    if (mod && typeof mod.init === 'function') {
      await mod.init();
      console.info(`[main] page controller 已初始化: ${page}`);
    } else {
      console.info(`[main] page controller 無 init(): ${page}`);
    }
  } catch (err) {
    // page controller 尚未實作或 import 失敗，不影響自包含 HTML
    console.info(`[main] page controller 未載入（可能尚未實作）: ${page}`);
  }
}

/* ---------- 全域錯誤處理 ---------- */
function setupGlobalErrorHandlers() {
  window.addEventListener('error', (e) => {
    console.error('[main] window error:', e.message, e.filename, e.lineno);
  });

  window.addEventListener('unhandledrejection', (e) => {
    console.error('[main] unhandled rejection:', e.reason);
  });
}

/* ---------- 啟動 ---------- */
async function boot() {
  setupGlobalErrorHandlers();
  markActiveNav();
  setupInstallPrompt();

  await registerServiceWorker();

  const page = detectPage();
  window.App.page = page;

  await loadPageController(page);

  // 標記 main.js 已啟動
  document.documentElement.dataset.appReady = 'true';
  window.dispatchEvent(new CustomEvent('app:ready', { detail: { page } }));
}

/* ---------- 暴露到 window ---------- */
const App = {
  version: APP_VERSION,
  page: detectPage(),
  toast,
  fmtMoney,
  uuid,
  nowISO,
  todayISO,
  minorUnitOf,
  escapeHtml,
  promptInstall,
  applyServiceWorkerUpdate,
  get swRegistration() { return swRegistration; },
};

window.App = Object.assign(window.App || {}, App);

/* ---------- DOM ready 後啟動 ---------- */
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
