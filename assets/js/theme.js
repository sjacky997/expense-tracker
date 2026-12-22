/* =========================================================
 * assets/js/theme.js — 深色模式（light / dark / auto）
 * ---------------------------------------------------------
 * 用法：
 *   1. 在每個頁面的 <head> 於樣式之後引入：
 *        <script src="./assets/js/theme.js"></script>
 *      它會「同步」把 data-theme 寫到 <html>，不會有白閃。
 *   2. topbar 放一顆按鈕：
 *        <button class="btn btn-icon" id="themeToggle" type="button"
 *                aria-label="切換深色模式">🌙</button>
 *   3. 圖表要跟著換色時：
 *        AppTheme.onChange(() => redraw());
 *        const c = AppTheme.palette();
 *
 * 偏好存在 localStorage['expense_tracker_theme']：
 *   'light' | 'dark' | 'auto'（預設 auto，跟隨系統）
 * ========================================================= */
(function () {
  'use strict';

  var KEY = 'expense_tracker_theme';
  var root = document.documentElement;
  var listeners = [];

  function readPref() {
    try {
      var saved = localStorage.getItem(KEY);
      if (saved === 'light' || saved === 'dark' || saved === 'auto') return saved;
    } catch (err) { /* 私密模式下 localStorage 可能被封鎖 */ }
    return 'auto';
  }

  function systemPrefersDark() {
    return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }

  function resolve(pref) {
    if (pref === 'light' || pref === 'dark') return pref;
    return systemPrefersDark() ? 'dark' : 'light';
  }

  var current = readPref();

  function paint(pref, notify) {
    var theme = resolve(pref);
    root.setAttribute('data-theme', theme);
    root.style.colorScheme = theme;

    // 同步瀏覽器 UI（手機狀態欄 / Safari 工具列）
    var meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = theme === 'dark' ? '#0f1115' : '#f6f7f9';

    updateToggle(theme, pref);
    if (notify) {
      listeners.forEach(function (fn) {
        try { fn(theme, pref); } catch (err) { console.error('[theme] listener 失敗', err); }
      });
      document.dispatchEvent(new CustomEvent('themechange', { detail: { theme: theme, pref: pref } }));
    }
  }

  function updateToggle(theme, pref) {
    var btn = document.getElementById('themeToggle');
    if (!btn) return;
    var dark = theme === 'dark';
    btn.textContent = dark ? '☀️' : '🌙';
    btn.setAttribute('aria-label', dark ? '切換淺色模式' : '切換深色模式');
    btn.setAttribute('title', (dark ? '切換淺色模式' : '切換深色模式') + '（目前：' + (pref === 'auto' ? '跟隨系統' : dark ? '深色' : '淺色') + '）');
    btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
  }

  function set(pref, persist) {
    current = pref === 'light' || pref === 'dark' ? pref : 'auto';
    if (persist !== false) {
      try { localStorage.setItem(KEY, current); } catch (err) { /* 忽略 */ }
    }
    paint(current, true);
    return current;
  }

  function toggle() {
    return set(resolve(current) === 'dark' ? 'light' : 'dark');
  }

  /** 圖表用色：直接讀 CSS 變數，兩套主題自動不同 */
  function palette() {
    var css = getComputedStyle(root);
    function v(name, fallback) {
      var value = css.getPropertyValue(name);
      return value && value.trim() ? value.trim() : fallback;
    }
    var theme = root.getAttribute('data-theme') || 'light';
    var dark = theme === 'dark';
    return {
      theme: theme,
      income: v('--income', dark ? '#34d399' : '#16a34a'),
      incomeFill: dark ? 'rgba(52,211,153,.14)' : 'rgba(22,163,74,.08)',
      expense: v('--expense', v('--danger', dark ? '#f87171' : '#dc2626')),
      expenseFill: dark ? 'rgba(248,113,113,.14)' : 'rgba(220,38,38,.08)',
      net: v('--net', v('--primary', dark ? '#60a5fa' : '#2563eb')),
      netFill: dark ? 'rgba(96,165,250,.12)' : 'rgba(37,99,235,.06)',
      primary: v('--primary', '#2563eb'),
      barFill: dark ? 'rgba(77,141,255,.45)' : 'rgba(37,99,235,.55)',
      barBorder: v('--primary', '#2563eb'),
      grid: v('--chart-grid', dark ? '#2a2f3a' : '#e5e7eb'),
      tick: v('--chart-tick', dark ? '#9aa3b2' : '#6b7280'),
      text: v('--text', dark ? '#e6e8ec' : '#1f2328'),
      muted: v('--muted', '#6b7280'),
      tooltipBg: dark ? '#2b3140' : '#111827',
      tooltipFg: dark ? '#f7f8fa' : '#ffffff',
    };
  }

  function onChange(fn) {
    if (typeof fn === 'function') listeners.push(fn);
    return function off() {
      listeners = listeners.filter(function (item) { return item !== fn; });
    };
  }

  function bindToggle() {
    var btn = document.getElementById('themeToggle');
    if (btn && !btn.dataset.themeBound) {
      btn.dataset.themeBound = '1';
      btn.addEventListener('click', function () { toggle(); });
    }
    updateToggle(resolve(current), current);
  }

  // 系統主題改變時（pref=auto）自動跟隨
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onSystemChange = function () { if (current === 'auto') paint(current, true); };
    if (mq.addEventListener) mq.addEventListener('change', onSystemChange);
    else if (mq.addListener) mq.addListener(onSystemChange);
  }

  // 先上色（避免白閃），DOM ready 後再綁按鈕
  paint(current, false);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindToggle, { once: true });
  } else {
    bindToggle();
  }

  window.AppTheme = {
    KEY: KEY,
    get: function () { return current; },
    resolved: function () { return resolve(current); },
    set: set,
    toggle: toggle,
    palette: palette,
    onChange: onChange,
  };
})();
