/* =========================================================
 * src/ui/components/nav.js — 頂部導覽列
 * ---------------------------------------------------------
 * 五個頁面共用同一份導覽，先在 HTML 留一個 <nav class="nav"
 * id="app-nav"></nav>，再由這裡渲染，避免五份 HTML 各寫一次
 * 而連結寫錯。
 * ========================================================= */

import { PAGES, PAGE_KEYS } from '../../config/constants.js';

/** 取得目前頁面的 key（依 body[data-page] 或檔名推斷） */
export function currentPageKey() {
  if (typeof document === 'undefined') return '';
  const fromBody = document.body && document.body.dataset ? document.body.dataset.page : '';
  if (fromBody) return fromBody;

  const file = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  if (file === '' || file === 'index.html') return PAGE_KEYS.DASHBOARD;
  const hit = Object.values(PAGES).find((page) => page.file === file);
  return hit ? hit.key : '';
}

/** 產生導覽連結的 HTML 字串（無 DOM 環境也能用，方便測試） */
export function renderNavHtml(activeKey = currentPageKey()) {
  const items = Object.values(PAGES).map((page) => {
    const active = page.key === activeKey ? ' class="active"' : '';
    const aria = page.key === activeKey ? ' aria-current="page"' : '';
    return `<a href="${page.file}"${active}${aria}>${page.label}</a>`;
  });
  return items.join('');
}

/** 掛載到指定容器（預設 #app-nav），回傳容器元素 */
export function mountNav(options = {}) {
  const { container = null, activeKey = currentPageKey() } = options;
  const host = container
    || (typeof document !== 'undefined' ? document.getElementById('app-nav') : null);
  if (!host) return null;

  host.innerHTML = renderNavHtml(activeKey);
  host.setAttribute('role', 'navigation');
  host.setAttribute('aria-label', '主要導覽');
  return host;
}

/** 頁面載入時自動掛載（給內嵌 script 直接呼叫） */
export function autoMountNav() {
  if (typeof document === 'undefined') return null;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => mountNav(), { once: true });
    return null;
  }
  return mountNav();
}

export default { currentPageKey, renderNavHtml, mountNav, autoMountNav };
