/* =========================================================
 * src/ui/pages/compare-page.js — 比較頁控制器
 * ---------------------------------------------------------
 * 綁定 compare.html 既有 id：dimSeg / productSelect / resultTbody /
 * sumMin / sumMax / sumDiff / sumMinLabel / sumMaxLabel / compareChart。
 * 三個維度共用同一套渲染，只換分組方式。
 * ========================================================= */

import {
  compareByDimension,
  listProductsForComparison,
  summarizeResult,
  toBarChartData,
} from '../../services/comparison-service.js';
import { listPriceObservations } from '../../services/price-service.js';
import { COMPARE_DIMENSION } from '../../config/constants.js';
import { formatMoney } from '../../domain/money.js';
import { renderTable } from '../components/table.js';
import { showToast } from '../components/toast.js';

const REQUIRED_IDS = ['productSelect', 'resultTbody'];

const el = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);
const setText = (id, text) => { const n = el(id); if (n) n.textContent = text; };

const DIMENSION_LABEL = {
  [COMPARE_DIMENSION.STORE]: '店舖',
  [COMPARE_DIMENSION.COUNTRY]: '國家 / 地區',
  [COMPARE_DIMENSION.PERIOD]: '時期',
};

export function createComparePage() {
  const state = { dimension: COMPARE_DIMENSION.STORE, productKey: '', rows: [], result: null };
  let chart = null;

  async function loadProductOptions() {
    const select = el('productSelect');
    if (!select) return [];
    try {
      const observations = await listPriceObservations({});
      state.observations = observations;
      const products = await listProductsForComparison({ rows: observations });

      const options = products.map((p) => {
        const key = p.key || p.productKey || [p.name, p.spec, p.unit].filter(Boolean).join('|');
        const label = p.label || [p.name, p.spec, p.unit].filter(Boolean).join(' ');
        return { key, label };
      });

      select.innerHTML = options.length
        ? options.map((o) => `<option value="${o.key.replace(/"/g, '&quot;')}">${o.label}</option>`).join('')
        : '<option value="">— 先新增物價紀錄 —</option>';

      state.productKey = select.value || '';
      return options;
    } catch (err) {
      showToast(`讀取商品失敗：${err.message}`, 'error');
      return [];
    }
  }

  function columns() {
    const dimensionLabel = DIMENSION_LABEL[state.dimension] || '項目';
    return [
      { key: 'label', label: dimensionLabel },
      { key: 'formattedBase', label: '基準價（HKD）', num: true },
      {
        key: 'diffMinor',
        label: '與基準差',
        num: true,
        render: (row) => {
          if (row.isBaseline) return '<span class="badge badge-success">基準</span>';
          const sign = row.diffMinor > 0 ? '+' : '';
          return `${sign}${formatMoney(row.diffMinor, 'HKD')}（${row.diffPercent > 0 ? '+' : ''}${Number(row.diffPercent || 0).toFixed(1)}%）`;
        },
      },
      { key: 'date', label: '資料日期', render: (row) => row.date || '—' },
      { key: 'count', label: '樣本數', num: true },
    ];
  }

  function renderSummary(result) {
    const summary = summarizeResult(result);
    setText('sumMin', result.rows.length ? formatMoney(result.minMinor, 'HKD') : '—');
    setText('sumMax', result.rows.length ? formatMoney(result.maxMinor, 'HKD') : '—');
    setText('sumDiff', result.rows.length ? summary.formattedSpread || formatMoney(summary.spreadMinor, 'HKD') : '—');
    setText('sumMinLabel', summary.cheapestLabel || '');
    setText('sumMaxLabel', summary.highestLabel || '');
  }

  function renderChart(result) {
    const canvas = el('compareChart');
    if (!canvas || typeof window === 'undefined' || !window.Chart) return;
    const data = toBarChartData(result);

    if (chart) {
      chart.data.labels = data.labels;
      chart.data.datasets[0].data = data.values;
      chart.update();
      return;
    }
    chart = new window.Chart(canvas, {
      type: 'bar',
      data: {
        labels: data.labels,
        datasets: [{ label: '基準價（HKD）', data: data.values, borderWidth: 0 }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true } },
      },
    });
  }

  async function refresh() {
    if (!state.productKey) {
      renderTable(el('resultTbody'), [], columns(), { emptyText: '尚未選擇商品' });
      renderSummary({ rows: [] });
      return null;
    }
    try {
      const rows = state.observations || (await listPriceObservations({}));
      state.rows = rows;
      const result = await compareByDimension(state.dimension, state.productKey, { rows });
      state.result = result;

      renderTable(el('resultTbody'), result.rows, columns(), {
        emptyText: '這個商品還沒有可比較的資料',
        emptyHint: '同一商品在不同店舖 / 國家各記一次，就能比較',
      });
      renderSummary(result);
      renderChart(result);

      const empty = el('emptyState');
      if (empty) empty.style.display = result.rows.length ? 'none' : '';
      const tableCard = el('tableCard');
      if (tableCard) tableCard.style.display = result.rows.length ? '' : 'none';
      return result;
    } catch (err) {
      showToast(`比較失敗：${err.message}`, 'error');
      return null;
    }
  }

  function bind() {
    const seg = el('dimSeg');
    if (seg) {
      seg.addEventListener('click', (event) => {
        const btn = event.target.closest('button[data-dim]');
        if (!btn) return;
        state.dimension = btn.dataset.dim;
        seg.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
        refresh();
      });
    }

    const select = el('productSelect');
    if (select) {
      select.addEventListener('change', () => {
        state.productKey = select.value;
        refresh();
      });
    }
  }

  async function mount() {
    if (typeof document === 'undefined') return { mounted: false, reason: 'no-dom' };
    const missing = REQUIRED_IDS.filter((id) => !el(id));
    if (missing.length) return { mounted: false, reason: `missing:${missing.join(',')}` };

    const active = el('dimSeg') ? el('dimSeg').querySelector('button.active[data-dim]') : null;
    if (active) state.dimension = active.dataset.dim;

    bind();
    await loadProductOptions();
    const result = await refresh();
    return { mounted: true, refresh, state, result };
  }

  return { mount, refresh, state };
}

export async function initComparePage() {
  return createComparePage().mount();
}

export default { createComparePage, initComparePage };
