// 金額以最小單位整數儲存，避免浮點誤差。
// 顯示／CSV 進出時再換回主單位。

const CURRENCY_DECIMALS = {
  HKD: 2, USD: 2, SGD: 2, CNY: 2, EUR: 2, GBP: 2, AUD: 2, CAD: 2,
  JPY: 0, KRW: 0,
};

export function decimalsFor(currency = "HKD") {
  return CURRENCY_DECIMALS[currency] ?? 2;
}

// 主單位 -> 最小單位整數
export function toMinor(majorAmount, currency = "HKD") {
  const decimals = decimalsFor(currency);
  const factor = 10 ** decimals;
  return Math.round(Number(majorAmount) * factor);
}

// 最小單位整數 -> 主單位數字
export function toMajor(minor, currency = "HKD") {
  const decimals = decimalsFor(currency);
  return Number((minor / 10 ** decimals).toFixed(decimals));
}

export function add(a, b) {
  return (a || 0) + (b || 0);
}

export function subtract(a, b) {
  return (a || 0) - (b || 0);
}

// 格式化顯示，例如 HK$1,234.50
export function formatMinor(minor, currency = "HKD") {
  const major = toMajor(minor, currency);
  const decimals = decimalsFor(currency);
  const symbol = currency === "HKD" ? "HK$" : currency + " ";
  return `${symbol}${major.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}
