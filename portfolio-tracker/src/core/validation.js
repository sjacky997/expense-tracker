// 欄位驗證。規則範例：
// { name: { required: true, type: "string" },
//   currency: { enum: ["HKD","USD","CNY",...] },
//   trade_date: { type: "date" },
//   quantity: { type: "number", min: 0 } }

import { isValidDateStr } from "./dates.js";

export function isNonEmptyString(v) {
  return typeof v === "string" && v.trim() !== "";
}

export function validate(record, rules) {
  const errors = {};
  for (const [field, rule] of Object.entries(rules)) {
    const value = record[field];
    const empty = value === undefined || value === null || value === "";

    if (rule.required && empty) {
      errors[field] = "必填";
      continue;
    }
    if (empty) continue;

    if (rule.enum && !rule.enum.includes(value)) {
      errors[field] = "數值無效";
    } else if (rule.type === "date" && !isValidDateStr(value)) {
      errors[field] = "日期無效";
    } else if (rule.type === "number" && Number.isNaN(Number(value))) {
      errors[field] = "必須為數字";
    } else if (rule.type === "number" && rule.min !== undefined && Number(value) < rule.min) {
      errors[field] = "不可小於 " + rule.min;
    }
  }
  return { valid: Object.keys(errors).length === 0, errors };
}
