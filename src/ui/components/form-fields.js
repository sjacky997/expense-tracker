/* =========================================================
 * src/ui/components/form-fields.js — 表單欄位
 * ---------------------------------------------------------
 * 目的：把「金額 / 日期 / 幣別 / 渠道 / 分類」這些重複出現的
 * 欄位統一產生，避免五份 HTML 各寫一份、驗證規則各一套。
 * ========================================================= */

import {
  CURRENCIES,
  COUNTRIES,
  PLATFORMS,
  getDisplayCurrency,
} from '../../config/app-config.js';
import { TRANSACTION_TYPE, CHANNEL } from '../../config/constants.js';
import { EXPENSE_CATEGORY_TREE, INCOME_CATEGORY_TREE } from '../../domain/models.js';
import { todayISO } from '../../domain/dates.js';
import { escapeHtml } from './table.js';

/* ---------- 單一欄位 ---------- */
export function fieldHtml(options = {}) {
  const {
    id = '',
    label = '',
    type = 'text',
    value = '',
    placeholder = '',
    hint = '',
    required = false,
    min = null,
    max = null,
    step = null,
    attrs = {},
    options: list = null,
    name = '',
  } = options;

  const common = [
    id ? `id="${escapeHtml(id)}"` : '',
    name ? `name="${escapeHtml(name)}"` : '',
    required ? 'required' : '',
    placeholder ? `placeholder="${escapeHtml(placeholder)}"` : '',
    min !== null ? `min="${escapeHtml(min)}"` : '',
    max !== null ? `max="${escapeHtml(max)}"` : '',
    step !== null ? `step="${escapeHtml(step)}"` : '',
    ...Object.keys(attrs).map((k) => `${k}="${escapeHtml(attrs[k])}"`),
  ].filter(Boolean).join(' ');

  let control;
  if (type === 'select') {
    const opts = (list || []).map((item) => {
      const val = typeof item === 'string' ? item : item.value;
      const text = typeof item === 'string' ? item : item.label;
      const selected = String(val) === String(value) ? ' selected' : '';
      return `<option value="${escapeHtml(val)}"${selected}>${escapeHtml(text)}</option>`;
    }).join('');
    control = `<select ${common}>${opts}</select>`;
  } else if (type === 'textarea') {
    control = `<textarea ${common} rows="${attrs.rows || 3}">${escapeHtml(value)}</textarea>`;
  } else {
    control = `<input type="${escapeHtml(type)}" ${common} value="${escapeHtml(value)}">`;
  }

  return `<div class="field">
  ${label ? `<label for="${escapeHtml(id)}">${escapeHtml(label)}${required ? ' *' : ''}</label>` : ''}
  ${control}
  ${hint ? `<small class="hint">${escapeHtml(hint)}</small>` : ''}
</div>`;
}

/* ---------- 金額欄位（整數最小單位的介面） ---------- */
export function amountFieldHtml(options = {}) {
  const { id = 'amount', label = '金額', currency = getDisplayCurrency(), value = '' } = options;
  return fieldHtml({
    id,
    label,
    type: 'number',
    min: 0,
    step: '0.01',
    value,
    required: true,
    placeholder: '0.00',
    hint: `以 ${currency} 輸入，送出時轉為最小單位整數`,
  });
}

/* ---------- 日期 ---------- */
export function dateFieldHtml(options = {}) {
  return fieldHtml({
    id: options.id || 'date',
    label: options.label || '日期',
    type: 'date',
    value: options.value || todayISO(),
    required: options.required !== false,
  });
}

/* ---------- 幣別 / 國家 / 渠道 ---------- */
export function currencyFieldHtml(options = {}) {
  const { id = 'currency', label = '幣別', value = 'HKD' } = options;
  const list = (CURRENCIES || [])
    .map((c) => ({ value: c.code, label: `${c.code} ${c.symbol || ''} ${c.name_zh || ''}`.trim() }))
    .sort((a, b) => a.value.localeCompare(b.value));
  return fieldHtml({ id, label, type: 'select', value, options: list });
}

export function countryFieldHtml(options = {}) {
  const { id = 'country', label = '國家 / 地區', value = 'HK' } = options;
  const list = (COUNTRIES || []).map((c) => ({ value: c.code, label: c.name_zh || c.code }));
  return fieldHtml({ id, label, type: 'select', value, options: list });
}

export function channelFieldHtml(options = {}) {
  const { id = 'channel', label = '渠道', value = CHANNEL.OFFLINE } = options;
  const list = [
    { value: CHANNEL.OFFLINE, label: '線下' },
    { value: CHANNEL.ONLINE, label: '網購' },
  ];
  return fieldHtml({ id, label, type: 'select', value, options: list });
}

export function platformFieldHtml(options = {}) {
  const { id = 'platform', label = '平台', value = '', channel = '' } = options;
  const list = [{ value: '', label: '— 不指定 —' }].concat(
    (PLATFORMS || [])
      .filter((p) => !channel || p.channel === channel)
      .map((p) => ({ value: p.code, label: p.label || p.code })),
  );
  return fieldHtml({ id, label, type: 'select', value, options: list });
}

/* ---------- 分類（兩級） ---------- */
export function categoryFieldHtml(options = {}) {
  const { id = 'category', label = '分類', type = TRANSACTION_TYPE.EXPENSE, value = '' } = options;
  const tree = type === TRANSACTION_TYPE.INCOME ? INCOME_CATEGORY_TREE : EXPENSE_CATEGORY_TREE;
  const list = [{ value: '', label: '— 請選擇 —' }].concat(
    Object.keys(tree || {}).map((key) => ({ value: key, label: key })),
  );
  return fieldHtml({ id, label, type: 'select', value, options: list, required: true });
}

export function subcategoryFieldHtml(options = {}) {
  const { id = 'subcategory', label = '子分類', type = TRANSACTION_TYPE.EXPENSE, parent = '', value = '' } = options;
  const tree = type === TRANSACTION_TYPE.INCOME ? INCOME_CATEGORY_TREE : EXPENSE_CATEGORY_TREE;
  const subs = (tree && tree[parent]) || [];
  const list = [{ value: '', label: subs.length ? '— 不指定 —' : '— 先選分類 —' }]
    .concat(subs.map((s) => ({ value: s, label: s })));
  return fieldHtml({ id, label, type: 'select', value, options: list });
}

/* ---------- 讀值輔助 ---------- */
export function readFormValues(root) {
  const result = {};
  if (!root) return result;
  root.querySelectorAll('input, select, textarea').forEach((el) => {
    const key = el.id || el.name;
    if (!key) return;
    if (el.type === 'checkbox') result[key] = el.checked;
    else result[key] = el.value;
  });
  return result;
}

export function setFormValues(root, values = {}) {
  if (!root) return;
  Object.keys(values).forEach((key) => {
    const el = root.querySelector(`#${key}, [name="${key}"]`);
    if (!el) return;
    if (el.type === 'checkbox') el.checked = Boolean(values[key]);
    else el.value = values[key] ?? '';
  });
}

export function clearForm(root) {
  if (!root) return;
  root.querySelectorAll('input, select, textarea').forEach((el) => {
    if (el.type === 'checkbox') el.checked = false;
    else if (el.tagName === 'SELECT') el.selectedIndex = 0;
    else el.value = '';
  });
}

/** 顯示欄位錯誤（在 .field 內插入 .hint.error） */
export function showFieldError(root, fieldId, message) {
  if (!root) return;
  const el = root.querySelector(`#${fieldId}`);
  if (!el) return;
  const field = el.closest('.field') || el.parentNode;
  let hint = field.querySelector('small.hint.error');
  if (!hint) {
    hint = document.createElement('small');
    hint.className = 'hint error';
    field.appendChild(hint);
  }
  hint.textContent = message;
  el.setAttribute('aria-invalid', 'true');
}

export function clearFieldErrors(root) {
  if (!root) return;
  root.querySelectorAll('small.hint.error').forEach((n) => n.remove());
  root.querySelectorAll('[aria-invalid]').forEach((n) => n.removeAttribute('aria-invalid'));
}

export default {
  fieldHtml,
  amountFieldHtml,
  dateFieldHtml,
  currencyFieldHtml,
  countryFieldHtml,
  channelFieldHtml,
  platformFieldHtml,
  categoryFieldHtml,
  subcategoryFieldHtml,
  readFormValues,
  setFormValues,
  clearForm,
  showFieldError,
  clearFieldErrors,
};
