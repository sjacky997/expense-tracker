// 日期處理：除息日、發放日、付息週期、到期日。

export function parseDate(str) {
  if (!str || typeof str !== "string") return null;
  const d = new Date(str + "T00:00:00");
  return Number.isNaN(d.getTime()) ? null : d;
}

export function isValidDateStr(str) {
  return parseDate(str) !== null;
}

export function formatDate(date) {
  if (!date) return "";
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addMonths(date, months) {
  const d = new Date(date.getTime());
  d.setMonth(d.getMonth() + months);
  return d;
}

const FREQUENCY_MONTHS = {
  monthly: 1,
  quarterly: 3,
  semi_annual: 6,
  annual: 12,
  irregular: 0,
};

// 依週期推算下次發放日；不定期回傳 null。
export function nextPayDate(payDateStr, frequency) {
  const months = FREQUENCY_MONTHS[frequency] ?? 0;
  if (!months) return null;
  const base = parseDate(payDateStr);
  if (!base) return null;
  return formatDate(addMonths(base, months));
}
