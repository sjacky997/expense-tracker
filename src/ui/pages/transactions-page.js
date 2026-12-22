/* =========================================================
 * src/ui/pages/transactions-page.js — 交易頁控制器
 * ---------------------------------------------------------
 * 綁定 transactions.html 既有 id：
 *   表單  fType/fDate/fAmount/fCurrency/fRate/fChannel/fPlatform/
 *         fCategory/fSubcategory/fNote/fProduct/fStore/fQty/fShipping/fUrl
 *   篩選  filterMonth/filterType/filterCategory/filterChannel/
 *         filterCurrency/filterKeyword/clearFiltersBtn
 *   輸出  txTbody/sumIncome/sumExpense/sumNet/sumCount/emptyState
 * 渠道切線下時隱藏網購欄位；分類改變時連動子分類。
 * ========================================================= */

import {
  createTransaction,
  listTransactions,
  getSummary,
  getCategoryTree,
  getSubcategoriesOf,
  deleteTransaction,
} from '../../services/transaction-service.js';
import { getDisplayCurrency } from '../../config/app-config.js';
import { TRANSACTION_TYPE, CHANNEL } from '../../config/constants.js';
import { formatMoney, parseAmountToMinor } from '../../domain/money.js';
import { todayISO, monthKeyOf } from '../../domain/dates.js';
import { renderTable } from '../components/table.js';
import { showToast } from '../components/toast.js';
import { confirmModal } from '../components/modal.js';

const REQUIRED_IDS = ['txForm', 'txTbody'];

const el = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);
const val = (id) => { const n = el(id); return n ? String(n.value || '').trim() : ''; };
const num = (id) => { const n = el(id); return n ? Number(n.value || 0) : 0; };

export function createTransactionsPage() {
  const state = { filter: {}, type: TRANSACTION_TYPE.EXPENSE, currency: getDisplayCurrency() };

  /* ---------- 分類 / 平台連動 ---------- */
  function fillCategoryOptions() {
    const select = el('fCategory');
    if (!select) return;
    const tree = getCategoryTree(state.type);
    const current = select.value;
    select.innerHTML = '<option value="">— 請選擇 —</option>'
      + Object.keys(tree).map((k) => `<option value="${k}">${k}</option>`).join('');
    if (current) select.value = current;
    fillSubcategoryOptions();
  }

  function fillSubcategoryOptions() {
    const select = el('fSubcategory');
    if (!select) return;
    const parent = val('fCategory');
    const subs = parent ? getSubcategoriesOf(state.type, parent) : [];
    select.innerHTML = `<option value="">${subs.length ? '— 不指定 —' : '— 先選分類 —'}</option>`
      + subs.map((s) => `<option value="${s}">${s}</option>`).join('');
  }

  function toggleOnlineFields() {
    const online = val('fChannel') === CHANNEL.ONLINE;
    ['fPlatform', 'fProduct', 'fStore', 'fQty', 'fShipping', 'fUrl'].forEach((id) => {
      const node = el(id);
      if (!node) return;
      const field = node.closest('.field') || node.parentNode;
      field.style.display = online ? '' : 'none';
    });
  }

  function updateBasePreview() {
    const amount = val('fAmount');
    const currency = val('fCurrency') || state.currency;
    const hint = el('calcHint') || el('fBasePreview');
    if (!hint) return;
    if (!amount) { hint.textContent = ''; return; }
    const minor = parseAmountToMinor(amount, currency);
    hint.textContent = `原幣 ${formatMoney(minor, currency)}`;
  }

  /* ---------- 表單送出 ---------- */
  async function onSubmit(event) {
    event.preventDefault();
    const amount = val('fAmount');
    if (!amount) { showToast('請先填金額', 'error'); return; }

    const form = {
      date: val('fDate') || todayISO(),
      type: state.type,
      original_currency: val('fCurrency') || 'HKD',
      amount,
      channel: val('fChannel') || CHANNEL.OFFLINE,
      platform: val('fPlatform') || null,
      category: val('fCategory') || null,
      subcategory: val('fSubcategory') || null,
      note: val('fNote') || '',
      product_name: val('fProduct') || '',
      store_name: val('fStore') || '',
      quantity: num('fQty') || 1,
      shipping_minor: Math.round(num('fShipping') * 100),
      product_url: val('fUrl') || '',
    };
    if (form.channel !== CHANNEL.ONLINE) {
      form.platform = null;
      form.product_name = '';
      form.store_name = '';
      form.quantity = 1;
      form.shipping_minor = 0;
      form.product_url = '';
    }

    try {
      await createTransaction(form);
      showToast('已新增交易', 'success');
      const formEl = el('txForm');
      if (formEl) {
        formEl.reset();
        const dateInput = el('fDate');
        if (dateInput) dateInput.value = todayISO();
        const currency = el('fCurrency');
        if (currency) currency.value = state.currency;
      }
      toggleOnlineFields();
      await refresh();
    } catch (err) {
      showToast(err.message || '新增失敗', 'error');
    }
  }

  /* ---------- 列表 ---------- */
  function readFilters() {
    return {
      month: val('filterMonth') || undefined,
      type: val('filterType') || undefined,
      category: val('filterCategory') || undefined,
      channel: val('filterChannel') || undefined,
      original_currency: val('filterCurrency') || undefined,
      keyword: val('filterKeyword') || undefined,
    };
  }

  const COLUMNS = [
    { key: 'date', label: '日期' },
    {
      key: 'type',
      label: '類型',
      render: (row) => `<span class="badge ${row.type === TRANSACTION_TYPE.INCOME ? 'badge-type-income' : 'badge-type-expense'}">${row.type === TRANSACTION_TYPE.INCOME ? '收入' : '支出'}</span>`,
    },
    { key: 'category', label: '分類', render: (row) => row.subcategory ? `${row.category || '—'} / ${row.subcategory}` : (row.category || '—') },
    { key: 'channel', label: '渠道', render: (row) => (row.channel === CHANNEL.ONLINE ? '網購' : '線下') },
    { key: 'note', label: '備註' },
    {
      key: 'original_amount_minor',
      label: '金額',
      num: true,
      render: (row) => formatMoney(row.original_amount_minor, row.original_currency || 'HKD'),
    },
    {
      key: 'base_amount_minor',
      label: '折算 HKD',
      num: true,
      render: (row) => formatMoney(row.base_amount_minor || 0, 'HKD'),
    },
    {
      key: 'id',
      label: '',
      num: true,
      render: (row) => `<button class="btn btn-sm" data-del="${row.id}">刪除</button>`,
    },
  ];

  async function refresh() {
    try {
      const rows = await listTransactions(state.filter);
      const sorted = rows.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
      const host = el('txTbody');
      if (host) {
        const table = host.closest('table');
        const wrap = table ? table.closest('.table-wrap') : null;
        const html = renderTable(host, sorted, COLUMNS, { emptyText: '還沒有交易紀錄', emptyHint: '用左邊的表單新增第一筆' });
        if (wrap) wrap.style.display = sorted.length ? '' : 'none';
        const empty = el('emptyState');
        if (empty) empty.style.display = sorted.length ? 'none' : '';
      }

      const summary = await getSummary(state.filter, { displayCurrency: state.currency });
      const set = (id, text) => { const n = el(id); if (n) n.textContent = text; };
      set('sumIncome', formatMoney(summary.incomeMinor, state.currency));
      set('sumExpense', formatMoney(summary.expenseMinor, state.currency));
      set('sumNet', formatMoney(summary.netMinor, state.currency));
      set('sumCount', `${summary.count} 筆`);
      return rows;
    } catch (err) {
      showToast(`讀取交易失敗：${err.message}`, 'error');
      return [];
    }
  }

  async function onDelete(id) {
    const ok = await confirmModal({ title: '刪除交易', message: '刪除後仍可在資料庫復原，確定要刪除嗎？', confirmLabel: '刪除', danger: true });
    if (!ok) return;
    try {
      await deleteTransaction(id);
      showToast('已刪除', 'success');
      await refresh();
    } catch (err) {
      showToast(err.message || '刪除失敗', 'error');
    }
  }

  /* ---------- 綁定 ---------- */
  function bind() {
    const form = el('txForm');
    if (form) form.addEventListener('submit', onSubmit);

    const seg = el('typeSeg');
    if (seg) {
      seg.addEventListener('click', (event) => {
        const btn = event.target.closest('button[data-type]');
        if (!btn) return;
        state.type = btn.dataset.type;
        seg.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
        fillCategoryOptions();
      });
    }

    ['fChannel'].forEach((id) => {
      const node = el(id);
      if (node) node.addEventListener('change', toggleOnlineFields);
    });

    const category = el('fCategory');
    if (category) category.addEventListener('change', fillSubcategoryOptions);

    ['fAmount', 'fCurrency'].forEach((id) => {
      const node = el(id);
      if (node) node.addEventListener('input', updateBasePreview);
    });

    ['filterMonth', 'filterType', 'filterCategory', 'filterChannel', 'filterCurrency'].forEach((id) => {
      const node = el(id);
      if (node) node.addEventListener('change', async () => { state.filter = readFilters(); await refresh(); });
    });

    const keyword = el('filterKeyword');
    if (keyword) {
      let timer = null;
      keyword.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(async () => { state.filter = readFilters(); await refresh(); }, 220);
      });
    }

    const clear = el('clearFiltersBtn');
    if (clear) {
      clear.addEventListener('click', async () => {
        ['filterMonth', 'filterType', 'filterCategory', 'filterChannel', 'filterCurrency', 'filterKeyword'].forEach((id) => {
          const node = el(id);
          if (node) node.value = '';
        });
        state.filter = {};
        await refresh();
      });
    }

    const tbody = el('txTbody');
    if (tbody) {
      tbody.addEventListener('click', (event) => {
        const btn = event.target.closest('button[data-del]');
        if (btn) onDelete(btn.dataset.del);
      });
    }

    const toggle = el('toggleFormBtn');
    const card = el('formCard');
    if (toggle && card) {
      toggle.addEventListener('click', () => {
        const hidden = card.style.display === 'none';
        card.style.display = hidden ? '' : 'none';
        toggle.textContent = hidden ? '收起表單' : '新增交易';
      });
    }
  }

  async function mount() {
    if (typeof document === 'undefined') return { mounted: false, reason: 'no-dom' };
    const missing = REQUIRED_IDS.filter((id) => !el(id));
    if (missing.length) return { mounted: false, reason: `missing:${missing.join(',')}` };

    const dateInput = el('fDate');
    if (dateInput && !dateInput.value) dateInput.value = todayISO();
    const monthFilter = el('filterMonth');
    if (monthFilter && !monthFilter.value) monthFilter.value = monthKeyOf(todayISO());

    fillCategoryOptions();
    toggleOnlineFields();
    updateBasePreview();
    bind();
    const rows = await refresh();
    return { mounted: true, refresh, state, rows };
  }

  return { mount, refresh, state };
}

export async function initTransactionsPage() {
  return createTransactionsPage().mount();
}

export default { createTransactionsPage, initTransactionsPage };
