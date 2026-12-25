// 唯讀聚合：持倉推算、股息分幣種統計。不修改明細。

// 由買賣交易推算各產品淨持倉數量與買入成本（最小單位）。
export function holdingsFromTransactions(transactions) {
  const map = new Map();
  for (const t of transactions) {
    if (!t.product_id) continue;
    if (!map.has(t.product_id)) {
      map.set(t.product_id, { product_id: t.product_id, quantity: 0, cost_minor: 0 });
    }
    const h = map.get(t.product_id);
    const qty = Number(t.quantity) || 0;
    if (t.type === "buy") {
      h.quantity += qty;
      h.cost_minor += (Number(t.price_minor) || 0) * qty;
    } else if (t.type === "sell") {
      h.quantity -= qty;
    }
  }
  return [...map.values()];
}

// 股息依幣種分組：總額、稅、筆數。
export function dividendsByCurrency(dividends) {
  const out = {};
  for (const d of dividends) {
    const c = d.currency || "HKD";
    if (!out[c]) out[c] = { total_minor: 0, tax_minor: 0, count: 0 };
    out[c].total_minor += Number(d.total_amount_minor) || 0;
    out[c].tax_minor += Number(d.tax_minor) || 0;
    out[c].count += 1;
  }
  return out;
}

export function count(list) {
  return Array.isArray(list) ? list.length : 0;
}
