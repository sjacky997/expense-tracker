// 匯率換算與基準幣轉換。
// rates[currency] = 1 單位外幣兌換的基準幣金額（主單位）。

let baseCurrency = "HKD";
let rates = {};

export function configureFx({ baseCurrency: base, rates: rateMap } = {}) {
  if (base) baseCurrency = base;
  if (rateMap) rates = rateMap;
}

export function getBaseCurrency() {
  return baseCurrency;
}

export function getRates() {
  return { ...rates };
}

// 外幣最小單位 -> 基準幣最小單位；同幣種直接回傳。
export function convertToBase(minor, currency) {
  if (currency === baseCurrency) return minor;
  const rate = rates[currency];
  if (rate === undefined) return null;
  return Math.round(minor * rate);
}
