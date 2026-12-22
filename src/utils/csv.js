/* =========================================================
 * src/utils/csv.js — CSV 產生與解析工具（方案一）
 * ---------------------------------------------------------
 * 職責：
 *   1. 欄位轉義（RFC 4180）：逗號、雙引號、CR/LF
 *   2. 二維陣列 / 物件陣列 → CSV 字串
 *   3. CSV 字串 → 二維陣列 / 物件陣列
 *   4. UTF-8 BOM 處理（Excel 開中文 CSV 不亂碼）
 *   5. 分隔符偵測（, / ; / Tab）
 *   6. 瀏覽器輔助：downloadCsv、readFileAsText
 *   7. 領域輔助：transactionsToCsv、priceObservationsToCsv
 *   8. 選項：CRLF/LF、是否加 BOM、空值表示、欄位順序、
 *      是否保留空行、是否防 Excel 公式注入（預設關閉）
 *
 * 設計原則：
 *   - 純函式為主，不依賴 DOM；只有 downloadCsv / readFileAsText 碰瀏覽器 API。
 *   - 不 import 其他模組，避免循環依賴；可獨立單元測試。
 *   - 金額欄位預設輸出「整數最小單位」與「主單位字串」兩種，
 *     由呼叫端決定 columns。
 *
 * 注意：
 *   - 這是 ES module，需用 <script type="module"> 載入。
 *   - 已同時掛載 window.AppCsv，方便自包含 HTML 使用。
 *   - 匯出資料是附加功能；完整備份與遷移仍以 JSON 為主。
 * ========================================================= */

/* ---------- 常數 ---------- */
export const UTF8_BOM = '\uFEFF';
export const DEFAULT_SEPARATOR = ',';
export const DEFAULT_LINE_ENDING = '\r\n';
export const DEFAULT_NULL_TEXT = '';

/* 可能被 Excel 當作公式的開頭 */
const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/* ---------- 1. BOM 與文字前處理 ---------- */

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

/* ---------- 2. 欄位轉義 ---------- */

/**
 * 將單一值轉為 CSV 欄位字串（不含外層引號時就是原字串）
 * - null / undefined → nullText（預設 ''）
 * - Date → ISO 字串
 * - 物件 / 陣列 → JSON 字串
 * - 需要時自動加雙引號並轉義內部雙引號
 *
 * @param {*} value
 * @param {Object} [options]
 * @param {string} [options.separator=',']
 * @param {boolean} [options.quoteAll=false]      全部欄位都加引號
 * @param {string} [options.nullText='']          null/undefined 的替代文字
 * @param {boolean} [options.protectFormulas=false] 防 Excel 公式注入
 * @returns {string}
 */
export function escapeCsvField(value, options = {}) {
  const {
    separator = DEFAULT_SEPARATOR,
    quoteAll = false,
    nullText = DEFAULT_NULL_TEXT,
    protectFormulas = false,
  } = options;

  if (value === null || value === undefined) {
    return quoteAll ? `"${escapeQuotes(nullText)}"` : escapeQuotesIfNeeded(nullText, separator);
  }

  let s;

  if (value instanceof Date) {
    s = Number.isNaN(value.getTime()) ? '' : value.toISOString();
  } else if (typeof value === 'object') {
    try {
      s = JSON.stringify(value);
    } catch {
      s = String(value);
    }
  } else if (typeof value === 'boolean') {
    s = value ? 'true' : 'false';
  } else {
    s = String(value);
  }

  if (protectFormulas && typeof value === 'string' && FORMULA_PREFIX_RE.test(s)) {
    s = `'${s}`;
  }

  if (quoteAll) {
    return `"${escapeQuotes(s)}"`;
  }

  return escapeQuotesIfNeeded(s, separator);
}

function escapeQuotes(s) {
  return String(s).replace(/"/g, '""');
}

function escapeQuotesIfNeeded(s, separator) {
  const str = String(s);
  const needsQuote =
    str.includes('"') ||
    str.includes('\n') ||
    str.includes('\r') ||
    (separator && str.includes(separator));

  if (!needsQuote) return str;
  return `"${escapeQuotes(str)}"`;
}

/* ---------- 3. 陣列 / 物件 → CSV ---------- */

/**
 * 二維陣列 → CSV 字串
 *
 * @param {Array<Array<*>>} rows
 * @param {Object} [options]
 * @param {string} [options.separator=',']
 * @param {string} [options.lineEnding='\r\n']
 * @param {boolean} [options.includeBom=false]
 * @param {boolean} [options.quoteAll=false]
 * @param {boolean} [options.protectFormulas=false]
 * @returns {string}
 */
export function arrayToCsv(rows, options = {}) {
  const {
    separator = DEFAULT_SEPARATOR,
    lineEnding = DEFAULT_LINE_ENDING,
    includeBom = false,
    quoteAll = false,
    nullText = DEFAULT_NULL_TEXT,
    protectFormulas = false,
  } = options;

  const list = Array.isArray(rows) ? rows : [];
  const lines = list.map((row) => {
    const cells = Array.isArray(row) ? row : [row];
    return cells
      .map((cell) => escapeCsvField(cell, {
        separator,
        quoteAll,
        nullText,
        protectFormulas,
      }))
      .join(separator);
  });

  const body = lines.join(lineEnding);
  return includeBom ? addBom(body) : body;
}

/**
 * 欄位定義正規化：
 *   'date'                         → { key:'date', header:'date', format:null }
 *   { key:'amount', header:'金額' } → 原樣保留
 */
function normalizeColumn(col) {
  if (typeof col === 'string') {
    return { key: col, header: col, format: null };
  }
  if (col && typeof col === 'object') {
    const key = col.key ?? col.field ?? '';
    const header = col.header ?? col.label ?? key;
    const format = typeof col.format === 'function' ? col.format : null;
    return { key, header, format };
  }
  return { key: '', header: '', format: null };
}

/**
 * 物件陣列 → CSV 字串（含表頭列）
 *
 * @param {Array<Object>} objects
 * @param {Array<string|Object>} [columns]
 *        未提供時使用第一筆物件的 key 作為欄位與表頭。
 * @param {Object} [options]
 * @param {boolean} [options.includeHeader=true]
 * @param {string} [options.separator=',']
 * @param {string} [options.lineEnding='\r\n']
 * @param {boolean} [options.includeBom=false]
 * @param {boolean} [options.quoteAll=false]
 * @param {string} [options.nullText='']
 * @param {boolean} [options.protectFormulas=false]
 * @returns {string}
 */
export function objectsToCsv(objects, columns, options = {}) {
  const {
    includeHeader = true,
    separator = DEFAULT_SEPARATOR,
    lineEnding = DEFAULT_LINE_ENDING,
    includeBom = false,
    quoteAll = false,
    nullText = DEFAULT_NULL_TEXT,
    protectFormulas = false,
  } = options;

  const list = Array.isArray(objects) ? objects : [];

  let cols;
  if (Array.isArray(columns) && columns.length > 0) {
    cols = columns.map(normalizeColumn);
  } else {
    const keys = new Set();
    for (const obj of list) {
      if (obj && typeof obj === 'object') {
        for (const k of Object.keys(obj)) keys.add(k);
      }
    }
    cols = Array.from(keys).map((k) => ({ key: k, header: k, format: null }));
  }

  const rows = [];

  if (includeHeader) {
    rows.push(cols.map((c) => c.header));
  }

  for (const obj of list) {
    const row = cols.map((col) => {
      const raw = obj ? obj[col.key] : undefined;
      if (col.format) {
        try {
          return col.format(raw, obj);
        } catch {
          return raw;
        }
      }
      return raw;
    });
    rows.push(row);
  }

  return arrayToCsv(rows, {
    separator,
    lineEnding,
    includeBom,
    quoteAll,
    nullText,
    protectFormulas,
  });
}

/* ---------- 4. 分隔符偵測 ---------- */

/**
 * 依第一行（或前幾行）偵測分隔符：, / ; / Tab
 */
export function detectDelimiter(csvText) {
  const text = stripBom(String(csvText ?? ''));
  if (!text) return DEFAULT_SEPARATOR;

  const lines = text.split(/\r\n|\n|\r/).filter((l) => l.trim().length > 0);
  const sample = lines.slice(0, 5);

  const candidates = [',', ';', '\t'];
  let best = DEFAULT_SEPARATOR;
  let bestCount = -1;

  for (const sep of candidates) {
    let count = 0;
    for (const line of sample) {
      count += countDelimiterOutsideQuotes(line, sep);
    }
    if (count > bestCount) {
      bestCount = count;
      best = sep;
    }
  }

  return bestCount > 0 ? best : DEFAULT_SEPARATOR;
}

function countDelimiterOutsideQuotes(line, delimiter) {
  let inQuotes = false;
  let count = 0;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && ch === delimiter) {
      count++;
    }
  }
  return count;
}

/* ---------- 5. CSV → 二維陣列 / 物件 ---------- */

/**
 * 解析 CSV 字串為二維陣列
 * 支援：
 *   - 引號欄位
 *   - 欄位內換行
 *   - 引號內雙引號轉義（"" → "）
 *   - CRLF / LF / CR 行結束
 *   - 開頭 UTF-8 BOM 自動移除
 *
 * @param {string} csvText
 * @param {Object} [options]
 * @param {string} [options.separator]          未提供則自動偵測
 * @param {boolean} [options.preserveEmptyLines=false]
 * @param {boolean} [options.trim=false]        欄位 trim
 * @returns {Array<Array<string>>}
 */
export function parseCsv(csvText, options = {}) {
  const {
    separator,
    preserveEmptyLines = false,
    trim = false,
  } = options;

  const text = stripBom(String(csvText ?? ''));
  if (!text) return [];

  const sep = separator || detectDelimiter(text);

  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  const len = text.length;

  const pushRow = () => {
    const isEmpty = row.length === 1 && row[0] === '' && field === '';
    if (!preserveEmptyLines && isEmpty) {
      row = [];
      field = '';
      return;
    }
    row.push(field);
    rows.push(row.map((c) => (trim ? c.trim() : c)));
    row = [];
    field = '';
  };

  while (i < len) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }

    if (ch === '"') {
      if (field === '') {
        inQuotes = true;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }

    if (ch === sep) {
      row.push(trim ? field.trim() : field);
      field = '';
      i++;
      continue;
    }

    if (ch === '\r') {
      // CRLF 或 CR
      if (text[i + 1] === '\n') {
        i += 2;
      } else {
        i++;
      }
      pushRow();
      continue;
    }

    if (ch === '\n') {
      i++;
      pushRow();
      continue;
    }

    field += ch;
    i++;
  }

  // 最後一個欄位 / 列
  if (field !== '' || row.length > 0) {
    pushRow();
  }

  return rows;
}

/**
 * 解析 CSV 為物件陣列（使用第一列作為表頭）
 *
 * @param {string} csvText
 * @param {Object} [options]
 * @param {string} [options.separator]
 * @param {boolean} [options.trim=false]
 * @param {boolean} [options.skipEmptyRows=true]
 * @param {boolean} [options.autoType=false] 嘗試轉數字 / null / boolean
 * @returns {Array<Object>}
 */
export function parseCsvToObjects(csvText, options = {}) {
  const {
    separator,
    trim = false,
    skipEmptyRows = true,
    autoType = false,
  } = options;

  const rows = parseCsv(csvText, { separator, trim });
  if (rows.length === 0) return [];

  const header = rows[0].map((h) => String(h ?? '').trim());
  if (header.length === 0) return [];

  const out = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];

    if (skipEmptyRows && row.every((c) => String(c ?? '').trim() === '')) {
      continue;
    }

    const obj = {};
    for (let c = 0; c < header.length; c++) {
      const key = header[c];
      if (!key) continue;
      const raw = row[c] !== undefined ? row[c] : '';
      obj[key] = autoType ? coerceType(raw) : raw;
    }
    out.push(obj);
  }

  return out;
}

function coerceType(raw) {
  if (typeof raw !== 'string') return raw;
  const s = raw.trim();
  if (s === '') return '';
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'null') return null;
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (Number.isFinite(n)) return n;
  }
  return raw;
}

/* ---------- 6. 瀏覽器輔助 ---------- */

/**
 * 下載 CSV 字串為檔案
 *
 * @param {string} filename
 * @param {string} csvText
 * @param {Object} [options]
 * @param {boolean} [options.includeBom=true]  預設加 BOM，Excel 中文不亂碼
 * @param {string} [options.mime='text/csv;charset=utf-8;']
 * @returns {boolean}
 */
export function downloadCsv(filename, csvText, options = {}) {
  const {
    includeBom = true,
    mime = 'text/csv;charset=utf-8;',
  } = options;

  if (typeof document === 'undefined' || typeof Blob === 'undefined') {
    return false;
  }

  try {
    const content = includeBom ? addBom(String(csvText ?? '')) : String(csvText ?? '');
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = filename || `export-${Date.now()}.csv`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch (err) {
    console.error('[csv] downloadCsv 失敗:', err);
    return false;
  }
}

/**
 * 讀取使用者選擇的檔案為文字（預設 UTF-8）
 * @param {File|Blob} file
 * @param {string} [encoding='utf-8']
 * @returns {Promise<string>}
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

/* ---------- 7. 領域 CSV 輔助 ---------- */

/**
 * 交易 → CSV
 * 預設欄位與 transactions.html 列表一致，另含分類、子分類、渠道、平台、
 * 原幣、匯率、HKD 折算、備註。
 *
 * @param {Array<Object>} transactions
 * @param {Object} [options]
 * @param {boolean} [options.includeDeleted=false]
 * @param {boolean} [options.includeBom=false]
 * @param {string} [options.separator=',']
 * @returns {string}
 */
export function transactionsToCsv(transactions = [], options = {}) {
  const {
    includeDeleted = false,
    includeBom = false,
    separator = DEFAULT_SEPARATOR,
    lineEnding = DEFAULT_LINE_ENDING,
    protectFormulas = false,
  } = options;

  const rows = (transactions || []).filter((t) => {
    if (!t) return false;
    if (!includeDeleted && t.deleted_at) return false;
    return true;
  });

  const columns = [
    { key: 'id', header: 'ID' },
    { key: 'date', header: '日期' },
    { key: 'type', header: '類型' },
    { key: 'category', header: '分類' },
    { key: 'subcategory', header: '子分類' },
    { key: 'channel', header: '渠道' },
    { key: 'platform', header: '平台' },
    { key: 'store_name', header: '店名' },
    { key: 'product_name', header: '產品名' },
    { key: 'original_currency', header: '原幣' },
    { key: 'original_amount_minor', header: '原幣金額（最小單位）' },
    { key: 'original_amount', header: '原幣金額', format: (_, row) => majorFromMinor(row.original_amount_minor, row.original_currency) },
    { key: 'exchange_rate', header: '匯率' },
    { key: 'base_currency', header: '基準幣' },
    { key: 'base_amount_minor', header: 'HKD 折算（最小單位）' },
    { key: 'base_amount', header: 'HKD 折算', format: (_, row) => majorFromMinor(row.base_amount_minor, row.base_currency || 'HKD') },
    { key: 'shipping_fee_minor', header: '運費（最小單位）' },
    { key: 'quantity', header: '數量' },
    { key: 'note', header: '備註' },
    { key: 'deleted_at', header: '刪除時間' },
  ];

  return objectsToCsv(rows, columns, {
    includeHeader: true,
    separator,
    lineEnding,
    includeBom,
    quoteAll: false,
    protectFormulas,
  });
}

/**
 * 物價觀察 → CSV
 */
export function priceObservationsToCsv(observations = [], options = {}) {
  const {
    includeDeleted = false,
    includeBom = false,
    separator = DEFAULT_SEPARATOR,
    lineEnding = DEFAULT_LINE_ENDING,
    protectFormulas = false,
  } = options;

  const rows = (observations || []).filter((o) => {
    if (!o) return false;
    if (!includeDeleted && o.deleted_at) return false;
    return true;
  });

  const columns = [
    { key: 'id', header: 'ID' },
    { key: 'date', header: '日期' },
    { key: 'product_id', header: '商品 ID' },
    { key: 'product_name', header: '商品' },
    { key: 'product_spec', header: '規格' },
    { key: 'product_unit', header: '單位' },
    { key: 'store_id', header: '店鋪 ID' },
    { key: 'store_name', header: '店名' },
    { key: 'country_code', header: '國家/地區' },
    { key: 'original_currency', header: '原幣' },
    { key: 'original_amount_minor', header: '原幣金額（最小單位）' },
    { key: 'original_amount', header: '原幣金額', format: (_, row) => majorFromMinor(row.original_amount_minor, row.original_currency) },
    { key: 'exchange_rate', header: '匯率' },
    { key: 'base_currency', header: '基準幣' },
    { key: 'base_amount_minor', header: 'HKD 折算（最小單位）' },
    { key: 'base_amount', header: 'HKD 折算', format: (_, row) => majorFromMinor(row.base_amount_minor, row.base_currency || 'HKD') },
    { key: 'note', header: '備註' },
    { key: 'deleted_at', header: '刪除時間' },
  ];

  return objectsToCsv(rows, columns, {
    includeHeader: true,
    separator,
    lineEnding,
    includeBom,
    quoteAll: false,
    protectFormulas,
  });
}

function majorFromMinor(minor, currency = 'HKD') {
  const n = Number(minor);
  if (!Number.isFinite(n)) return '';
  const zeroDecimal = currency === 'JPY' || currency === 'KRW' || currency === 'VND';
  if (zeroDecimal) return String(Math.round(n));
  return (n / 100).toFixed(2);
}

/* ---------- 8. 掛載到 window ---------- */
if (typeof window !== 'undefined') {
  window.AppCsv = Object.assign(window.AppCsv || {}, {
    UTF8_BOM,
    DEFAULT_SEPARATOR,
    DEFAULT_LINE_ENDING,

    hasBom,
    stripBom,
    addBom,

    escapeCsvField,
    arrayToCsv,
    objectsToCsv,

    detectDelimiter,
    parseCsv,
    parseCsvToObjects,

    downloadCsv,
    readFileAsText,

    transactionsToCsv,
    priceObservationsToCsv,
  });
}

/* ---------- 9. 預設匯出 ---------- */
export default {
  UTF8_BOM,
  DEFAULT_SEPARATOR,
  DEFAULT_LINE_ENDING,

  hasBom,
  stripBom,
  addBom,

  escapeCsvField,
  arrayToCsv,
  objectsToCsv,

  detectDelimiter,
  parseCsv,
  parseCsvToObjects,

  downloadCsv,
  readFileAsText,

  transactionsToCsv,
  priceObservationsToCsv,
};
