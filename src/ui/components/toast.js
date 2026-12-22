/* =========================================================
 * src/ui/components/toast.js — 右下角提示
 * ---------------------------------------------------------
 * 樣式沿用 assets/css/components.css 的 .toast / .success / .error。
 * 單例容器，重複呼叫不會疊出一堆 div。
 * ========================================================= */

const CONTAINER_ID = 'toast-container';
const DURATION = 2600;

let hideTimer = null;

function ensureContainer() {
  if (typeof document === 'undefined') return null;
  let host = document.getElementById(CONTAINER_ID);
  if (!host) {
    host = document.createElement('div');
    host.id = CONTAINER_ID;
    host.setAttribute('aria-live', 'polite');
    host.setAttribute('aria-atomic', 'true');
    document.body.appendChild(host);
  }
  return host;
}

/**
 * 顯示提示
 * @param {string} message
 * @param {'info'|'success'|'error'} [type]
 * @param {number} [duration] 毫秒，0 表示不自動關閉
 */
export function showToast(message, type = 'info', duration = DURATION) {
  const host = ensureContainer();
  if (!host) return null;

  const toast = document.createElement('div');
  toast.className = `toast ${type === 'error' ? 'error' : type === 'success' ? 'success' : ''}`.trim();
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toast.textContent = String(message ?? '');

  host.innerHTML = '';
  host.appendChild(toast);

  // 下一帧加上 show，讓 CSS transition 有起點
  requestAnimationFrame(() => toast.classList.add('show'));

  if (hideTimer) clearTimeout(hideTimer);
  if (duration > 0) hideTimer = setTimeout(() => hideToast(toast), duration);
  return toast;
}

export function hideToast(target = null) {
  if (typeof document === 'undefined') return;
  const node = target || document.querySelector(`#${CONTAINER_ID} .toast`);
  if (!node) return;
  node.classList.remove('show');
  setTimeout(() => { if (node.parentNode) node.parentNode.removeChild(node); }, 220);
}

export const toast = {
  info: (msg, duration) => showToast(msg, 'info', duration),
  success: (msg, duration) => showToast(msg, 'success', duration),
  error: (msg, duration) => showToast(msg, 'error', duration),
  hide: hideToast,
};

export default { showToast, hideToast, toast };
