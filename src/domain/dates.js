/* =========================================================
 * src/domain/dates.js — 日期領域工具（零依賴）
 * ---------------------------------------------------------
 * 全部以「日曆日」處理，不做時區換算：
 *   - 內部一律用 YYYY-MM-DD 字串，避免 Date 的時區偏移
 *   - 需要 Date 物件時用 UTC 中午建立，確保任何時區都不會跨日
 * ========================================================= */

export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const MONTH_KEY_PATTERN = /^\d{4}-\d{2}$/;
export const YEAR_KEY_PATTERN = /^\d{4}$/;

const MS_PER_DAY = 86400000;

/* ---------- 基本判斷 ---------- */
export function isISODate(value) {
  if (typeof value !== 'string' || !ISO_DATE_PATTERN.test(value)) return false;
  return toISO(parseISODate(value)) === value;
}

export function isMonthKey(value) {
  if (typeof value !== 'string' || !MONTH_KEY_PATTERN.test(value)) return false;
  const [y, m] = value.split('-').map(Number);
  return y >= 1900 && y <= 2999 && m >= 1 && m <= 12;
}

export function isYearKey(value) {
  const s = String(value ?? '');
  if (!YEAR_KEY_PATTERN.test(s)) return false;
  const y = Number(s);
  return y >= 1900 && y <= 2999;
}

/* ---------- 轉換 ---------- */
export function parseISODate(value) {
  if (typeof value !== 'string' || !ISO_DATE_PATTERN.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    return null;
  }
  return date;
}

export function toISO(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function nowISO() {
  return new Date().toISOString();
}

export function currentMonthKey() {
  return todayISO().slice(0, 7);
}

export function currentYearKey() {
  return todayISO().slice(0, 4);
}

/* ---------- 衍生 key ---------- */
export function monthKeyOf(dateStr) {
  return isISODate(dateStr) ? dateStr.slice(0, 7) : '';
}

export function yearKeyOf(dateStr) {
  return isISODate(dateStr) ? dateStr.slice(0, 4) : '';
}

export function deriveDateKeys(dateStr) {
  const date = isISODate(dateStr) ? dateStr : '';
  return {
    date,
    month_key: monthKeyOf(date || dateStr),
    year_key: yearKeyOf(date || dateStr),
  };
}

/* ---------- 加減 ---------- */
export function addDays(dateStr, days) {
  const date = parseISODate(dateStr);
  if (!date) return '';
  return toISO(new Date(date.getTime() + Number(days || 0) * MS_PER_DAY));
}

/**
 * 加減月份。可傳月鍵（'2026-01'）或完整日期（'2026-01-31'）：
 *   - 月鍵 → 回月鍵
 *   - 日期 → 回日期，並把日夾到目標月最後一天（1/31 + 1 月 = 2/28）
 */
export function addMonths(input, months) {
  const asDate = isISODate(input);
  const monthKey = asDate ? input.slice(0, 7) : input;
  if (!isMonthKey(monthKey)) return '';

  const [y, m] = monthKey.split('-').map(Number);
  const base = new Date(Date.UTC(y, m - 1 + Number(months || 0), 1, 12, 0, 0));
  const resultKey = `${base.getUTCFullYear()}-${String(base.getUTCMonth() + 1).padStart(2, '0')}`;
  if (!asDate) return resultKey;

  const day = Math.min(Number(input.slice(8, 10)), lastDayOfMonth(resultKey));
  return `${resultKey}-${String(day).padStart(2, '0')}`;
}

/**
 * 加減年份。可傳年鍵（'2026'）或完整日期（'2024-02-29'）：
 *   - 年鍵 → 回年鍵
 *   - 日期 → 回日期，2/29 遇上平年夾到 2/28
 */
export function addYears(input, years) {
  const asDate = isISODate(input);
  const yearKey = asDate ? input.slice(0, 4) : input;
  if (!isYearKey(yearKey)) return '';

  const nextYear = String(Number(yearKey) + Number(years || 0));
  if (!asDate) return nextYear;

  const monthKey = `${nextYear}-${input.slice(5, 7)}`;
  if (!isMonthKey(monthKey)) return '';
  const day = Math.min(Number(input.slice(8, 10)), lastDayOfMonth(monthKey));
  return `${monthKey}-${String(day).padStart(2, '0')}`;
}

export function daysBetween(startISO, endISO) {
  const a = parseISODate(startISO);
  const b = parseISODate(endISO);
  if (!a || !b) return null;
  return Math.round((b.getTime() - a.getTime()) / MS_PER_DAY);
}

export function daysSince(dateOrISO) {
  const iso = dateOrISO instanceof Date ? toISO(dateOrISO) : String(dateOrISO || '').slice(0, 10);
  if (!isISODate(iso)) return null;
  return daysBetween(iso, todayISO());
}

export function isFutureDate(dateStr) {
  return isISODate(dateStr) && dateStr > todayISO();
}

/* ---------- 區間 ---------- */
export function lastDayOfMonth(monthKey) {
  if (!isMonthKey(monthKey)) return 0;
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0, 12, 0, 0)).getUTCDate();
}

export function rangeOfMonth(monthKey) {
  if (!isMonthKey(monthKey)) return { start: '', end: '', days: 0 };
  const days = lastDayOfMonth(monthKey);
  return { start: `${monthKey}-01`, end: `${monthKey}-${String(days).padStart(2, '0')}`, days };
}

export function rangeOfYear(yearKey) {
  if (!isYearKey(yearKey)) return { start: '', end: '', months: [] };
  const months = Array.from({ length: 12 }, (_, i) => `${yearKey}-${String(i + 1).padStart(2, '0')}`);
  return { start: `${yearKey}-01-01`, end: `${yearKey}-12-31`, months };
}

export function enumerateDates(startISO, endISO) {
  if (!isISODate(startISO) || !isISODate(endISO) || startISO > endISO) return [];
  const out = [];
  let cursor = startISO;
  while (cursor <= endISO && out.length < 400) {
    out.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return out;
}

export function enumerateMonthsOfYear(yearKey) {
  return rangeOfYear(yearKey).months;
}

/* ---------- 顯示 ---------- */
export function dayLabel(dateStr) {
  return isISODate(dateStr) ? dateStr.slice(8, 10) : '';
}

export function monthLabel(monthKey, options = {}) {
  if (!isMonthKey(monthKey)) return '';
  const { withYear = true } = options;
  const [y, m] = monthKey.split('-');
  return withYear ? `${y} 年 ${Number(m)} 月` : `${Number(m)} 月`;
}

export function yearLabel(yearKey) {
  return isYearKey(yearKey) ? `${yearKey} 年` : '';
}

export function weekdayOf(dateStr) {
  const date = parseISODate(dateStr);
  if (!date) return '';
  return ['日', '一', '二', '三', '四', '五', '六'][date.getUTCDay()];
}

export function formatDate(dateStr, style = 'short') {
  if (!isISODate(dateStr)) return '';
  if (style === 'long') return `${yearLabel(yearKeyOf(dateStr))}${Number(dateStr.slice(5, 7))} 月 ${Number(dateStr.slice(8, 10))} 日`;
  return dateStr;
}

/* ---------- 選項清單（表單用） ---------- */
export function recentMonthKeys(count = 24, fromMonthKey = currentMonthKey()) {
  const out = [];
  for (let i = 0; i < count; i += 1) out.push(addMonths(fromMonthKey, -i));
  return out;
}

export function yearKeysAround(count = 6, fromYearKey = currentYearKey()) {
  const base = Number(fromYearKey);
  const out = [];
  for (let i = 0; i < count; i += 1) out.push(String(base - i));
  return out;
}

/* ---------- 排序 ---------- */
export function compareISODate(a, b) {
  return String(a || '').localeCompare(String(b || ''));
}

export function sortByDateDesc(rows = [], key = 'date') {
  return rows.slice().sort((x, y) => compareISODate(y[key], x[key]));
}

export default {
  ISO_DATE_PATTERN,
  MONTH_KEY_PATTERN,
  YEAR_KEY_PATTERN,
  isISODate,
  isMonthKey,
  isYearKey,
  parseISODate,
  toISO,
  todayISO,
  nowISO,
  currentMonthKey,
  currentYearKey,
  monthKeyOf,
  yearKeyOf,
  deriveDateKeys,
  addDays,
  addMonths,
  addYears,
  daysBetween,
  daysSince,
  isFutureDate,
  lastDayOfMonth,
  rangeOfMonth,
  rangeOfYear,
  enumerateDates,
  enumerateMonthsOfYear,
  dayLabel,
  monthLabel,
  yearLabel,
  weekdayOf,
  formatDate,
  recentMonthKeys,
  yearKeysAround,
  compareISODate,
  sortByDateDesc,
};
