/* =========================================================
 * src/domain/normalization.js — 商品與價格標準化（方案一）
 * ---------------------------------------------------------
 * 職責：
 *   1. 文字正規化（NFKC、空白壓縮、可選小寫）
 *   2. 國家 / 幣種 / 平台 / 渠道代碼正規化
 *   3. 單位解析與換算（ml/L、g/kg、片、個、盒、包、瓶…）
 *   4. 規格解析（1L、500ml、50片、12x330ml、500g*2、1L/盒）
 *   5. 單位價格計算（每 100ml、每 100g、每片、每盒…）
 *   6. 商品鍵：
 *        exactKey        name|spec|unit（trim，與現有 compare.html 相容）
 *        normalizedKey   NFKC + 空白壓縮 + 小寫
 *        comparableKey   可選合併 1L / 1000ml / 500ml 為同維度
 *   7. 價格觀察分析與分組：
 *        store / country / period
 *        支援 useUnitPrice、mergeSpecs
 *   8. 記錄正規化 helper（交易 / 物價 / 商品 / 店鋪）
 *
 * 與其他模組關係：
 *   - money.js：formatMoney、getMinorFactor、BASE_CURRENCY
 *   - ids.js：normalizeKeyPart
 *   - constants.js：getCountryName
 *
 * 注意：
 *   - 這是 ES module，需用 <script type="module"> 載入。
 *   - 已同時掛載 window.AppNormalization。
 *   - 預設不做破壞性換算；原始欄位保留，只在分析結果提供 canonical 值。
 * ========================================================= */

import {
  BASE_CURRENCY,
  formatMoney,
  getMinorFactor,
} from './money.js';

import { normalizeKeyPart } from './ids.js';
import { getCountryName } from '../config/constants.js';

/* =========================================================
 * 1. 文字與代碼正規化
 * ========================================================= */

/**
 * 通用文字正規化
 * @param {*} value
 * @param {Object} [options]
 * @param {boolean} [options.lower=false]
 * @param {boolean} [options.nfkc=true]
 * @param {boolean} [options.collapseWhitespace=true]
 * @param {boolean} [options.stripZeroWidth=true]
 * @param {boolean} [options.stripPunctuation=false]
 * @returns {string}
 */
export function normalizeText(value, options = {}) {
  const {
    lower = false,
    nfkc = true,
    collapseWhitespace = true,
    stripZeroWidth = true,
    stripPunctuation = false,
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

  if (stripPunctuation) {
    s = s.replace(/[.,，。、;；:：!！?？'"“”‘’()（）\[\]【】{}<>《》]/g, ' ');
  }

  if (collapseWhitespace) {
    s = s.replace(/\s+/g, ' ');
  }

  s = s.trim();
  if (lower) s = s.toLowerCase();
  return s;
}

export function normalizeProductName(name) {
  return normalizeText(name, { nfkc: true });
}

export function normalizeProductNameKey(name) {
  return normalizeText(name, { nfkc: true, lower: true });
}

export function normalizeStoreName(name) {
  return normalizeText(name, { nfkc: true });
}

export function normalizeStoreNameKey(name) {
  return normalizeText(name, { nfkc: true, lower: true });
}

export function normalizeCurrencyCode(code) {
  const s = normalizeText(code, { lower: false }).toUpperCase();
  const alias = {
    '港幣': 'HKD',
    '港元': 'HKD',
    '人民币': 'CNY',
    '人民幣': 'CNY',
    '日圆': 'JPY',
    '日圓': 'JPY',
    '日元': 'JPY',
    '美元': 'USD',
    '美金': 'USD',
    '新台币': 'TWD',
    '新台幣': 'TWD',
    '韩元': 'KRW',
    '韓元': 'KRW',
    '欧元': 'EUR',
    '歐元': 'EUR',
    '英镑': 'GBP',
    '英鎊': 'GBP',
    '澳门元': 'MOP',
    '澳門元': 'MOP',
  };
  return alias[s] || s;
}

export function normalizeCountryCode(code) {
  const raw = normalizeText(code, { lower: false });
  const upper = raw.toUpperCase();

  const alias = {
    '香港': 'HK',
    'HONG KONG': 'HK',
    'HONGKONG': 'HK',
    '中國': 'CN',
    '中国': 'CN',
    '中國內地': 'CN',
    '中国内地': 'CN',
    '大陸': 'CN',
    '大陆': 'CN',
    'MAINLAND CHINA': 'CN',
    'CHINA': 'CN',
    '日本': 'JP',
    'JAPAN': 'JP',
    '台灣': 'TW',
    '台湾': 'TW',
    'TAIWAN': 'TW',
    '美國': 'US',
    '美国': 'US',
    'USA': 'US',
    'UNITED STATES': 'US',
    '韓國': 'KR',
    '韩国': 'KR',
    'KOREA': 'KR',
    'SOUTH KOREA': 'KR',
    '新加坡': 'SG',
    'SINGAPORE': 'SG',
    '英國': 'GB',
    '英国': 'GB',
    'UK': 'GB',
    'UNITED KINGDOM': 'GB',
    '歐盟': 'EU',
    '欧盟': 'EU',
    'EUROPE': 'EU',
    '泰國': 'TH',
    '泰国': 'TH',
    'THAILAND': 'TH',
    '馬來西亞': 'MY',
    '马来西亚': 'MY',
    'MALAYSIA': 'MY',
    '澳洲': 'AU',
    'AUSTRALIA': 'AU',
    '加拿大': 'CA',
    'CANADA': 'CA',
    '越南': 'VN',
    'VIETNAM': 'VN',
    '印尼': 'ID',
    'INDONESIA': 'ID',
    '菲律賓': 'PH',
    '菲律宾': 'PH',
    'PHILIPPINES': 'PH',
    '印度': 'IN',
    'INDIA': 'IN',
    '澳門': 'MO',
    '澳门': 'MO',
    'MACAU': 'MO',
    'MACAO': 'MO',
  };

  return alias[raw] || alias[upper] || upper;
}

export function normalizeChannelCode(code) {
  const s = normalizeText(code, { lower: true });
  if (!s) return '';
  if (s === 'offline' || s === '線下' || s === '线下') return 'offline';
  if (s === 'online' || s === '網購' || s === '网购') return 'online';
  return s;
}

export function normalizePlatformCode(code) {
  const s = normalizeText(code, { lower: true });
  if (!s) return '';

  const alias = {
    '線下': 'offline',
    '线下': 'offline',
    'offline': 'offline',
    '淘寶': 'taobao',
    '淘宝': 'taobao',
    'taobao': 'taobao',
    '天貓': 'tmall',
    '天猫': 'tmall',
    'tmall': 'tmall',
    '京東': 'jd',
    '京东': 'jd',
    'jd': 'jd',
    '拼多多': 'pdd',
    'pdd': 'pdd',
    'amazon': 'amazon',
    '亞馬遜': 'amazon',
    '亚马逊': 'amazon',
    'shopee': 'shopee',
    '蝦皮': 'shopee',
    '虾皮': 'shopee',
    '樂天': 'rakuten',
    '乐天': 'rakuten',
    'rakuten': 'rakuten',
    '其他網購': 'other_online',
    '其他网购': 'other_online',
    'other_online': 'other_online',
    'online': 'taobao',
  };

  return alias[s] || alias[normalizeText(code)] || s;
}

/* =========================================================
 * 2. 單位定義與換算
 * ========================================================= */

/**
 * 單位定義：
 *   canonical       標準化代碼
 *   label           中文/顯示標籤
 *   dimension       維度（volume / mass / count:xxx / length）
 *   factor          換算到 baseUnit 的倍率
 *   baseUnit        維度基礎單位（ml / g / sheet / piece / box…）
 *   displayQuantity 單位價格顯示基準數量（100ml / 100g / 1片…）
 *   displayUnit     顯示用單位字串
 *   isMeasurement   是否為可計量維度（ml、L、g、kg…）
 */
export const UNIT_DEFINITIONS = Object.freeze({
  // 體積
  ml: { canonical: 'ml', label: 'ml', dimension: 'volume', factor: 1, baseUnit: 'ml', displayQuantity: 100, displayUnit: '100ml', isMeasurement: true },
  l: { canonical: 'l', label: 'L', dimension: 'volume', factor: 1000, baseUnit: 'ml', displayQuantity: 100, displayUnit: '100ml', isMeasurement: true },
  cl: { canonical: 'cl', label: 'cl', dimension: 'volume', factor: 10, baseUnit: 'ml', displayQuantity: 100, displayUnit: '100ml', isMeasurement: true },

  // 重量
  mg: { canonical: 'mg', label: 'mg', dimension: 'mass', factor: 0.001, baseUnit: 'g', displayQuantity: 100, displayUnit: '100g', isMeasurement: true },
  g: { canonical: 'g', label: 'g', dimension: 'mass', factor: 1, baseUnit: 'g', displayQuantity: 100, displayUnit: '100g', isMeasurement: true },
  kg: { canonical: 'kg', label: 'kg', dimension: 'mass', factor: 1000, baseUnit: 'g', displayQuantity: 100, displayUnit: '100g', isMeasurement: true },
  oz: { canonical: 'oz', label: 'oz', dimension: 'mass', factor: 28.349523125, baseUnit: 'g', displayQuantity: 100, displayUnit: '100g', isMeasurement: true },
  lb: { canonical: 'lb', label: 'lb', dimension: 'mass', factor: 453.59237, baseUnit: 'g', displayQuantity: 100, displayUnit: '100g', isMeasurement: true },

  // 長度
  mm: { canonical: 'mm', label: 'mm', dimension: 'length', factor: 0.1, baseUnit: 'cm', displayQuantity: 100, displayUnit: '100cm', isMeasurement: true },
  cm: { canonical: 'cm', label: 'cm', dimension: 'length', factor: 1, baseUnit: 'cm', displayQuantity: 100, displayUnit: '100cm', isMeasurement: true },
  m: { canonical: 'm', label: 'm', dimension: 'length', factor: 100, baseUnit: 'cm', displayQuantity: 100, displayUnit: '100cm', isMeasurement: true },

  // 計數：各子類型不互換
  sheet: { canonical: 'sheet', label: '片', dimension: 'count:sheet', factor: 1, baseUnit: 'sheet', displayQuantity: 1, displayUnit: '片', isMeasurement: false },
  piece: { canonical: 'piece', label: '個', dimension: 'count:piece', factor: 1, baseUnit: 'piece', displayQuantity: 1, displayUnit: '個', isMeasurement: false },
  box: { canonical: 'box', label: '盒', dimension: 'count:box', factor: 1, baseUnit: 'box', displayQuantity: 1, displayUnit: '盒', isMeasurement: false },
  pack: { canonical: 'pack', label: '包', dimension: 'count:pack', factor: 1, baseUnit: 'pack', displayQuantity: 1, displayUnit: '包', isMeasurement: false },
  bag: { canonical: 'bag', label: '袋', dimension: 'count:bag', factor: 1, baseUnit: 'bag', displayQuantity: 1, displayUnit: '袋', isMeasurement: false },
  bottle: { canonical: 'bottle', label: '瓶', dimension: 'count:bottle', factor: 1, baseUnit: 'bottle', displayQuantity: 1, displayUnit: '瓶', isMeasurement: false },
  can: { canonical: 'can', label: '罐', dimension: 'count:can', factor: 1, baseUnit: 'can', displayQuantity: 1, displayUnit: '罐', isMeasurement: false },
  stick: { canonical: 'stick', label: '支', dimension: 'count:stick', factor: 1, baseUnit: 'stick', displayQuantity: 1, displayUnit: '支', isMeasurement: false },
  roll: { canonical: 'roll', label: '卷', dimension: 'count:roll', factor: 1, baseUnit: 'roll', displayQuantity: 1, displayUnit: '卷', isMeasurement: false },
  pair: { canonical: 'pair', label: '對', dimension: 'count:pair', factor: 1, baseUnit: 'pair', displayQuantity: 1, displayUnit: '對', isMeasurement: false },
  set: { canonical: 'set', label: '套', dimension: 'count:set', factor: 1, baseUnit: 'set', displayQuantity: 1, displayUnit: '套', isMeasurement: false },
  carton: { canonical: 'carton', label: '箱', dimension: 'count:carton', factor: 1, baseUnit: 'carton', displayQuantity: 1, displayUnit: '箱', isMeasurement: false },
  portion: { canonical: 'portion', label: '份', dimension: 'count:portion', factor: 1, baseUnit: 'portion', displayQuantity: 1, displayUnit: '份', isMeasurement: false },
});

/**
 * 單位別名表（key 已小寫 / NFKC）
 */
export const UNIT_ALIASES = Object.freeze({
  // volume
  'ml': 'ml',
  '毫升': 'ml',
  'cc': 'ml',
  'milliliter': 'ml',
  'milliliters': 'ml',
  'millilitre': 'ml',
  'millilitres': 'ml',

  'l': 'l',
  'l.': 'l',
  '公升': 'l',
  '升': 'l',
  'liter': 'l',
  'liters': 'l',
  'litre': 'l',
  'litres': 'l',

  'cl': 'cl',
  '厘升': 'cl',

  // mass
  'mg': 'mg',
  '毫克': 'mg',
  'milligram': 'mg',
  'milligrams': 'mg',

  'g': 'g',
  '克': 'g',
  'gram': 'g',
  'grams': 'g',

  'kg': 'kg',
  '公斤': 'kg',
  '千克': 'kg',
  'kilogram': 'kg',
  'kilograms': 'kg',

  'oz': 'oz',
  '安士': 'oz',
  '盎司': 'oz',
  'ounce': 'oz',
  'ounces': 'oz',

  'lb': 'lb',
  '磅': 'lb',
  'pound': 'lb',
  'pounds': 'lb',

  // length
  'mm': 'mm',
  '毫米': 'mm',
  'cm': 'cm',
  '厘米': 'cm',
  '公分': 'cm',
  'm': 'm',
  '米': 'm',
  '公尺': 'm',
  'meter': 'm',
  'metre': 'm',

  // count
  '片': 'sheet',
  '藥片': 'sheet',
  '药片': 'sheet',
  'tablet': 'sheet',
  'tablets': 'sheet',
  'tab': 'sheet',
  'tabs': 'sheet',
  'sheet': 'sheet',
  'sheets': 'sheet',

  '個': 'piece',
  '个': 'piece',
  '件': 'piece',
  '枚': 'piece',
  'pc': 'piece',
  'pcs': 'piece',
  'piece': 'piece',
  'pieces': 'piece',
  'unit': 'piece',
  'units': 'piece',

  '盒': 'box',
  'box': 'box',
  'boxes': 'box',

  '包': 'pack',
  '包裝': 'pack',
  '包装': 'pack',
  'pack': 'pack',
  'packs': 'pack',
  'packet': 'pack',
  'packets': 'pack',

  '袋': 'bag',
  'bag': 'bag',
  'bags': 'bag',

  '瓶': 'bottle',
  '支裝': 'bottle',
  'bottle': 'bottle',
  'bottles': 'bottle',

  '罐': 'can',
  'can': 'can',
  'cans': 'can',

  '支': 'stick',
  '條': 'stick',
  '条': 'stick',
  'stick': 'stick',
  'sticks': 'stick',

  '卷': 'roll',
  '捲': 'roll',
  'roll': 'roll',
  'rolls': 'roll',

  '對': 'pair',
  '双': 'pair',
  '雙': 'pair',
  'pair': 'pair',
  'pairs': 'pair',

  '套': 'set',
  '組': 'set',
  '组': 'set',
  'set': 'set',
  'sets': 'set',

  '箱': 'carton',
  'carton': 'carton',
  'case': 'carton',

  '份': 'portion',
  'portion': 'portion',
  'serving': 'portion',
});

export function normalizeUnitToken(raw) {
  const s = normalizeText(raw, { lower: true, nfkc: true });
  if (!s) return '';
  return s.replace(/[.\s]+/g, '');
}

/**
 * 解析單位字串為標準單位定義
 * 未知單位會回傳 custom 定義，讓同 token 仍可比較（例如「5包」vs「10包」）。
 * @param {string} raw
 * @returns {Object|null}
 */
export function resolveUnit(raw) {
  const token = normalizeUnitToken(raw);
  if (!token) return null;

  const canonicalKey = UNIT_ALIASES[token] || null;

  if (canonicalKey && UNIT_DEFINITIONS[canonicalKey]) {
    const def = UNIT_DEFINITIONS[canonicalKey];
    return {
      raw: String(raw),
      token,
      ...def,
      known: true,
    };
  }

  // 未知單位：視為獨立計數單位
  return {
    raw: String(raw),
    token,
    canonical: token,
    label: token,
    dimension: `custom:${token}`,
    factor: 1,
    baseUnit: token,
    displayQuantity: 1,
    displayUnit: token,
    isMeasurement: false,
    known: false,
  };
}

export function isMeasurementDimension(dimension) {
  return dimension === 'volume' || dimension === 'mass' || dimension === 'length';
}

export function getUnitDefinition(unitKey) {
  return UNIT_DEFINITIONS[unitKey] || null;
}

/**
 * 單位換算：將 value 從 fromUnit 轉為 toUnit
 * 只有同 dimension 才可換算；不同維度回傳 null。
 */
export function convertUnit(value, fromUnit, toUnit) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;

  const from = resolveUnit(fromUnit);
  const to = resolveUnit(toUnit);
  if (!from || !to) return null;
  if (from.dimension !== to.dimension) return null;

  const base = n * from.factor;
  return base / to.factor;
}

/* =========================================================
 * 3. 規格解析
 * ========================================================= */

function round6(n) {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 1e6) / 1e6;
}

export function formatQuantity(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '0';
  if (Number.isInteger(v)) return String(v);
  return String(Math.round(v * 1e6) / 1e6);
}

/**
 * 解析商品規格與單位
 * 支援：
 *   "1L" + "盒"
 *   "500ml" + "盒"
 *   "50片" + "盒"
 *   "12x330ml" + "箱"
 *   "330ml*24" + ""
 *   "500" + "ml"
 *   "1L/盒" + ""
 *   "" + "盒"（視為 1 盒）
 *   "" + "ml"（無法推算數量，不做單位價格）
 *
 * @param {string} rawSpec
 * @param {string} rawUnit
 * @returns {Object}
 */
export function parseSpec(rawSpec, rawUnit = '') {
  const rawSpecText = normalizeText(rawSpec, { nfkc: true });
  const rawUnitText = normalizeText(rawUnit, { nfkc: true });

  // 去除千分位逗號，例如 1,000ml
  const spec = rawSpecText.replace(/(\d),(?=\d{3}(?:\D|$))/g, '$1');

  const packagingUnit = resolveUnit(rawUnitText);

  let packCount = 1;
  let quantity = null;
  let contentUnit = null;
  let parsedFrom = 'none';

  let m;

  if (spec) {
    // 12x330ml / 12*330ml / 12×330ml
    m = spec.match(/^(\d+(?:\.\d+)?)\s*[xX*×]\s*(\d+(?:\.\d+)?)\s*([^\d\s]+)$/);
    if (m) {
      packCount = parseFloat(m[1]);
      quantity = parseFloat(m[2]);
      contentUnit = resolveUnit(m[3]);
      parsedFrom = 'multipack';
    }
  }

  if (!contentUnit && spec) {
    // 330ml*12 / 330ml x 12
    m = spec.match(/^(\d+(?:\.\d+)?)\s*([^\d\s]+)\s*[xX*×]\s*(\d+(?:\.\d+)?)$/);
    if (m) {
      quantity = parseFloat(m[1]);
      contentUnit = resolveUnit(m[2]);
      packCount = parseFloat(m[3]);
      parsedFrom = 'multipack';
    }
  }

  if (!contentUnit && spec) {
    // 1L / 500ml / 50片
    m = spec.match(/^(\d+(?:\.\d+)?)\s*([^\d\s]+)$/);
    if (m) {
      quantity = parseFloat(m[1]);
      contentUnit = resolveUnit(m[2]);
      parsedFrom = 'spec';
    }
  }

  if (!contentUnit && spec && /^\d+(?:\.\d+)?$/.test(spec)) {
    // 純數字 + 單位欄位
    const unitFromField = resolveUnit(rawUnitText);
    if (unitFromField && unitFromField.known) {
      quantity = parseFloat(spec);
      contentUnit = unitFromField;
      parsedFrom = 'spec-number+unit';
    }
  }

  if (!contentUnit && !spec && packagingUnit) {
    if (packagingUnit.known && !isMeasurementDimension(packagingUnit.dimension)) {
      // spec 空，unit = 盒 / 個 / 片 → 視為 1 單位
      quantity = 1;
      contentUnit = packagingUnit;
      parsedFrom = 'unit-only-count';
    } else if (packagingUnit.known && isMeasurementDimension(packagingUnit.dimension)) {
      // spec 空，unit = ml / L → 有單位無數量，不推單位價格
      contentUnit = packagingUnit;
      quantity = null;
      parsedFrom = 'unit-only-measure';
    }
  }

  if (!contentUnit && spec) {
    // 複雜字串：1L/盒、500ml（盒）、約500g 等，抓第一組數字+單位
    const m2 = spec.match(/(\d+(?:\.\d+)?)\s*([a-zA-Z\u4e00-\u9fff]+)/);
    if (m2) {
      const cand = resolveUnit(m2[2]);
      if (cand && cand.known) {
        quantity = parseFloat(m2[1]);
        contentUnit = cand;
        parsedFrom = 'extracted';
      }
    }
  }

  // 內容單位與包裝單位相同時，不要重複乘（例如 spec=500ml, unit=ml）
  let effectivePackCount = packCount;

  let dimension = null;
  let baseUnit = null;
  let displayQuantity = null;
  let displayUnit = null;
  let totalBaseQuantity = null;

  if (contentUnit) {
    dimension = contentUnit.dimension;
    baseUnit = contentUnit.baseUnit;
    displayQuantity = contentUnit.displayQuantity;
    displayUnit = contentUnit.displayUnit;

    if (
      quantity !== null &&
      Number.isFinite(quantity) &&
      quantity > 0 &&
      Number.isFinite(effectivePackCount) &&
      effectivePackCount > 0
    ) {
      totalBaseQuantity = round6(quantity * effectivePackCount * contentUnit.factor);
    }
  } else if (packagingUnit) {
    dimension = packagingUnit.dimension;
    baseUnit = packagingUnit.baseUnit;
    displayQuantity = packagingUnit.displayQuantity;
    displayUnit = packagingUnit.displayUnit;
  }

  const canComputeUnitPrice =
    totalBaseQuantity !== null &&
    Number.isFinite(totalBaseQuantity) &&
    totalBaseQuantity > 0;

  // 規範化文字（用於比對）
  const canonicalSpecText = canComputeUnitPrice
    ? `${formatQuantity(quantity * effectivePackCount)}${contentUnit.label || contentUnit.canonical}`
    : spec;

  const comparableQuantityKey = canComputeUnitPrice
    ? `${dimension}|${round6(totalBaseQuantity)}${baseUnit}`
    : '';

  return {
    rawSpec: rawSpecText,
    rawUnit: rawUnitText,
    parsedFrom,
    packCount: effectivePackCount,
    quantity,
    contentUnit,
    packagingUnit,
    dimension,
    baseUnit,
    displayQuantity,
    displayUnit,
    totalBaseQuantity,
    canComputeUnitPrice,
    canonicalSpecText,
    comparableQuantityKey,
    contentUnitToken: contentUnit ? contentUnit.canonical : '',
    packagingUnitToken: packagingUnit ? packagingUnit.canonical : '',
  };
}

/* =========================================================
 * 4. 單位價格計算
 * ========================================================= */

/**
 * 計算單位價格
 * 以 baseAmountMinor（HKD 分）除以總基礎數量，再換算為「每 displayQuantity」。
 *
 * 例：
 *   HK$25（2500 分），1L（1000ml），displayQuantity=100ml
 *   → chunks = 1000 / 100 = 10
 *   → pricePerDisplayMajor = 25 / 10 = 2.5
 *   → formatted = "HK$2.50 / 100ml"
 *
 * @param {number} baseAmountMinor
 * @param {Object} specInfo  parseSpec() 的結果
 * @param {Object} [options]
 * @param {string} [options.baseCurrency='HKD']
 * @param {boolean} [options.format=true]
 * @returns {Object|null}
 */
export function computeUnitPrice(baseAmountMinor, specInfo, options = {}) {
  if (!specInfo || !specInfo.canComputeUnitPrice) return null;

  const baseMinor = Number(baseAmountMinor);
  if (!Number.isFinite(baseMinor) || baseMinor < 0) return null;

  const totalQty = specInfo.totalBaseQuantity;
  const displayQty = specInfo.displayQuantity || 1;
  if (!Number.isFinite(totalQty) || totalQty <= 0) return null;

  const chunks = totalQty / displayQty;
  if (!Number.isFinite(chunks) || chunks <= 0) return null;

  const currency = options.baseCurrency || BASE_CURRENCY;
  const factor = getMinorFactor(currency);
  const baseMajor = baseMinor / factor;

  const pricePerDisplayMajor = baseMajor / chunks;
  const pricePerDisplayMinorFloat = pricePerDisplayMajor * factor;
  const pricePerDisplayMinorRounded = Math.round(pricePerDisplayMinorFloat);

  const perBaseMajor = baseMajor / totalQty;

  const formatted = options.format === false
    ? ''
    : `${formatMoney(pricePerDisplayMinorRounded, currency)} / ${specInfo.displayUnit}`;

  return {
    baseCurrency: currency,
    dimension: specInfo.dimension,
    baseUnit: specInfo.baseUnit,
    totalBaseQuantity: totalQty,
    packCount: specInfo.packCount,
    quantity: specInfo.quantity,
    displayQuantity: displayQty,
    displayUnit: specInfo.displayUnit,

    pricePerDisplayMajor,
    pricePerDisplayMinorFloat,
    pricePerDisplayMinorRounded,
    perBaseMajor,

    formatted,
  };
}

/* =========================================================
 * 5. 商品鍵與分析
 * ========================================================= */

function pickProductFields(input = {}) {
  const nameRaw = input.product_name ?? input.product ?? input.name ?? '';
  const specRaw = input.product_spec ?? input.spec ?? '';
  const unitRaw = input.product_unit ?? input.unit ?? '';

  return {
    nameRaw: String(nameRaw ?? ''),
    specRaw: String(specRaw ?? ''),
    unitRaw: String(unitRaw ?? ''),
  };
}

/**
 * 精確鍵：trim 後 name|spec|unit
 * 與現有 compare.html 的 productKeyOf() 完全一致。
 */
export function productExactKey(input = {}) {
  const { nameRaw, specRaw, unitRaw } = pickProductFields(input);
  return `${nameRaw.trim()}|${specRaw.trim()}|${unitRaw.trim()}`;
}

/**
 * 正規化鍵：NFKC + 空白壓縮 + 小寫
 */
export function productNormalizedKey(input = {}) {
  const { nameRaw, specRaw, unitRaw } = pickProductFields(input);
  const name = normalizeProductNameKey(nameRaw);
  const spec = normalizeText(specRaw, { lower: true });
  const unit = normalizeUnitToken(unitRaw);
  return `${name}|${spec}|${unit}`;
}

/**
 * 可比鍵：
 *   mergeSpecs=false → 同 normalizedKey
 *   mergeSpecs=true  → 若規格可解析，使用「商品名|維度|顯示單位」，
 *                      讓 1L、500ml、1000ml 可歸為同一組做單位價格比較。
 */
export function productComparableKey(input = {}, options = {}) {
  const { mergeSpecs = false } = options;
  const { nameRaw, specRaw, unitRaw } = pickProductFields(input);

  const nameKey = normalizeProductNameKey(nameRaw);

  if (!mergeSpecs) {
    const specKey = normalizeText(specRaw, { lower: true });
    const unitKey = normalizeUnitToken(unitRaw);
    return `${nameKey}|${specKey}|${unitKey}`;
  }

  const specInfo = parseSpec(specRaw, unitRaw);

  if (specInfo.canComputeUnitPrice && specInfo.dimension && specInfo.displayUnit) {
    return `${nameKey}|${specInfo.dimension}|${specInfo.displayUnit}`;
  }

  const specKey = normalizeText(specRaw, { lower: true });
  const unitKey = normalizeUnitToken(unitRaw);
  return `${nameKey}|raw:${specKey}|${unitKey}`;
}

/**
 * 分析單筆價格觀察
 * 回傳原幣/HKD 欄位、規格解析、單位價格、三種 key、以及可比金額。
 *
 * @param {Object} obs
 * @param {Object} [options]
 * @param {boolean} [options.useUnitPrice=false]
 * @param {boolean} [options.mergeSpecs=false]
 * @returns {Object}
 */
export function analyzePriceObservation(obs = {}, options = {}) {
  const { useUnitPrice = false, mergeSpecs = false } = options;

  const baseAmountMinor = Number(obs.base_amount_minor || 0);
  const baseCurrency = normalizeCurrencyCode(obs.base_currency || BASE_CURRENCY) || BASE_CURRENCY;

  const exactKey = productExactKey(obs);
  const normalizedKey = productNormalizedKey(obs);
  const comparableKey = productComparableKey(obs, { mergeSpecs });

  const specInfo = parseSpec(obs.product_spec ?? obs.spec ?? '', obs.product_unit ?? obs.unit ?? '');
  const unitPrice = computeUnitPrice(baseAmountMinor, specInfo, {
    baseCurrency,
    format: true,
  });

  let comparableMinor = baseAmountMinor;
  if (useUnitPrice) {
    comparableMinor = unitPrice ? unitPrice.pricePerDisplayMinorRounded : null;
  }

  return {
    exactKey,
    normalizedKey,
    comparableKey,
    specInfo,
    unitPrice,
    baseAmountMinor,
    baseCurrency,
    comparableMinor,
    isUnitPrice: !!useUnitPrice && !!unitPrice,
  };
}

/* =========================================================
 * 6. 價格分組（店 / 國 / 時期）
 * ========================================================= */

/**
 * 分組價格觀察，用於 compare 頁或 comparison-service
 *
 * @param {Object[]} observations
 * @param {Object} [options]
 * @param {'store'|'country'|'period'} [options.dimension='store']
 * @param {string|null} [options.productKey=null] 指定要比對的商品鍵
 * @param {'exact'|'normalized'|'comparable'} [options.keyMode='exact']
 * @param {boolean} [options.useUnitPrice=false]
 * @param {boolean} [options.mergeSpecs=false]
 * @param {boolean} [options.includeDeleted=false]
 * @param {string} [options.baseCurrency='HKD']
 * @returns {Object[]}
 */
export function groupPriceObservations(observations = [], options = {}) {
  const {
    dimension = 'store',
    productKey = null,
    keyMode = 'exact',
    useUnitPrice = false,
    mergeSpecs = false,
    includeDeleted = false,
    baseCurrency = BASE_CURRENCY,
  } = options;

  const prepared = [];

  for (const obs of observations || []) {
    if (!obs) continue;
    if (!includeDeleted && obs.deleted_at) continue;

    const analysis = analyzePriceObservation(obs, { useUnitPrice, mergeSpecs });

    if (productKey) {
      let keyToMatch;
      if (keyMode === 'exact') keyToMatch = analysis.exactKey;
      else if (keyMode === 'comparable') keyToMatch = analysis.comparableKey;
      else keyToMatch = analysis.normalizedKey;

      if (keyToMatch !== productKey) continue;
    }

    if (useUnitPrice && analysis.comparableMinor === null) {
      // 無法計算單位價格的紀錄不納入單位價格比較
      continue;
    }

    prepared.push({
      obs,
      analysis,
      comparableMinor: analysis.comparableMinor,
    });
  }

  if (prepared.length === 0) return [];

  const groups = new Map();

  if (dimension === 'store') {
    for (const item of prepared) {
      const { obs } = item;
      const key = obs.store_id || normalizeStoreNameKey(obs.store_name || obs.store || '') || 'unknown';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    }
  } else if (dimension === 'country') {
    for (const item of prepared) {
      const code = normalizeCountryCode(item.obs.country_code || item.obs.country || '') || 'UNKNOWN';
      if (!groups.has(code)) groups.set(code, []);
      groups.get(code).push(item);
    }
  } else {
    // period
    for (const item of prepared) {
      const y = String(item.obs.year_key || (item.obs.date || '').slice(0, 4) || 'unknown');
      if (!groups.has(y)) groups.set(y, []);
      groups.get(y).push(item);
    }
  }

  const results = [];

  for (const [groupKey, items] of groups) {
    if (items.length === 0) continue;

    if (dimension === 'period') {
      const avgComparable = Math.round(
        items.reduce((s, it) => s + (it.comparableMinor || 0), 0) / items.length
      );
      const avgBase = Math.round(
        items.reduce((s, it) => s + (it.obs.base_amount_minor || 0), 0) / items.length
      );
      const avgOrig = Math.round(
        items.reduce((s, it) => s + (it.obs.original_amount_minor || 0), 0) / items.length
      );
      const sample = items[0].obs;
      const sampleAnalysis = items[0].analysis;

      const unitLabels = Array.from(new Set(
        items
          .map(it => it.analysis.unitPrice && it.analysis.unitPrice.displayUnit)
          .filter(Boolean)
      ));

      results.push({
        key: groupKey,
        label: `${groupKey} 年`,
        sublabel: `${items.length} 筆 · ${getCountryName(normalizeCountryCode(sample.country_code || sample.country || ''))}`,
        currency: normalizeCurrencyCode(sample.original_currency || baseCurrency) || baseCurrency,
        originalAmountMinor: avgOrig,
        baseMinor: useUnitPrice ? avgComparable : avgBase,
        rawBaseMinor: avgBase,
        comparableMinor: avgComparable,
        isUnitPrice: useUnitPrice,
        unitLabel: unitLabels.length === 1 ? unitLabels[0] : '',
        date: groupKey,
        count: items.length,
        sample,
        analysis: sampleAnalysis,
      });
    } else {
      // store / country：每個群組取最新日期
      items.sort((a, b) => {
        const da = a.obs.date || '';
        const db = b.obs.date || '';
        return db.localeCompare(da);
      });

      const latestDate = items[0].obs.date || '';
      const latestItems = items.filter(it => (it.obs.date || '') === latestDate);

      const avgComparable = Math.round(
        latestItems.reduce((s, it) => s + (it.comparableMinor || 0), 0) / latestItems.length
      );
      const avgBase = Math.round(
        latestItems.reduce((s, it) => s + (it.obs.base_amount_minor || 0), 0) / latestItems.length
      );

      const sample = latestItems[0].obs;
      const sampleAnalysis = latestItems[0].analysis;

      const unitLabels = Array.from(new Set(
        latestItems
          .map(it => it.analysis.unitPrice && it.analysis.unitPrice.displayUnit)
          .filter(Boolean)
      ));

      let label;
      let sublabel;

      if (dimension === 'store') {
        label = sample.store_name || sample.store || '(未知店)';
        const countryName = getCountryName(normalizeCountryCode(sample.country_code || sample.country || ''));
        sublabel = `${countryName} · ${latestDate}`;
      } else {
        const code = normalizeCountryCode(sample.country_code || sample.country || '');
        label = getCountryName(code) || code || '(未知國家)';
        sublabel = `${sample.store_name || sample.store || ''} · ${latestDate}`;
      }

      results.push({
        key: groupKey,
        label,
        sublabel,
        currency: normalizeCurrencyCode(sample.original_currency || baseCurrency) || baseCurrency,
        originalAmountMinor: Number(sample.original_amount_minor || 0),
        baseMinor: useUnitPrice ? avgComparable : avgBase,
        rawBaseMinor: avgBase,
        comparableMinor: avgComparable,
        isUnitPrice: useUnitPrice,
        unitLabel: unitLabels.length === 1 ? unitLabels[0] : '',
        date: latestDate,
        count: latestItems.length,
        sample,
        analysis: sampleAnalysis,
      });
    }
  }

  // 排序
  if (dimension === 'period') {
    results.sort((a, b) => String(a.key).localeCompare(String(b.key)));
  } else {
    results.sort((a, b) => a.baseMinor - b.baseMinor);
  }

  return results;
}

/**
 * 由觀察列表產生可選商品清單
 * keyMode:
 *   exact        與現有 compare.html 相同（name|spec|unit）
 *   normalized   NFKC + 小寫
 *   comparable   mergeSpecs 時合併可換算規格
 */
export function listComparableProducts(observations = [], options = {}) {
  const {
    keyMode = 'exact',
    mergeSpecs = false,
    includeDeleted = false,
  } = options;

  const map = new Map();

  for (const obs of observations || []) {
    if (!obs) continue;
    if (!includeDeleted && obs.deleted_at) continue;

    const analysis = analyzePriceObservation(obs, { mergeSpecs });

    let key;
    if (keyMode === 'exact') key = analysis.exactKey;
    else if (keyMode === 'comparable') key = analysis.comparableKey;
    else key = analysis.normalizedKey;

    if (!map.has(key)) {
      const suffix = [obs.product_spec, obs.product_unit]
        .filter(Boolean)
        .map(s => String(s).trim())
        .join(' / ');

      map.set(key, {
        key,
        name: normalizeProductName(obs.product_name || '') || '(未命名)',
        spec: String(obs.product_spec || ''),
        unit: String(obs.product_unit || ''),
        label: suffix
          ? `${normalizeProductName(obs.product_name || '')}（${suffix}）`
          : normalizeProductName(obs.product_name || ''),
        analysis,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    a.label.localeCompare(b.label, 'zh-Hant')
  );
}

/* =========================================================
 * 7. 記錄正規化 helper
 * ========================================================= */

/**
 * 正規化價格觀察記錄（回傳新物件，不修改原物件）
 */
export function normalizePriceObservationRecord(record = {}, options = {}) {
  const {
    attachAnalysis = false,
    useUnitPrice = false,
    mergeSpecs = false,
  } = options;

  const date = String(record.date || '').trim();
  const [y, m] = date.split('-');

  const out = {
    ...record,
    date,
    month_key: record.month_key || (y && m ? `${y}-${m}` : ''),
    year_key: record.year_key || y || '',

    product_name: normalizeProductName(record.product_name ?? record.product ?? ''),
    product_spec: normalizeText(record.product_spec ?? record.spec ?? ''),
    product_unit: normalizeText(record.product_unit ?? record.unit ?? ''),

    store_name: normalizeStoreName(record.store_name ?? record.store ?? ''),
    country_code: normalizeCountryCode(record.country_code ?? record.country ?? '') || 'HK',

    original_currency: normalizeCurrencyCode(record.original_currency ?? record.currency ?? BASE_CURRENCY) || BASE_CURRENCY,
    base_currency: normalizeCurrencyCode(record.base_currency ?? BASE_CURRENCY) || BASE_CURRENCY,

    note: normalizeText(record.note ?? record.remark ?? ''),
  };

  if (attachAnalysis) {
    out._normalization = analyzePriceObservation(out, { useUnitPrice, mergeSpecs });
  }

  return out;
}

/**
 * 正規化交易記錄（回傳新物件，不修改原物件）
 */
export function normalizeTransactionRecord(record = {}, options = {}) {
  const { attachAnalysis = false } = options;

  const date = String(record.date || '').trim();
  const [y, m] = date.split('-');

  const channel = normalizeChannelCode(record.channel ?? '') || 'offline';
  let platform = normalizePlatformCode(record.platform ?? '') || 'offline';

  if (channel === 'offline') {
    platform = 'offline';
  } else if (!platform || platform === 'offline') {
    platform = 'taobao';
  }

  const out = {
    ...record,
    date,
    month_key: record.month_key || (y && m ? `${y}-${m}` : ''),
    year_key: record.year_key || y || '',

    type: record.type === 'income' ? 'income' : 'expense',
    category: normalizeText(record.category ?? ''),
    subcategory: normalizeText(record.subcategory ?? ''),

    channel,
    platform,

    store_name: normalizeStoreName(record.store_name ?? record.store ?? ''),
    product_name: normalizeProductName(record.product_name ?? record.product ?? ''),
    note: normalizeText(record.note ?? record.remark ?? ''),

    original_currency: normalizeCurrencyCode(record.original_currency ?? record.currency ?? BASE_CURRENCY) || BASE_CURRENCY,
    base_currency: normalizeCurrencyCode(record.base_currency ?? BASE_CURRENCY) || BASE_CURRENCY,
  };

  if (attachAnalysis) {
    out._normalization = {
      productExactKey: productExactKey(out),
      productNormalizedKey: productNormalizedKey(out),
    };
  }

  return out;
}

export function normalizeProductRecord(record = {}) {
  return {
    ...record,
    name: normalizeProductName(record.name ?? record.product_name ?? ''),
    spec: normalizeText(record.spec ?? record.product_spec ?? ''),
    unit: normalizeText(record.unit ?? record.product_unit ?? ''),
    category: normalizeText(record.category ?? ''),
  };
}

export function normalizeStoreRecord(record = {}) {
  return {
    ...record,
    name: normalizeStoreName(record.name ?? record.store_name ?? ''),
    country_code: normalizeCountryCode(record.country_code ?? record.country ?? '') || 'HK',
  };
}

/**
 * 將同一商品的重複商品 / 店鋪標準化後去重
 */
export function dedupeProducts(products = []) {
  const map = new Map();
  for (const p of products || []) {
    if (!p) continue;
    const n = normalizeProductRecord(p);
    const key = `${n.name}|${n.spec}|${n.unit}`;
    if (!map.has(key)) map.set(key, n);
  }
  return Array.from(map.values());
}

export function dedupeStores(stores = []) {
  const map = new Map();
  for (const s of stores || []) {
    if (!s) continue;
    const n = normalizeStoreRecord(s);
    const key = `${n.name}|${n.country_code}`;
    if (!map.has(key)) map.set(key, n);
  }
  return Array.from(map.values());
}

/* =========================================================
 * 8. 顯示 helper
 * ========================================================= */

export function formatUnitPrice(unitPrice, options = {}) {
  if (!unitPrice) return '—';
  const currency = options.currency || unitPrice.baseCurrency || BASE_CURRENCY;
  return `${formatMoney(unitPrice.pricePerDisplayMinorRounded, currency)} / ${unitPrice.displayUnit}`;
}

/**
 * 取得兩價格的差額與差幅（以基準值計算）
 */
export function computePriceDiff(valueMinor, baselineMinor) {
  const v = Number(valueMinor || 0);
  const b = Number(baselineMinor || 0);
  const diffMinor = v - b;
  const pct = b > 0 ? (diffMinor / b) * 100 : null;
  return {
    diffMinor,
    pct,
    isHigher: diffMinor > 0,
    isLower: diffMinor < 0,
  };
}

/* =========================================================
 * 9. 掛載到 window
 * ========================================================= */
if (typeof window !== 'undefined') {
  window.AppNormalization = Object.assign(window.AppNormalization || {}, {
    UNIT_DEFINITIONS,
    UNIT_ALIASES,

    normalizeText,
    normalizeProductName,
    normalizeProductNameKey,
    normalizeStoreName,
    normalizeStoreNameKey,
    normalizeCurrencyCode,
    normalizeCountryCode,
    normalizeChannelCode,
    normalizePlatformCode,

    normalizeUnitToken,
    resolveUnit,
    isMeasurementDimension,
    getUnitDefinition,
    convertUnit,

    formatQuantity,
    parseSpec,
    computeUnitPrice,

    productExactKey,
    productNormalizedKey,
    productComparableKey,
    analyzePriceObservation,

    groupPriceObservations,
    listComparableProducts,

    normalizePriceObservationRecord,
    normalizeTransactionRecord,
    normalizeProductRecord,
    normalizeStoreRecord,
    dedupeProducts,
    dedupeStores,

    formatUnitPrice,
    computePriceDiff,
  });
}

/* ---------- 預設匯出 ---------- */
export default {
  UNIT_DEFINITIONS,
  UNIT_ALIASES,

  normalizeText,
  normalizeProductName,
  normalizeProductNameKey,
  normalizeStoreName,
  normalizeStoreNameKey,
  normalizeCurrencyCode,
  normalizeCountryCode,
  normalizeChannelCode,
  normalizePlatformCode,

  normalizeUnitToken,
  resolveUnit,
  isMeasurementDimension,
  getUnitDefinition,
  convertUnit,

  formatQuantity,
  parseSpec,
  computeUnitPrice,

  productExactKey,
  productNormalizedKey,
  productComparableKey,
  analyzePriceObservation,

  groupPriceObservations,
  listComparableProducts,

  normalizePriceObservationRecord,
  normalizeTransactionRecord,
  normalizeProductRecord,
  normalizeStoreRecord,
  dedupeProducts,
  dedupeStores,

  formatUnitPrice,
  computePriceDiff,
};
