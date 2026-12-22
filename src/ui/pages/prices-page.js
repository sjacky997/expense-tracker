/* =========================================================
 * src/ui/pages/prices-page.js — 物價頁控制器
 * ---------------------------------------------------------
 * 綁定 prices.html 既有 id：
 *   表單 fDate/fProduct/fSpec/fUnit/fPrice/fCurrency/fStore/fCountry/fNote
 *   篩選 filterProduct/filterStore/filterCountry/clearFiltersBtn
 *   輸出 priceTbody/emptyState/productList/storeList/unitList
 * 單價一律由「總價 ÷ 規格數量」算出，避免手動換算錯。
 * ========================================================= */

import {
  createPriceObservation,
  listPriceObservations,
  listProducts,
  listStores,
  deletePriceObservation,
  unitPriceOf,
} from '../../services/price-service.js';
import { getDisplayCurrency } from '../../config/app-config.js';
import { formatMoney, parseAmountToMinor } from '../../domain/money.js';
import { todayISO, monthKeyOf } from '../../domain/dates.js';
import { renderTable } from '../components/table.js';
import { showToast } from '../components/toast.js';
import { confirmModal } from '../components/modal.js';

const REQUIRED_IDS = ['priceForm', 'priceTbody'];

const el = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);
const val = (id) => { const n = el(id); return n ? String(n.value || '').trim() : ''; };

export function createPricesPage() {
  const state = { filter: {}, currency: getDisplayCurrency() };

  /* ---------- 建議清單 ---------- */
  async function refreshSuggestions() {
    try {
      const [products, stores, observations] = await Promise.all([
        listProducts(),
        listStores(),
        listPriceObservations({}),
      ]);

      const fill = (id, values) => {
        const list = el(id);
        if (!list) return;
        list.innerHTML = values.map((v) => `<option value="${String(v).replace(/"/g, '&quot;')}"></option>`).join('');
      };

      fill('productList', Array.from(new Set(products.map((p) => p.name).filter(Boolean))));
      fill('storeList', Array.from(new Set(stores.map((s) => s.name).filter(Boolean))));
      fill('unitList', Array.from(new Set(products.map((p) => p.default_unit || p.product_unit).filter(Boolean))));

      return { products, stores, observations };
    } catch (err) {
      showToast(`讀取商品資料失敗：${err.message}`, 'error');
      return { products: [], stores: [], observations: [] };
    }
  }

  /* ---------- 表單 ---------- */
  async function onSubmit(event) {
    event.preventDefault();
    const productName = val('fProduct');
    const price = val('fPrice');
    if (!productName) { showToast('請填商品名稱', 'error'); return; }
    if (!price) { showToast('請填價格', 'error'); return; }

    const currency = val('fCurrency') || 'HKD';
    const priceMinor = parseAmountToMinor(price, currency);
    if (priceMinor === null) { showToast('價格格式有誤', 'error'); return; }

    const form = {
      date: val('fDate') || todayISO(),
      product_name: productName,
      product_spec: val('fSpec') || '1',
      product_unit: val('fUnit') || '件',
      original_currency: currency,
      original_amount_minor: priceMinor,
      store_name: val('fStore') || '',
      country_code: val('fCountry') || 'HK',
      note: val('fNote') || '',
    };

    try {
      await createPriceObservation(form);
      showToast('已新增物價紀錄', 'success');
      const formEl = el('priceForm');
      if (formEl) {
        formEl.reset();
        const dateInput = el('fDate');
        if (dateInput) dateInput.value = todayISO();
        const currencyInput = el('fCurrency');
        if (currencyInput) currencyInput.value = state.currency;
      }
      await Promise.all([refresh(), refreshSuggestions()]);
    } catch (err) {
      showToast(err.message || '新增失敗', 'error');
    }
  }

  /* ---------- 列表 ---------- */
  function readFilters() {
    // 篩選鍵對齊 matchesPriceFilter（productName 精確、keyword 模糊）
    const keyword = [val('filterProduct'), val('filterStore')].filter(Boolean).join(' ');
    return {
      keyword: keyword || undefined,
      countryCode: val('filterCountry') || undefined,
    };
  }

  function columns() {
    return [
      { key: 'date', label: '日期' },
      { key: 'product_name', label: '商品' },
      { key: 'product_spec', label: '規格', render: (row) => `${row.product_spec || '1'} ${row.product_unit || ''}`.trim() },
      { key: 'store_name', label: '店舖', render: (row) => row.store_name || '—' },
      { key: 'country_code', label: '國家' },
      {
        key: 'original_amount_minor',
        label: '價格',
        num: true,
        render: (row) => formatMoney(row.original_amount_minor, row.original_currency || 'HKD'),
      },
      {
        key: 'unit_price',
        label: '單價',
        num: true,
        render: (row) => {
          const unit = unitPriceOf(row);
          return unit && unit.formatted ? unit.formatted : '—';
        },
      },
      {
        key: 'id',
        label: '',
        num: true,
        render: (row) => `<button class="btn btn-sm" data-del="${row.id}">刪除</button>`,
      },
    ];
  }

  async function refresh() {
    try {
      const rows = await listPriceObservations(state.filter);
      const sorted = rows.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
      const host = el('priceTbody');
      if (host) {
        renderTable(host, sorted, columns(), {
          emptyText: '還沒有物價紀錄',
          emptyHint: '記錄一次超市價格，之後就能比較各店差價',
        });
        const empty = el('emptyState');
        if (empty) empty.style.display = sorted.length ? 'none' : '';
      }
      return rows;
    } catch (err) {
      showToast(`讀取物價失敗：${err.message}`, 'error');
      return [];
    }
  }

  async function onDelete(id) {
    const ok = await confirmModal({ title: '刪除物價紀錄', message: '確定要刪除這筆紀錄嗎？', confirmLabel: '刪除', danger: true });
    if (!ok) return;
    try {
      await deletePriceObservation(id);
      showToast('已刪除', 'success');
      await refresh();
    } catch (err) {
      showToast(err.message || '刪除失敗', 'error');
    }
  }

  function bind() {
    const form = el('priceForm');
    if (form) form.addEventListener('submit', onSubmit);

    ['filterProduct', 'filterStore', 'filterCountry'].forEach((id) => {
      const node = el(id);
      if (!node) return;
      const handler = async () => { state.filter = readFilters(); await refresh(); };
      node.addEventListener('change', handler);
      if (node.tagName === 'INPUT') {
        let timer = null;
        node.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(handler, 220); });
      }
    });

    const clear = el('clearFiltersBtn');
    if (clear) {
      clear.addEventListener('click', async () => {
        ['filterProduct', 'filterStore', 'filterCountry'].forEach((id) => {
          const node = el(id);
          if (node) node.value = '';
        });
        state.filter = {};
        await refresh();
      });
    }

    const tbody = el('priceTbody');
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
        toggle.textContent = hidden ? '收起表單' : '新增物價';
      });
    }
  }

  async function mount() {
    if (typeof document === 'undefined') return { mounted: false, reason: 'no-dom' };
    const missing = REQUIRED_IDS.filter((id) => !el(id));
    if (missing.length) return { mounted: false, reason: `missing:${missing.join(',')}` };

    const dateInput = el('fDate');
    if (dateInput && !dateInput.value) dateInput.value = todayISO();
    const product = el('filterProduct');
    if (product && !product.value) product.value = '';

    bind();
    const [rows] = await Promise.all([refresh(), refreshSuggestions()]);
    return { mounted: true, refresh, state, rows, today: todayISO(), month: monthKeyOf(todayISO()) };
  }

  return { mount, refresh, state };
}

export async function initPricesPage() {
  return createPricesPage().mount();
}

export default { createPricesPage, initPricesPage };
