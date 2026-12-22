/* =========================================================
 * src/utils/json.js — JSON 通用工具（方案一）
 * ---------------------------------------------------------
 * 職責：
 *   1. 安全解析：safeJsonParse（去 BOM、回傳 fallback 或結果物件）
 *   2. 安全序列化：safeJsonStringify（循環引用、BigInt、Date）
 *   3. 格式化：prettyJson、compactJson
 *   4. 物件工具：isPlainObject、deepClone、deepFreeze
 *   5. 設定合併：deepMerge（支援陣列替換 / 合併）
 *   6. 比較：deepEqual
 *   7. 路徑存取：getByPath、hasByPath、setByPath、deleteByPath
 *   8. 清理資料：sanitizeForJson（移除 undefined / 函式 / Symbol，
 *      Date → ISO，NaN/Infinity → null）
 *   9. 匯出檔輔助：
 *        createExportEnvelope()
 *        parseExportEnvelope()
 *        validateExportEnvelope()
 *        buildBackupFilename()
 *  10. 瀏覽器輔助：downloadJson、readFileAsJson、readFileAsText、formatByteSize
 *
 * 設計原則：
 *   - 純函式為主，不 import 其他模組，避免循環依賴。
 *   - 不直接碰 IndexedDB；只處理 JS 物件與 JSON 文字。
 *   - 匯出檔外層結構與 ExportBundleModel、sample-export.json 一致：
 *       { schema_version, exported_at, app_version, base_currency, data }
 *
 * 注意：
 *   - 這是 ES module，需用 <script type="module"> 載入。
 *   - 已同時掛載 window.AppJson，方便自包含 HTML 使用。
 * ========================================================= */

/* ---------- 常數 ---------- */
export const UTF8_BOM = '\uFEFF';
export const DEFAULT_INDENT = 2;
export const DEFAULT_APP_VERSION = '0.1.0';
export const DEFAULT_SCHEMA_VERSION = 1;
export const DEFAULT_BASE_CURRENCY = 'HKD';

export const EXPORT_DATA_KEYS = Object.freeze([
  'settings',
  'countries',
  'stores',
  'products',
  'exchange_rates',
  'transactions',
  'price_observations',
]);

const CIRCULAR_TEXT = '[Circular]';

/* ---------- 1. BOM ---------- */
export function hasBom(text) {
  return typeof text === 'string' && text.charCodeAt(0) === 0xFEFF;
}

export function stripBom(text) {
  if (typeof text !== 'string') return '';
  return hasBom(text) ? text.slice(1) : text;
}

export function addBom(text) {
  const s = typeof text === 'string' ? text : String(text ?? '');
  return hasBom(s) ? s : UTF8_BOM + s;
}

/* ---------- 2. 型別判斷 ---------- */
export function isPlainObject(value) {
  if (value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function isJsonPrimitive(value) {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  );
}

export function isThenable(value) {
  return !!value && (typeof value === 'object' || typeof value === 'function') &&
    typeof value.then === 'function';
}

/* ---------- 3. 清理資料（保證可序列化） ---------- */

/**
 * 遞迴清理成純 JSON 相容資料：
 *   - Date → ISO 字串
 *   - Map → plain object（key 轉字串）
 *   - Set → array
 *   - undefined / function / symbol → 省略（物件）或 null（陣列）
 *   - NaN / Infinity / -Infinity → null
 *   - BigInt → 字串
 *   - 循環引用 → '[Circular]'（或依 handleCircular 處理）
 *
 * @param {*} value
 * @param {Object} [options]
 * @param {'string'|'omit'|'throw'} [options.handleCircular='string']
 * @param {boolean} [options.keepUndefinedInArrays=false]
 * @returns {*}
 */
export function sanitizeForJson(value, options = {}) {
  const {
    handleCircular = 'string',
    keepUndefinedInArrays = false,
  } = options;

  const seen = new WeakSet();

  function walk(val) {
    if (val === null) return null;

    const t = typeof val;

    if (t === 'string' || t === 'boolean') return val;

    if (t === 'number') {
      return Number.isFinite(val) ? val : null;
    }

    if (t === 'bigint') return val.toString();

    if (t === 'undefined' || t === 'function' || t === 'symbol') {
      return undefined;
    }

    if (t !== 'object') return String(val);

    if (val instanceof Date) {
      return Number.isNaN(val.getTime()) ? null : val.toISOString();
    }

    if (val instanceof RegExp) {
      return val.toString();
    }

    if (val instanceof Error) {
      return {
        name: val.name,
        message: val.message,
      };
    }

    if (seen.has(val)) {
      if (handleCircular === 'throw') {
        throw new Error('無法序列化：偵測到循環引用');
      }
      if (handleCircular === 'omit') return undefined;
      return CIRCULAR_TEXT;
    }

    seen.add(val);

    try {
      if (Array.isArray(val)) {
        const out = [];
        for (const item of val) {
          const cleaned = walk(item);
          if (cleaned === undefined) {
            out.push(keepUndefinedInArrays ? null : null);
          } else {
            out.push(cleaned);
          }
        }
        return out;
      }

      if (val instanceof Map) {
        const obj = {};
        for (const [k, v] of val.entries()) {
          const cleaned = walk(v);
          if (cleaned !== undefined) {
            obj[String(k)] = cleaned;
          }
        }
        return obj;
      }

      if (val instanceof Set) {
        const arr = [];
        for (const item of val) {
          const cleaned = walk(item);
          arr.push(cleaned === undefined ? null : cleaned);
        }
        return arr;
      }

      if (val instanceof ArrayBuffer || ArrayBuffer.isView(val)) {
        try {
          return Array.from(new Uint8Array(val));
        } catch {
          return undefined;
        }
      }

      // Plain object（或自訂類別實例，只取自有可列舉屬性）
      const out = {};
      for (const key of Object.keys(val)) {
        const cleaned = walk(val[key]);
        if (cleaned !== undefined) {
          out[key] = cleaned;
        }
      }
      return out;
    } finally {
      seen.delete(val);
    }
  }

  return walk(value);
}

/* ---------- 4. 安全解析 ---------- */

/**
 * 安全 JSON.parse
 *
 * @param {string} text
 * @param {*} [fallback=null]
 * @param {Object} [options]
 * @param {boolean} [options.returnResult=false]
 *        若為 true，回傳 { ok, value, error }；否則回傳 value 或 fallback
 * @param {boolean} [options.stripBOM=true]
 * @returns {*} 或 { ok:boolean, value:*, error:Error|null }
 */
export function safeJsonParse(text, fallback = null, options = {}) {
  const {
    returnResult = false,
    stripBOM = true,
  } = options;

  if (text === null || text === undefined) {
    if (returnResult) {
      return { ok: false, value: fallback, error: new Error('JSON 文字為空') };
    }
    return fallback;
  }

  let str;
  try {
    str = typeof text === 'string' ? text : String(text);
  } catch {
    if (returnResult) {
      return { ok: false, value: fallback, error: new Error('無法轉為字串') };
    }
    return fallback;
  }

  if (stripBOM) str = stripBom(str);

  if (!str.trim()) {
    if (returnResult) {
      return { ok: false, value: fallback, error: new Error('JSON 文字為空') };
    }
    return fallback;
  }

  try {
    const value = JSON.parse(str);
    if (returnResult) {
      return { ok: true, value, error: null };
    }
    return value;
  } catch (err) {
    if (returnResult) {
      return { ok: false, value: fallback, error: err };
    }
    return fallback;
  }
}

/* ---------- 5. 安全序列化 ---------- */

/**
 * 安全 JSON.stringify
 * 會先呼叫 sanitizeForJson，並處理循環引用與 BigInt。
 *
 * @param {*} value
 * @param {number|string} [space=0]
 * @param {Object} [options]
 * @param {'string'|'omit'|'throw'} [options.handleCircular='string']
 * @param {boolean} [options.returnResult=false]
 * @returns {string|null} 或 { ok:boolean, value:string|null, error:Error|null }
 */
export function safeJsonStringify(value, space = 0, options = {}) {
  const {
    handleCircular = 'string',
    returnResult = false,
  } = options;

  try {
    const cleaned = sanitizeForJson(value, { handleCircular });
    const str = JSON.stringify(cleaned, null, space);

    if (returnResult) {
      return { ok: true, value: str, error: null };
    }
    return str === undefined ? null : str;
  } catch (err) {
    if (returnResult) {
      return { ok: false, value: null, error: err };
    }
    return null;
  }
}

/**
 * 美化 JSON（預設 2 空格）
 */
export function prettyJson(value, space = DEFAULT_INDENT) {
  const str = safeJsonStringify(value, space);
  return str === null ? '' : str;
}

/**
 * 壓縮 JSON（無空白）
 */
export function compactJson(value) {
  const str = safeJsonStringify(value, 0);
  return str === null ? '' : str;
}

/* ---------- 6. 深層複製 / 凍結 ---------- */

export function deepClone(value) {
  if (value === null || typeof value !== 'object') return value;

  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch {
      // fall through
    }
  }

  if (value instanceof Date) {
    return new Date(value.getTime());
  }

  if (Array.isArray(value)) {
    return value.map((v) => deepClone(v));
  }

  if (value instanceof Map) {
    const m = new Map();
    for (const [k, v] of value.entries()) {
      m.set(deepClone(k), deepClone(v));
    }
    return m;
  }

  if (value instanceof Set) {
    const s = new Set();
    for (const v of value.values()) {
      s.add(deepClone(v));
    }
    return s;
  }

  const out = {};
  for (const key of Object.keys(value)) {
    out[key] = deepClone(value[key]);
  }
  return out;
}

export function deepFreeze(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Object.isFrozen(value)) return value;

  try {
    Object.freeze(value);
  } catch {
    return value;
  }

  for (const key of Object.keys(value)) {
    const v = value[key];
    if (v && typeof v === 'object') {
      deepFreeze(v);
    }
  }
  return value;
}

/* ---------- 7. 深層合併 ---------- */

/**
 * 深層合併（回傳新物件，不修改 base 與 override）
 *
 * @param {*} base
 * @param {*} override
 * @param {Object} [options]
 * @param {'replace'|'concat'|'mergeByIndex'} [options.arrayStrategy='replace']
 * @param {boolean} [options.ignoreUndefined=true]
 * @returns {*}
 */
export function deepMerge(base, override, options = {}) {
  const {
    arrayStrategy = 'replace',
    ignoreUndefined = true,
  } = options;

  if (override === undefined) return deepClone(base);
  if (override === null) return null;

  if (Array.isArray(base) && Array.isArray(override)) {
    if (arrayStrategy === 'concat') {
      return [...deepClone(base), ...deepClone(override)];
    }
    if (arrayStrategy === 'mergeByIndex') {
      const len = Math.max(base.length, override.length);
      const out = [];
      for (let i = 0; i < len; i++) {
        if (i >= override.length) {
          out.push(deepClone(base[i]));
        } else if (i >= base.length) {
          out.push(deepClone(override[i]));
        } else {
          out.push(deepMerge(base[i], override[i], options));
        }
      }
      return out;
    }
    return deepClone(override);
  }

  if (Array.isArray(override)) return deepClone(override);
  if (Array.isArray(base)) return deepClone(override);

  if (isPlainObject(base) && isPlainObject(override)) {
    const out = { ...deepClone(base) };

    for (const key of Object.keys(override)) {
      const ov = override[key];

      if (ignoreUndefined && ov === undefined) continue;

      if (
        Object.prototype.hasOwnProperty.call(out, key) &&
        (isPlainObject(out[key]) || Array.isArray(out[key])) &&
        (isPlainObject(ov) || Array.isArray(ov))
      ) {
        out[key] = deepMerge(out[key], ov, options);
      } else {
        out[key] = deepClone(ov);
      }
    }

    return out;
  }

  return deepClone(override);
}

/* ---------- 8. 深層比較 ---------- */

export function deepEqual(a, b) {
  if (Object.is(a, b)) return true;

  if (a === null || b === null) return false;
  if (typeof a !== typeof b) return false;

  if (a instanceof Date && b instanceof Date) {
    return a.getTime() === b.getTime();
  }

  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }

  if (isPlainObject(a) && isPlainObject(b)) {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    if (ka.length !== kb.length) return false;

    for (const key of ka) {
      if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
      if (!deepEqual(a[key], b[key])) return false;
    }
    return true;
  }

  return false;
}

/* ---------- 9. 路徑存取 ---------- */

function splitPath(path) {
  if (Array.isArray(path)) return path.map(String);
  return String(path ?? '')
    .replace(/\[(\d+)\]/g, '.$1')
    .split('.')
    .filter((seg) => seg !== '');
}

export function getByPath(obj, path, fallback = undefined) {
  const parts = splitPath(path);
  if (parts.length === 0) return obj === undefined ? fallback : obj;

  let cur = obj;
  for (const key of parts) {
    if (cur === null || cur === undefined) return fallback;
    if (typeof cur !== 'object' && typeof cur !== 'function') return fallback;
    if (!(key in Object(cur))) return fallback;
    cur = cur[key];
  }
  return cur === undefined ? fallback : cur;
}

export function hasByPath(obj, path) {
  const parts = splitPath(path);
  if (parts.length === 0) return false;

  let cur = obj;
  for (const key of parts) {
    if (cur === null || cur === undefined) return false;
    if (typeof cur !== 'object' && typeof cur !== 'function') return false;
    if (!Object.prototype.hasOwnProperty.call(cur, key)) return false;
    cur = cur[key];
  }
  return true;
}

/**
 * 設定路徑值
 * @param {Object} obj
 * @param {string|string[]} path
 * @param {*} value
 * @param {Object} [options]
 * @param {boolean} [options.immutable=false] 回傳新物件，不修改原物件
 * @returns {Object}
 */
export function setByPath(obj, path, value, options = {}) {
  const { immutable = false } = options;
  const parts = splitPath(path);

  if (parts.length === 0) return obj;

  if (immutable) {
    const rootClone = isPlainObject(obj) ? { ...obj } : Array.isArray(obj) ? [...obj] : {};
    let cur = rootClone;

    for (let i = 0; i < parts.length - 1; i++) {
      const key = parts[i];
      const nextIsIndex = /^\d+$/.test(parts[i + 1]);
      const existing = cur[key];

      if (isPlainObject(existing)) {
        cur[key] = { ...existing };
      } else if (Array.isArray(existing)) {
        cur[key] = [...existing];
      } else {
        cur[key] = nextIsIndex ? [] : {};
      }
      cur = cur[key];
    }

    const last = parts[parts.length - 1];
    cur[last] = value;
    return rootClone;
  }

  let cur = isPlainObject(obj) || Array.isArray(obj) ? obj : {};
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i];
    const nextIsIndex = /^\d+$/.test(parts[i + 1]);
    if (cur[key] === null || typeof cur[key] !== 'object') {
      cur[key] = nextIsIndex ? [] : {};
    }
    cur = cur[key];
  }
  cur[parts[parts.length - 1]] = value;
  return cur;
}

export function deleteByPath(obj, path, options = {}) {
  const { immutable = false } = options;
  const parts = splitPath(path);
  if (parts.length === 0) return obj;

  const target = immutable ? deepClone(obj) : obj;
  let cur = target;

  for (let i = 0; i < parts.length - 1; i++) {
    if (cur === null || typeof cur !== 'object') return target;
    cur = cur[parts[i]];
  }

  if (cur && typeof cur === 'object') {
    delete cur[parts[parts.length - 1]];
  }
  return target;
}

/* ---------- 10. 匯出檔輔助 ---------- */

/**
 * 建立標準匯出外層：
 *   { schema_version, exported_at, app_version, base_currency, data }
 *
 * @param {Object} data
 * @param {Object} [meta]
 * @returns {Object}
 */
export function createExportEnvelope(data = {}, meta = {}) {
  const src = data && typeof data === 'object' ? data : {};

  const normalizedData = {};
  for (const key of EXPORT_DATA_KEYS) {
    normalizedData[key] = Array.isArray(src[key]) ? deepClone(src[key]) : [];
  }

  // 保留未知的 data 欄位（若未來有新增）
  for (const key of Object.keys(src)) {
    if (!EXPORT_DATA_KEYS.includes(key)) {
      normalizedData[key] = sanitizeForJson(src[key]);
    }
  }

  return {
    schema_version: meta.schema_version ?? DEFAULT_SCHEMA_VERSION,
    exported_at: meta.exported_at || new Date().toISOString(),
    app_version: meta.app_version || DEFAULT_APP_VERSION,
    base_currency: meta.base_currency || DEFAULT_BASE_CURRENCY,
    data: normalizedData,
  };
}

/**
 * 解析並驗證匯出 JSON（字串或物件皆可）
 * 回傳 { ok, envelope, errors, warnings }
 */
export function parseExportEnvelope(input, options = {}) {
  const errors = [];
  const warnings = [];

  let raw = input;

  if (typeof input === 'string') {
    const res = safeJsonParse(input, null, { returnResult: true });
    if (!res.ok) {
      return {
        ok: false,
        envelope: null,
        errors: [{ code: 'INVALID_JSON', message: 'JSON 格式錯誤', detail: String(res.error?.message || '') }],
        warnings,
      };
    }
    raw = res.value;
  }

  if (!isPlainObject(raw)) {
    return {
      ok: false,
      envelope: null,
      errors: [{ code: 'INVALID_ROOT', message: '匯出檔最外層必須是物件' }],
      warnings,
    };
  }

  if (raw.schema_version === undefined || raw.schema_version === null) {
    errors.push({ code: 'MISSING_SCHEMA_VERSION', message: '缺少 schema_version' });
  } else if (typeof raw.schema_version !== 'number' || !Number.isFinite(raw.schema_version)) {
    errors.push({ code: 'INVALID_SCHEMA_VERSION', message: 'schema_version 必須是數字' });
  } else if (raw.schema_version > (options.maxSchemaVersion ?? DEFAULT_SCHEMA_VERSION)) {
    warnings.push({
      code: 'NEWER_SCHEMA_VERSION',
      message: `匯出檔版本 ${raw.schema_version} 高於目前支援版本 ${options.maxSchemaVersion ?? DEFAULT_SCHEMA_VERSION}`,
    });
  }

  if (!isPlainObject(raw.data)) {
    errors.push({ code: 'MISSING_DATA', message: '缺少 data 區塊或格式錯誤' });
  } else {
    for (const key of EXPORT_DATA_KEYS) {
      if (raw.data[key] === undefined) {
        warnings.push({ code: 'MISSING_SECTION', message: `data.${key} 不存在，匯入時視為空陣列` });
      } else if (!Array.isArray(raw.data[key])) {
        errors.push({ code: 'INVALID_SECTION', message: `data.${key} 必須是陣列` });
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, envelope: null, errors, warnings };
  }

  const envelope = createExportEnvelope(raw.data, {
    schema_version: raw.schema_version,
    exported_at: raw.exported_at,
    app_version: raw.app_version,
    base_currency: raw.base_currency,
  });

  return { ok: true, envelope, errors, warnings };
}

export function validateExportEnvelope(input, options = {}) {
  const res = parseExportEnvelope(input, options);
  return {
    ok: res.ok,
    errors: res.errors,
    warnings: res.warnings,
  };
}

/**
 * 產生備份檔名：
 *   expense-tracker-backup-2026-12-21.json
 */
export function buildBackupFilename(prefix = 'expense-tracker', date = new Date(), suffix = 'backup') {
  const d = date instanceof Date ? date : new Date(date);
  const valid = Number.isNaN(d.getTime()) ? new Date() : d;
  const y = valid.getFullYear();
  const m = String(valid.getMonth() + 1).padStart(2, '0');
  const day = String(valid.getDate()).padStart(2, '0');
  const hh = String(valid.getHours()).padStart(2, '0');
  const mm = String(valid.getMinutes()).padStart(2, '0');
  const ss = String(valid.getSeconds()).padStart(2, '0');

  const parts = [prefix, suffix, `${y}-${m}-${day}`, `${hh}${mm}${ss}`].filter(Boolean);
  return `${parts.join('-')}.json`;
}

/* ---------- 11. 瀏覽器輔助 ---------- */

/**
 * 下載 JSON 檔
 * @param {string} filename
 * @param {*} data
 * @param {Object} [options]
 * @param {boolean} [options.pretty=true]
 * @param {number} [options.space=2]
 * @param {boolean} [options.includeBom=false]
 * @param {string} [options.mime='application/json;charset=utf-8;']
 * @returns {boolean}
 */
export function downloadJson(filename, data, options = {}) {
  const {
    pretty = true,
    space = DEFAULT_INDENT,
    includeBom = false,
    mime = 'application/json;charset=utf-8;',
  } = options;

  if (typeof document === 'undefined' || typeof Blob === 'undefined') {
    return false;
  }

  try {
    const json = pretty ? prettyJson(data, space) : compactJson(data);
    if (!json) return false;

    const content = includeBom ? addBom(json) : json;
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = filename || buildBackupFilename();
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch (err) {
    console.error('[json] downloadJson 失敗:', err);
    return false;
  }
}

/**
 * 讀取檔案為文字
 */
export function readFileAsText(file, encoding = 'utf-8') {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('未提供檔案'));
      return;
    }

    if (typeof file.text === 'function') {
      file.text().then(resolve).catch(reject);
      return;
    }

    if (typeof FileReader === 'undefined') {
      reject(new Error('此環境不支援 FileReader'));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error || new Error('讀取檔案失敗'));
    reader.readAsText(file, encoding);
  });
}

/**
 * 讀取檔案並解析為 JSON
 * 回傳 { ok, value, error }
 */
export async function readFileAsJson(file, options = {}) {
  try {
    const text = await readFileAsText(file, options.encoding || 'utf-8');
    const res = safeJsonParse(text, null, { returnResult: true, stripBOM: true });
    return res;
  } catch (err) {
    return { ok: false, value: null, error: err };
  }
}

/**
 * 位元組大小格式化：1536 → "1.5 KB"
 */
export function formatByteSize(bytes, decimals = 1) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n === 0) return '0 B';

  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  const value = n / Math.pow(1024, i);
  const d = i === 0 ? 0 : Math.max(0, Math.floor(Number(decimals) || 0));
  return `${value.toFixed(d)} ${units[i]}`;
}

/* ---------- 12. 掛載到 window ---------- */
if (typeof window !== 'undefined') {
  window.AppJson = Object.assign(window.AppJson || {}, {
    UTF8_BOM,
    DEFAULT_INDENT,
    DEFAULT_APP_VERSION,
    DEFAULT_SCHEMA_VERSION,
    DEFAULT_BASE_CURRENCY,
    EXPORT_DATA_KEYS,

    hasBom,
    stripBom,
    addBom,

    isPlainObject,
    isJsonPrimitive,
    isThenable,

    sanitizeForJson,
    safeJsonParse,
    safeJsonStringify,
    prettyJson,
    compactJson,

    deepClone,
    deepFreeze,
    deepMerge,
    deepEqual,

    getByPath,
    hasByPath,
    setByPath,
    deleteByPath,

    createExportEnvelope,
    parseExportEnvelope,
    validateExportEnvelope,
    buildBackupFilename,

    downloadJson,
    readFileAsText,
    readFileAsJson,
    formatByteSize,
  });
}

/* ---------- 13. 預設匯出 ---------- */
export default {
  UTF8_BOM,
  DEFAULT_INDENT,
  DEFAULT_APP_VERSION,
  DEFAULT_SCHEMA_VERSION,
  DEFAULT_BASE_CURRENCY,
  EXPORT_DATA_KEYS,

  hasBom,
  stripBom,
  addBom,

  isPlainObject,
  isJsonPrimitive,
  isThenable,

  sanitizeForJson,
  safeJsonParse,
  safeJsonStringify,
  prettyJson,
  compactJson,

  deepClone,
  deepFreeze,
  deepMerge,
  deepEqual,

  getByPath,
  hasByPath,
  setByPath,
  deleteByPath,

  createExportEnvelope,
  parseExportEnvelope,
  validateExportEnvelope,
  buildBackupFilename,

  downloadJson,
  readFileAsText,
  readFileAsJson,
  formatByteSize,
};
