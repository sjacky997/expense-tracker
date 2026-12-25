// 跨模組共用的帳戶／產品選項與對照表。
import * as accountsService from "../accounts/accounts.service.js";
import * as productsService from "../products/products.service.js";

// 同名券商可能開多個幣種／類型帳戶，標籤需帶出幣種與類型以便分辨。
export function accountLabel(a) {
  const parts = [a.broker_name, a.currency, a.account_type].filter(Boolean);
  return parts.join(" · ");
}

export async function accountOptions() {
  const list = await accountsService.list();
  return list.map((a) => ({ value: a.id, label: accountLabel(a) }));
}

export async function productOptions() {
  const list = await productsService.list();
  return list.map((p) => ({ value: p.id, label: `${p.code} ${p.name}`.trim() }));
}

export async function accountMap() {
  const list = await accountsService.list();
  return Object.fromEntries(list.map((a) => [a.id, accountLabel(a)]));
}

export async function productMap() {
  const list = await productsService.list();
  return Object.fromEntries(list.map((p) => [p.id, `${p.code} ${p.name}`.trim()]));
}
