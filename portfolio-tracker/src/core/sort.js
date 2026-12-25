// 自然排序：數字部分按數值、文字部分按字典序，代號可含前導零。

export function naturalCompare(a, b) {
  return String(a ?? "").localeCompare(String(b ?? ""), "zh-Hans-CN", {
    numeric: true,
    sensitivity: "base",
  });
}

// 空值一律排在最後。
function compareValues(x, y) {
  if (x === "" && y === "") return 0;
  if (x === "") return 1;
  if (y === "") return -1;
  return naturalCompare(x, y);
}

// 回傳排序後的新陣列，不改動原陣列。
// opts:
//   key          主要排序欄位
//   direction    "asc" | "desc"（預設 asc）
//   secondaryKey 次要排序欄位，主要欄位相同時依此欄遞增（如群組內按代號）
//   accessor     可選，由列紀錄取出比較值（例如取顯示標籤而非存儲值）
export function sortBy(rows, { key, direction = "asc", secondaryKey = null, accessor = null } = {}) {
  const dir = direction === "desc" ? -1 : 1;
  const primary = (r) => String(accessor ? accessor(r) : r[key] ?? "");
  return [...rows].sort((x, y) => {
    const c = dir * compareValues(primary(x), primary(y));
    if (c !== 0 || !secondaryKey) return c;
    return compareValues(String(x[secondaryKey] ?? ""), String(y[secondaryKey] ?? ""));
  });
}
