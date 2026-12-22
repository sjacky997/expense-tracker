/* =========================================================
 * src/utils/logger.js — 統一日誌工具（方案一）
 * ---------------------------------------------------------
 * 職責：
 *   1. 日誌分級：debug < info < warn < error < silent
 *   2. 命名空間 scope：logger.scope('db').info(...) → [db] ...
 *   3. 環境預設：
 *        localhost / 127.0.0.1 / file:// → debug
 *        https / 其他                    → info
 *        URL ?debug=1 / ?log=debug       → 強制 debug
 *        localStorage app_log_level      → 覆寫預設
 *   4. 輸出格式：時間戳、級別、scope 前綴、可選顏色
 *   5. 記憶體環形緩衝區：保留最近 N 筆，供除錯匯出
 *   6. 效能計時：time(label) / timeEnd(label)
 *   7. 錯誤序列化：Error / DOMException / 循環物件安全轉字串
 *   8. 全域錯誤處理器安裝（可選且冪等，不與 main.js 衝突）
 *   9. 匯出日誌：exportHistory() / downloadHistory()
 *
 * 設計原則：
 *   - 零依賴，不 import 其他模組，避免循環依賴。
 *   - 瀏覽器與 Node 皆可安全執行；無 console 時自動 no-op。
 *   - localStorage / location / performance 全部防禦性存取。
 *   - 不記錄交易金額等敏感資料；只寫技術日誌與必要 context。
 *
 * 注意：
 *   - 這是 ES module，需用 <script type="module"> 載入。
 *   - 已同時掛載 window.AppLogger，方便自包含 HTML 使用。
 *   - 不要在迴圈中大量 debug；可設 level=warn 或 silent。
 * ========================================================= */

/* ---------- 1. 常數 ---------- */
export const LOG_LEVELS = Object.freeze({
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
});

export const DEFAULT_LEVEL = 'info';
export const DEFAULT_HISTORY_LIMIT = 500;
export const STORAGE_KEY_LOG_LEVEL = 'app_log_level';
export const STORAGE_KEY_HISTORY = 'app_log_history_enabled';

/* ---------- 2. 環境偵測（零依賴） ---------- */
function detectEnv() {
  if (typeof window === 'undefined' || typeof location === 'undefined') {
    return 'node';
  }
  const protocol = location.protocol || '';
  const hostname = location.hostname || '';
  const search = location.search || '';

  let isDebugQuery = false;
  try {
    const params = new URLSearchParams(search);
    const dbg = params.get('debug') || params.get('log');
    if (dbg !== null) {
      const v = String(dbg).toLowerCase();
      isDebugQuery = !(v === '0' || v === 'false' || v === 'off');
    }
  } catch {
    // ignore
  }

  if (protocol === 'file:') return 'file';
  if (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]' ||
    hostname.endsWith('.local')
  ) {
    return 'local';
  }
  if (isDebugQuery) return 'debug-query';
  if (protocol === 'https:') return 'https';
  if (protocol === 'http:') return 'http';
  return 'unknown';
}

const ENV = detectEnv();
const IS_BROWSER = typeof window !== 'undefined' && typeof document !== 'undefined';
const HAS_CONSOLE = typeof console !== 'undefined' && console !== null;

/* ---------- 3. 安全存取 ---------- */
function safeStorageGet(key) {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key, value) {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(key, String(value));
    return true;
  } catch {
    return false;
  }
}

function nowMs() {
  try {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
  } catch {
    // ignore
  }
  return Date.now();
}

/* ---------- 4. 狀態 ---------- */
let currentLevel = resolveInitialLevel();
let historyEnabled = resolveInitialHistoryEnabled();
let historyLimit = DEFAULT_HISTORY_LIMIT;
const history = [];
const timers = new Map();
const installedGlobals = new WeakSet();

/**
 * 初始級別：
 *   1. localStorage app_log_level
 *   2. 環境預設（local / file / debug-query → debug；其他 → info）
 */
function resolveInitialLevel() {
  const stored = safeStorageGet(STORAGE_KEY_LOG_LEVEL);
  if (stored && Object.prototype.hasOwnProperty.call(LOG_LEVELS, stored)) {
    return stored;
  }
  if (ENV === 'local' || ENV === 'file' || ENV === 'debug-query') {
    return 'debug';
  }
  if (ENV === 'node') {
    return 'info';
  }
  return DEFAULT_LEVEL;
}

function resolveInitialHistoryEnabled() {
  const stored = safeStorageGet(STORAGE_KEY_HISTORY);
  if (stored === '0' || stored === 'false') return false;
  return true;
}

function levelValue(level) {
  if (Object.prototype.hasOwnProperty.call(LOG_LEVELS, level)) {
    return LOG_LEVELS[level];
  }
  return LOG_LEVELS.info;
}

function isLevelEnabled(level) {
  return levelValue(level) >= levelValue(currentLevel);
}

/* ---------- 5. 格式化與顏色 ---------- */
const COLORS = {
  debug: '#6b7280',
  info: '#2563eb',
  warn: '#d97706',
  error: '#dc2626',
  scope: '#7c3aed',
  time: '#0f766e',
};

function formatTime(date = new Date()) {
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

function formatTimestampFull(date = new Date()) {
  const pad = (n, w = 2) => String(n).padStart(w, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

function isDomErrorLike(value) {
  return (
    value instanceof Error ||
    (typeof DOMException !== 'undefined' && value instanceof DOMException)
  );
}

/**
 * 將單一值安全轉為可讀字串
 */
export function formatValue(value, options = {}) {
  const { maxLength = 2000 } = options;

  if (value === null) return 'null';
  if (value === undefined) return 'undefined';

  const t = typeof value;

  if (t === 'string') {
    return value.length > maxLength ? `${value.slice(0, maxLength)}…` : value;
  }

  if (t === 'number' || t === 'boolean' || t === 'bigint') {
    return String(value);
  }

  if (t === 'symbol') {
    return value.toString();
  }

  if (t === 'function') {
    return `[Function ${value.name || 'anonymous'}]`;
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString();
  }

  if (value instanceof RegExp) {
    return value.toString();
  }

  if (isDomErrorLike(value)) {
    return formatError(value);
  }

  // 物件 / 陣列：安全序列化（處理循環引用）
  const seen = new WeakSet();
  try {
    const str = JSON.stringify(value, (key, val) => {
      if (typeof val === 'bigint') return val.toString();
      if (typeof val === 'function') return `[Function ${val.name || 'anonymous'}]`;
      if (typeof val === 'symbol') return val.toString();
      if (val instanceof Error) return { name: val.name, message: val.message, stack: val.stack };
      if (val && typeof val === 'object') {
        if (seen.has(val)) return '[Circular]';
        seen.add(val);
      }
      return val;
    });
    if (str === undefined) return String(value);
    return str.length > maxLength ? `${str.slice(0, maxLength)}…` : str;
  } catch {
    try {
      return String(value);
    } catch {
      return '[Unserializable]';
    }
  }
}

/**
 * 錯誤轉可讀字串
 */
export function formatError(err, options = {}) {
  const { includeStack = true, maxStackLength = 1200 } = options;

  if (err === null || err === undefined) return String(err);

  if (typeof err === 'string') return err;

  if (err instanceof Error || (typeof DOMException !== 'undefined' && err instanceof DOMException)) {
    const name = err.name || 'Error';
    const message = err.message || '';
    const head = message ? `${name}: ${message}` : name;

    if (!includeStack || !err.stack) return head;

    const stack = String(err.stack);
    // 移除第一行（通常是 name: message），避免重複
    const lines = stack.split('\n');
    const rest = lines.slice(1).join('\n').trim();
    const clipped = rest.length > maxStackLength ? `${rest.slice(0, maxStackLength)}…` : rest;
    return clipped ? `${head}\n${clipped}` : head;
  }

  if (typeof err === 'object') {
    try {
      const code = err.code ? ` (code=${err.code})` : '';
      const msg = err.message ? `: ${err.message}` : '';
      return `${err.name || 'Error'}${code}${msg}`;
    } catch {
      return formatValue(err);
    }
  }

  return String(err);
}

/* ---------- 6. 歷史紀錄（環形緩衝） ---------- */
function buildHistoryEntry(level, scopeName, args, date) {
  const messageParts = args.map((a) => {
    if (isDomErrorLike(a)) return formatError(a, { includeStack: true });
    if (typeof a === 'string') return a;
    return formatValue(a);
  });

  return {
    timestamp: date.toISOString(),
    level,
    scope: scopeName || '',
    message: messageParts.join(' '),
    rawCount: args.length,
  };
}

function pushHistory(entry) {
  if (!historyEnabled) return;
  history.push(entry);
  if (history.length > historyLimit) {
    history.splice(0, history.length - historyLimit);
  }
}

/* ---------- 7. 核心輸出 ---------- */
function writeConsole(level, scopeName, args, date) {
  if (!HAS_CONSOLE) return;

  const timeStr = formatTime(date);
  const scopeLabel = scopeName ? `[${scopeName}]` : '';
  const prefixPlain = `${timeStr} ${level.toUpperCase()}${scopeLabel ? ' ' + scopeLabel : ''}`;

  // 非瀏覽器 / 不支援 CSS：純文字前綴
  if (!IS_BROWSER || typeof console.log !== 'function') {
    const fn = console[level] || console.log;
    if (typeof fn === 'function') {
      try {
        fn.call(console, prefixPlain, ...args);
      } catch {
        // ignore
      }
    }
    return;
  }

  // 瀏覽器：使用 %c 上色（不改變原 args 的互動檢視）
  const color = COLORS[level] || '#374151';
  const scopeColor = COLORS.scope;

  const styles = [
    `color:${color};font-weight:600;`,
    `color:${COLORS.debug};`,
    `color:${scopeColor};font-weight:600;`,
  ];

  const format = `%c${timeStr} %c${level.toUpperCase()}${scopeLabel ? ' %c' + scopeLabel : ''}`;

  const fn = console[level] || console.log;

  try {
    if (scopeLabel) {
      fn.call(console, format, styles[0], styles[1], styles[2], ...args);
    } else {
      fn.call(console, `%c${timeStr} %c${level.toUpperCase()}`, styles[0], styles[1], ...args);
    }
  } catch {
    try {
      fn.call(console, prefixPlain, ...args);
    } catch {
      // ignore
    }
  }
}

function emit(level, scopeName, args) {
  if (!isLevelEnabled(level)) return;

  const date = new Date();
  writeConsole(level, scopeName, args, date);
  pushHistory(buildHistoryEntry(level, scopeName, args, date));
}

/* ---------- 8. Scoped logger 工廠 ---------- */
function createScopedLogger(scopeName, parent = null) {
  const scoped = String(scopeName || '').trim();

  const api = {
    scopeName: scoped,

    get level() { return currentLevel; },

    debug(...args) { emit('debug', scoped, args); },
    info(...args) { emit('info', scoped, args); },
    log(...args) { emit('info', scoped, args); },
    warn(...args) { emit('warn', scoped, args); },
    error(...args) { emit('error', scoped, args); },

    /**
     * 建立子 scope：
     * logger.scope('db').scope('migration') → [db:migration]
     */
    scope(childName) {
      const child = String(childName || '').trim();
      const full = scoped && child ? `${scoped}:${child}` : (child || scoped);
      return createScopedLogger(full, api);
    },

    child(childName) { return api.scope(childName); },

    /** 折疊群組（安全包裝） */
    group(label, ...args) {
      if (!isLevelEnabled('info')) return;
      if (HAS_CONSOLE && typeof console.groupCollapsed === 'function') {
        try {
          console.groupCollapsed(`%c${scoped ? '[' + scoped + '] ' : ''}${label}`, `color:${COLORS.info};font-weight:600;`, ...args);
          return;
        } catch {
          // fall through
        }
      }
      emit('info', scoped, [label, ...args]);
    },

    groupEnd() {
      if (HAS_CONSOLE && typeof console.groupEnd === 'function') {
        try { console.groupEnd(); } catch { /* ignore */ }
      }
    },

    /** 表格輸出（安全 fallback） */
    table(data) {
      if (!isLevelEnabled('info')) return;
      if (HAS_CONSOLE && typeof console.table === 'function') {
        try {
          console.table(data);
          return;
        } catch {
          // fall through
        }
      }
      emit('info', scoped, [data]);
    },

    /** 計時器 */
    time(label = 'default') {
      const key = scoped ? `${scoped}:${label}` : String(label);
      timers.set(key, nowMs());
    },

    timeEnd(label = 'default') {
      const key = scoped ? `${scoped}:${label}` : String(label);
      const start = timers.get(key);
      if (start === undefined) {
        emit('warn', scoped, [`timer "${label}" 不存在`]);
        return null;
      }
      timers.delete(key);
      const ms = Math.max(0, nowMs() - start);
      emit('info', scoped, [`${label}: ${ms.toFixed(1)} ms`]);
      return ms;
    },

    /** 條件輸出 */
    assert(condition, ...args) {
      if (!condition) {
        emit('error', scoped, ['Assertion failed:', ...args]);
      }
    },
  };

  return api;
}

/* ---------- 9. 主 logger ---------- */
const base = createScopedLogger('');

export const debug = base.debug;
export const info = base.info;
export const log = base.log;
export const warn = base.warn;
export const error = base.error;
export const scope = base.scope;
export const child = base.child;
export const group = base.group;
export const groupEnd = base.groupEnd;
export const table = base.table;
export const time = base.time;
export const timeEnd = base.timeEnd;
export const assert = base.assert;

/* ---------- 10. 級別控制 ---------- */
export function getLevel() {
  return currentLevel;
}

export function setLevel(level, options = {}) {
  const { persist = true } = options;
  const normalized = String(level || '').toLowerCase().trim();
  if (!Object.prototype.hasOwnProperty.call(LOG_LEVELS, normalized)) {
    base.warn(`未知日誌級別: ${level}`);
    return currentLevel;
  }
  currentLevel = normalized;
  if (persist) safeStorageSet(STORAGE_KEY_LOG_LEVEL, normalized);
  return currentLevel;
}

export function resetLevel() {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY_LOG_LEVEL);
  } catch {
    // ignore
  }
  currentLevel = ENV === 'local' || ENV === 'file' || ENV === 'debug-query' ? 'debug' : DEFAULT_LEVEL;
  return currentLevel;
}

export function enableDebug() {
  return setLevel('debug');
}

export function disableDebug() {
  return setLevel('warn');
}

export function setSilent(enabled = true) {
  return setLevel(enabled ? 'silent' : DEFAULT_LEVEL);
}

export function isDebugEnabled() {
  return isLevelEnabled('debug');
}

/* ---------- 11. 歷史紀錄控制 ---------- */
export function getHistory() {
  return history.map((e) => ({ ...e }));
}

export function clearHistory() {
  history.length = 0;
}

export function setHistoryEnabled(enabled, options = {}) {
  const { persist = true } = options;
  historyEnabled = !!enabled;
  if (persist) safeStorageSet(STORAGE_KEY_HISTORY, historyEnabled ? '1' : '0');
  return historyEnabled;
}

export function setHistoryLimit(limit) {
  const n = Math.floor(Number(limit) || 0);
  if (n > 0) {
    historyLimit = n;
    if (history.length > historyLimit) {
      history.splice(0, history.length - historyLimit);
    }
  }
  return historyLimit;
}

export function getHistoryLimit() {
  return historyLimit;
}

/**
 * 匯出歷史為文字（每行一筆）
 */
export function exportHistoryAsText() {
  return history
    .map((e) => `${e.timestamp} [${e.level.toUpperCase()}]${e.scope ? ' [' + e.scope + ']' : ''} ${e.message}`)
    .join('\n');
}

export function exportHistoryAsJson() {
  return JSON.stringify({
    exported_at: new Date().toISOString(),
    env: ENV,
    level: currentLevel,
    entries: history,
  }, null, 2);
}

/**
 * 下載日誌檔（瀏覽器）
 */
export function downloadHistory(filename, options = {}) {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return false;

  const {
    format = 'txt',
  } = options;

  try {
    const text = format === 'json' ? exportHistoryAsJson() : exportHistoryAsText();
    const mime = format === 'json' ? 'application/json;charset=utf-8;' : 'text/plain;charset=utf-8;';
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);

    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const defaultName = `expense-tracker-log-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.${format}`;

    const a = document.createElement('a');
    a.href = url;
    a.download = filename || defaultName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch (err) {
    base.error('下載日誌失敗:', err);
    return false;
  }
}

/* ---------- 12. 全域錯誤處理器（可選、冪等） ---------- */
/**
 * 安裝 window error / unhandledrejection 監聽。
 * 與 main.js 的處理器並存不會報錯；重複呼叫會略過。
 *
 * @param {Object} [options]
 * @param {Window|globalThis} [options.target=window]
 * @param {boolean} [options.captureRejections=true]
 * @param {boolean} [options.preventDefault=false]
 * @returns {boolean} 是否新安裝
 */
export function installGlobalHandlers(options = {}) {
  const {
    target = IS_BROWSER ? window : null,
    captureRejections = true,
    preventDefault = false,
  } = options;

  if (!target || typeof target.addEventListener !== 'function') return false;
  if (installedGlobals.has(target)) return false;

  installedGlobals.add(target);

  target.addEventListener('error', (event) => {
    const err = event?.error;
    const msg = event?.message || (err ? formatError(err) : 'Unknown error');
    const src = event?.filename ? ` @ ${event.filename}:${event.lineno || 0}:${event.colno || 0}` : '';
    emit('error', 'global', [`window error: ${msg}${src}`]);
    if (preventDefault && typeof event.preventDefault === 'function') {
      event.preventDefault();
    }
  });

  if (captureRejections) {
    target.addEventListener('unhandledrejection', (event) => {
      const reason = event?.reason;
      const msg = isDomErrorLike(reason) ? formatError(reason) : formatValue(reason);
      emit('error', 'global', [`unhandled rejection: ${msg}`]);
      if (preventDefault && typeof event.preventDefault === 'function') {
        event.preventDefault();
      }
    });
  }

  return true;
}

/* ---------- 13. 診斷資訊 ---------- */
export function getDiagnostics() {
  return {
    env: ENV,
    isBrowser: IS_BROWSER,
    hasConsole: HAS_CONSOLE,
    level: currentLevel,
    historyEnabled,
    historyLimit,
    historyCount: history.length,
    activeTimers: timers.size,
  };
}

/* ---------- 14. 主 logger 物件 ---------- */
const logger = {
  LOG_LEVELS,

  // 方法
  debug,
  info,
  log,
  warn,
  error,
  scope,
  child,
  group,
  groupEnd,
  table,
  time,
  timeEnd,
  assert,

  // 級別控制
  getLevel,
  setLevel,
  resetLevel,
  enableDebug,
  disableDebug,
  setSilent,
  isDebugEnabled,

  // 歷史紀錄
  getHistory,
  clearHistory,
  setHistoryEnabled,
  setHistoryLimit,
  getHistoryLimit,
  exportHistoryAsText,
  exportHistoryAsJson,
  downloadHistory,

  // 全域與診斷
  installGlobalHandlers,
  getDiagnostics,

  // 格式化
  formatValue,
  formatError,
  formatTimestampFull,
};

/* ---------- 15. 掛載到 window ---------- */
if (typeof window !== 'undefined') {
  window.AppLogger = Object.assign(window.AppLogger || {}, logger);
}

/* ---------- 16. 預設匯出 ---------- */
export default logger;
