/* =========================================================
 * src/domain/ids.js — ID 與標準化鍵工具（方案一）
 * ---------------------------------------------------------
 * 職責：
 *   1. UUID v4 產生與驗證（crypto.randomUUID + fallback）
 *   2. 短 ID、隨機 hex、時間戳 ID、前綴 ID
 *   3. 穩定短 ID（deterministic，用於去重 / 快取 / 匯入映射）
 *   4. 複合鍵 / 指紋：
 *        productKey              name|spec|unit
 *        storeKey                name|country_code
 *        transactionFingerprint  date|store|product|currency|amount_minor
 *        priceFingerprint        date|product|spec|store|country
 *   5. 衝突處理 ensureUniqueId、序號產生器
 *   6. ID 解析 parseId、格式驗證
 *   7. 鍵片段正規化 normalizeKeyPart（NFKC / trim / 空白壓縮 / 可選小寫）
 *
 * 設計原則：
 *   - 預設不改變既有 key 格式：productKey / storeKey /
 *     transactionFingerprint / priceFingerprint 預設只 trim，
 *     與現有 prices.html、transactions.html、models.js 一致。
 *   - 需要更強標準化時，傳 { normalize: true, lower: true }。
 *   - 主鍵仍建議使用 UUID（uuidV4），帶前綴 ID 用於匯入、
 *     備份、臨時實體或未來可自由選主鍵的倉庫。
 *
 * 注意：
 *   - 這是 ES module，需用 <script type="module"> 載入。
 *   - 已同時掛載 window.AppIds，方便自包含 HTML 的內聯 script 使用。
 * ========================================================= */

/* ---------- 前綴常數 ---------- */
export const ID_PREFIX = Object.freeze({
  TRANSACTION: 'tx',
  PRICE_OBSERVATION: 'po',
  PRODUCT: 'prd',
  STORE: 'str',
  COUNTRY: 'cty',
  EXCHANGE_RATE: 'fx',
  SETTING: 'set',
  META: 'meta',
  IMPORT: 'imp',
  BACKUP: 'bak',
  GENERIC: 'id',
});

const SHORT_ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PREFIXED_RE = /^[a-zA-Z][a-zA-Z0-9]*_[A-Za-z0-9_-]+$/;

/* ---------- 隨機來源 ---------- */
function getCrypto() {
  if (typeof globalThis !== 'undefined' && globalThis.crypto) return globalThis.crypto;
  if (typeof self !== 'undefined' && self.crypto) return self.crypto;
  if (typeof window !== 'undefined' && window.crypto) return window.crypto;
  return null;
}

function randomBytes(length) {
  const len = Math.max(0, Math.floor(Number(length) || 0));
  const bytes = new Uint8Array(len);
  const c = getCrypto();
  if (c && typeof c.getRandomValues === 'function') {
    try {
      c.getRandomValues(bytes);
      return bytes;
    } catch {
      // fall through
    }
  }
  for (let i = 0; i < len; i++) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

function randomInt(maxExclusive) {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 1) return 0;

  const c = getCrypto();
  if (c && typeof c.getRandomValues === 'function') {
    try {
      const maxUint = 0x100000000;
      const limit = Math.floor(maxUint / maxExclusive) * maxExclusive;
      const arr = new Uint32Array(1);
      let v;
      do {
        c.getRandomValues(arr);
        v = arr[0];
      } while (v >= limit);
      return v % maxExclusive;
    } catch {
      // fall through
    }
  }

  return Math.floor(Math.random() * maxExclusive);
}

/* ---------- 1. UUID ---------- */
export function uuidV4() {
  const c = getCrypto();
  if (c && typeof c.randomUUID === 'function') {
    try {
      return c.randomUUID();
    } catch {
      // fall through
    }
  }

  const bytes = randomBytes(16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 10xx

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
  return [
    hex.slice(0, 4).join(''),
    hex.slice(4, 6).join(''),
    hex.slice(6, 8).join(''),
    hex.slice(8, 10).join(''),
    hex.slice(10, 16).join(''),
  ].join('-');
}

/** 與 models.js 的 generateUUID 同義 */
export const generateUUID = uuidV4;

export function isUUID(value) {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

export function isUUIDv4(value) {
  return typeof value === 'string' && UUID_V4_RE.test(value.trim());
}

/* ---------- 2. 短 ID / 隨機 hex ---------- */
export function randomHex(length = 8) {
  const len = Math.max(0, Math.floor(Number(length) || 0));
  if (len === 0) return '';
  const bytes = randomBytes(Math.ceil(len / 2));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, len);
}

export function shortId(length = 10) {
  const len = Math.max(1, Math.min(64, Math.floor(Number(length) || 10)));
  let out = '';
  for (let i = 0; i < len; i++) {
    out += SHORT_ALPHABET[randomInt(SHORT_ALPHABET.length)];
  }
  return out;
}

/* ---------- 3. 前綴與時間戳 ID ---------- */
export function normalizePrefix(prefix) {
  const raw = String(prefix ?? '').trim().toLowerCase();
  if (!raw) return '';
  return raw.replace(/[^a-z0-9]/g, '');
}

function toValidDate(date) {
  if (date instanceof Date) {
    return Number.isNaN(date.getTime()) ? new Date() : date;
  }
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

export function formatCompactTimestamp(date = new Date()) {
  const d = toValidDate(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

/**
 * 時間戳 ID：prefix_YYYYMMDDHHmmss_random
 * 例：imp_20261221103045_a1b2c3
 */
export function timestampId(prefix = ID_PREFIX.GENERIC, date = new Date(), options = {}) {
  const { randomLength = 6 } = options;
  const p = normalizePrefix(prefix);
  const stamp = formatCompactTimestamp(date);
  const randLen = Math.max(0, Math.min(12, Math.floor(Number(randomLength) || 0)));
  const rand = randLen > 0 ? `_${shortId(randLen)}` : '';
  const body = `${stamp}${rand}`;
  return p ? `${p}_${body}` : body;
}

/**
 * 產生新 ID：
 *   newId()                 → 純 UUID
 *   newId('tx')             → tx_<uuid>
 *   newId('imp', { style: 'timestamp' }) → imp_YYYYMMDDHHmmss_xxxxxx
 *   newId('po', { style: 'short', length: 10 }) → po_<10 chars>
 */
export function newId(prefix = '', options = {}) {
  const {
    style = 'uuid',
    length = 12,
    date = new Date(),
    randomLength = 6,
  } = options;

  const p = normalizePrefix(prefix);

  if (style === 'timestamp') {
    return timestampId(p || ID_PREFIX.GENERIC, date, { randomLength });
  }

  if (style === 'short') {
    const body = shortId(length);
    return p ? `${p}_${body}` : body;
  }

  const u = uuidV4();
  return p ? `${p}_${u}` : u;
}

/* ---------- 4. 解析與驗證 ---------- */
export function isPrefixedId(value) {
  return typeof value === 'string' && PREFIXED_RE.test(value.trim());
}

export function parseId(value) {
  const raw = String(value ?? '').trim();

  if (isUUID(raw)) {
    return {
      raw,
      type: 'uuid',
      isUUID: true,
      isPrefixed: false,
      prefix: '',
      body: raw,
    };
  }

  const m = raw.match(/^([a-zA-Z][a-zA-Z0-9]*)_(.+)$/);
  if (m) {
    return {
      raw,
      type: 'prefixed',
      isUUID: false,
      isPrefixed: true,
      prefix: m[1].toLowerCase(),
      body: m[2],
    };
  }

  return {
    raw,
    type: 'raw',
    isUUID: false,
    isPrefixed: false,
    prefix: '',
    body: raw,
  };
}

export function isValidId(value, options = {}) {
  const { allowRaw = false } = options;
  const s = String(value ?? '').trim();
  if (!s) return false;
  if (isUUID(s) || isPrefixed(s)) return true;
  if (!allowRaw) return false;
  return /^[A-Za-z0-9_-]{1,128}$/.test(s);
}

function isPrefixed(s) {
  return PREFIXED_RE.test(s);
}

export function toIdString(value) {
  return value === null || value === undefined ? '' : String(value).trim();
}

/* ---------- 5. 鍵片段正規化 ---------- */
/**
 * 正規化單一鍵片段：
 *   - NFKC（可選，預設 true）
 *   - 移除零寬字元
 *   - 壓縮連續空白
 *   - trim
 *   - 可選 lower
 */
export function normalizeKeyPart(value, options = {}) {
  const {
    lower = false,
    nfkc = true,
    collapseWhitespace = true,
    stripZeroWidth = true,
  } = options;

  let s = String(value ?? '');

  if (nfkc && typeof s.normalize === 'function') {
    try {
      s = s.normalize('NFKC');
    } catch {
      // ignore
    }
  }

  if (stripZeroWidth) {
    s = s.replace(/[\u200B-\u200D\uFEFF]/g, '');
  }

  if (collapseWhitespace) {
    s = s.replace(/\s+/g, ' ');
  }

  s = s.trim();
  if (lower) s = s.toLowerCase();
  return s;
}

/* ---------- 6. 複合鍵與指紋 ---------- */

/**
 * 商品標準鍵：name|spec|unit
 * 預設只 trim，與現有 models.js / prices.html 一致。
 * 若需要更強標準化，傳 { normalize: true, lower: true }。
 */
export function productKey(input = {}, options = {}) {
  const { normalize = false, lower = false } = options;
  const src = (input && typeof input === 'object') ? input : {};

  const norm = (v) => normalize
    ? normalizeKeyPart(v, { lower })
    : String(v ?? '').trim();

  const name = norm(src.name ?? src.product_name ?? '');
  const spec = norm(src.spec ?? src.product_spec ?? '');
  const unit = norm(src.unit ?? src.product_unit ?? '');

  return `${name}|${spec}|${unit}`;
}

/**
 * 店鋪標準鍵：name|COUNTRY_CODE
 * 國家代碼一律大寫；預設只 trim 店名，與現有 StoreModel 一致。
 */
export function storeKey(input = {}, options = {}) {
  const { normalize = false, lower = false } = options;
  const src = (input && typeof input === 'object') ? input : {};

  const rawName = src.name ?? src.store_name ?? '';
  const rawCountry = src.country_code ?? src.country ?? 'HK';

  const name = normalize
    ? normalizeKeyPart(rawName, { lower })
    : String(rawName ?? '').trim();

  const country = normalize
    ? normalizeKeyPart(rawCountry, { lower: false }).toUpperCase()
    : String(rawCountry ?? '').trim().toUpperCase();

  return `${name}|${country || 'HK'}`;
}

/**
 * 交易去重指紋（與 transactions.html 示例資料去重 key 一致）：
 *   date|store_name|product_name|original_currency|original_amount_minor
 *
 * 預設 normalize=false，確保與既有紀錄完全一致。
 */
export function transactionFingerprint(input = {}, options = {}) {
  const {
    normalize = false,
    lower = false,
    includeAmount = true,
  } = options;

  const src = (input && typeof input === 'object') ? input : {};
  const norm = (v) => normalize
    ? normalizeKeyPart(v, { lower })
    : String(v ?? '').trim();

  const date = norm(src.date ?? '');
  const store = norm(src.store_name ?? src.store ?? '');
  const product = norm(src.product_name ?? src.product ?? '');
  const currency = (
    normalize
      ? normalizeKeyPart(src.original_currency ?? src.currency ?? 'HKD', { lower: false })
      : String(src.original_currency ?? src.currency ?? 'HKD').trim()
  ).toUpperCase() || 'HKD';

  let amountNum = Number(src.original_amount_minor);
  if (!Number.isFinite(amountNum) && src.amount_minor !== undefined) {
    amountNum = Number(src.amount_minor);
  }
  if (!Number.isFinite(amountNum)) amountNum = 0;
  const amount = Math.round(amountNum);

  const parts = [date, store, product, currency];
  if (includeAmount) parts.push(String(amount));
  return parts.join('|');
}

/**
 * 物價去重指紋（與 prices.html 示例資料去重 key 一致）：
 *   date|product_name|product_spec|store_name|country_code
 * 若 includeUnit=true，會多插 unit：
 *   date|product_name|product_spec|product_unit|store_name|country_code
 */
export function priceFingerprint(input = {}, options = {}) {
  const {
    normalize = false,
    lower = false,
    includeUnit = false,
  } = options;

  const src = (input && typeof input === 'object') ? input : {};
  const norm = (v) => normalize
    ? normalizeKeyPart(v, { lower })
    : String(v ?? '').trim();

  const date = norm(src.date ?? '');
  const productName = norm(src.product_name ?? src.product ?? '');
  const spec = norm(src.product_spec ?? src.spec ?? '');
  const store = norm(src.store_name ?? src.store ?? '');
  const country = (
    normalize
      ? normalizeKeyPart(src.country_code ?? src.country ?? '', { lower: false })
      : String(src.country_code ?? src.country ?? '').trim()
  ).toUpperCase();

  const parts = [date, productName, spec];
  if (includeUnit) {
    parts.push(norm(src.product_unit ?? src.unit ?? ''));
  }
  parts.push(store, country);
  return parts.join('|');
}

/* ---------- 7. 雜湊與穩定 ID ---------- */

/**
 * FNV-1a 32-bit 雜湊，輸出 8 位 hex。
 * 僅用於去重 / 快取鍵 / 穩定 ID，不用於安全用途。
 */
export function hashString(input, options = {}) {
  const { salt = '' } = options;
  const raw = String(input ?? '');
  const combined = salt ? `${salt}\u241f${raw}` : raw;

  let h = 0x811c9dc5;
  for (let i = 0; i < combined.length; i++) {
    h ^= combined.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function hashParts(parts, options = {}) {
  const {
    normalize = true,
    lower = false,
    ...rest
  } = options;

  const list = Array.isArray(parts) ? parts : [parts];
  const joined = list.map((p) => normalize
    ? normalizeKeyPart(p, { lower })
    : String(p ?? '').trim()
  ).join('|');

  return hashString(joined, rest);
}

/**
 * 穩定短 ID：相同輸入永遠產生相同 ID。
 * 例：stableId('prd', ['牛奶', '1L', '盒'], { length: 16 })
 * 預設 lower=true 且 NFKC，降低大小寫/全半角差異造成的分裂。
 */
export function stableId(prefix = ID_PREFIX.GENERIC, parts = [], options = {}) {
  const {
    length = 16,
    salt = '',
    lower = true,
  } = options;

  const len = Math.max(4, Math.min(32, Math.floor(Number(length) || 16)));
  const p = normalizePrefix(prefix) || ID_PREFIX.GENERIC;
  const list = Array.isArray(parts) ? parts : [parts];
  const normalized = list
    .map((v) => normalizeKeyPart(v, { lower }))
    .join('|');

  let hex = '';
  let round = 0;
  while (hex.length < len) {
    hex += hashString(normalized, { salt: `${salt}#${round}` });
    round++;
  }

  return `${p}_${hex.slice(0, len)}`;
}

/* ---------- 8. 衝突處理與序號產生器 ---------- */

/**
 * 確保 ID 未被使用；若衝突則重新產生。
 * usedIds 可傳 Set 或陣列；若傳 Set，會把最終 ID 加入。
 */
export function ensureUniqueId(preferredId, usedIds, options = {}) {
  const {
    prefix = '',
    style = 'uuid',
    length = 12,
    maxAttempts = 100,
  } = options;

  const set = usedIds instanceof Set
    ? usedIds
    : new Set(Array.isArray(usedIds) ? usedIds : []);

  let candidate = preferredId
    ? String(preferredId)
    : newId(prefix, { style, length });

  let attempts = 0;
  while (set.has(candidate) && attempts < maxAttempts) {
    candidate = newId(prefix, { style, length });
    attempts++;
  }

  if (set.has(candidate)) {
    throw new Error('無法產生唯一 ID：超過最大嘗試次數');
  }

  if (usedIds instanceof Set) {
    usedIds.add(candidate);
  }
  return candidate;
}

/**
 * 建立同一時間戳內的遞增序號 ID 產生器：
 *   const next = createTimestampSequentialId('imp');
 *   next() → imp_20261221103045_0001
 *   next() → imp_20261221103045_0002
 *
 * 僅在單一會話內保證唯一；跨會話請加短隨機或使用 UUID。
 */
export function createTimestampSequentialId(prefix = ID_PREFIX.IMPORT, options = {}) {
  const {
    width = 4,
    timestamp = formatCompactTimestamp(new Date()),
  } = options;

  const p = normalizePrefix(prefix) || ID_PREFIX.GENERIC;
  const padWidth = Math.max(1, Math.floor(Number(width) || 4));
  let seq = 0;

  return function nextId() {
    seq += 1;
    return `${p}_${timestamp}_${String(seq).padStart(padWidth, '0')}`;
  };
}

/* ---------- 9. 掛載到 window ---------- */
if (typeof window !== 'undefined') {
  window.AppIds = Object.assign(window.AppIds || {}, {
    ID_PREFIX,

    uuidV4,
    generateUUID,
    isUUID,
    isUUIDv4,

    randomHex,
    shortId,

    normalizePrefix,
    formatCompactTimestamp,
    timestampId,
    newId,

    isPrefixedId,
    parseId,
    isValidId,
    toIdString,

    normalizeKeyPart,
    productKey,
    storeKey,
    transactionFingerprint,
    priceFingerprint,

    hashString,
    hashParts,
    stableId,

    ensureUniqueId,
    createTimestampSequentialId,
  });
}

/* ---------- 10. 預設匯出 ---------- */
export default {
  ID_PREFIX,

  uuidV4,
  generateUUID,
  isUUID,
  isUUIDv4,

  randomHex,
  shortId,

  normalizePrefix,
  formatCompactTimestamp,
  timestampId,
  newId,

  isPrefixedId,
  parseId,
  isValidId,
  toIdString,

  normalizeKeyPart,
  productKey,
  storeKey,
  transactionFingerprint,
  priceFingerprint,

  hashString,
  hashParts,
  stableId,

  ensureUniqueId,
  createTimestampSequentialId,
};
