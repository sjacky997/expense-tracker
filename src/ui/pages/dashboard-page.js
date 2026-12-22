/* =========================================================
 * src/ui/pages/dashboard-page.js — Dashboard 頁控制器
 * ---------------------------------------------------------
 * 綁定 index.html 既有 id（monthPicker / yearPicker / viewSeg /
 * totalIncome / totalExpense / totalNet / mainChart / dbStatus ...），
 * 若頁面缺少必要節點則不接管，直接回傳 mounted:false。
 * 圖表用 Chart.js（頁面已從 CDN 載入），沒有 Chart 時只更新數字。
 * ========================================================= */

import { loadMonthDashboard, loadYearDashboard, listAvailablePeriods, toChartDatasets } from '../../services/dashboard-service.js';
import { getDisplayCurrency } from '../../config/app-config.js';
import { DASHBOARD_VIEW } from '../../config/constants.js';
import { formatMoney } from '../../domain/money.js';
import { showToast } from '../components/toast.js';

const REQUIRED_IDS = ['viewSeg', 'monthPicker', 'totalIncome', 'totalExpense', 'totalNet'];

function el(id) {
  return typeof document !== 'undefined' ? document.getElementById(id) : null;
}

function setText(id, text) {
  const node = el(id);
  if (node) node.textContent = text;
}

function money(minor, currency) {
  return formatMoney(minor || 0, currency);
}

export function createDashboardPage() {
  const state = { view: DASHBOARD_VIEW.MONTH, monthKey: '', yearKey: '', currency: getDisplayCurrency() };
  let chart = null;

  function renderSummary(summary) {
    setText('totalIncome', money(summary.incomeMinor, state.currency));
    setText('totalExpense', money(summary.expenseMinor, state.currency));
    setText('totalNet', money(summary.netMinor, state.currency));
    const badge = el('chartCurrencyBadge');
    if (badge) badge.textContent = state.currency;
  }

  function renderChart(series) {
    const canvas = el('mainChart');
    if (!canvas || typeof window === 'undefined' || !window.Chart) return;
    const datasets = toChartDatasets(series).map((ds) => ({
      label: ds.label,
      data: ds.data,
      borderWidth: 2,
      tension: 0.3,
      fill: false,
      pointRadius: 2,
    }));

    if (chart) {
      chart.data.labels = series.labels;
      chart.data.datasets.forEach((ds, i) => { ds.data = datasets[i].data; });
      chart.update();
      return;
    }

    chart = new window.Chart(canvas, {
      type: 'line',
      data: { labels: series.labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: { position: 'bottom' } },
        scales: { y: { beginAtZero: true } },
      },
    });
  }

  async function refresh() {
    try {
      const data = state.view === DASHBOARD_VIEW.YEAR
        ? await loadYearDashboard({ yearKey: state.yearKey, displayCurrency: state.currency })
        : await loadMonthDashboard({ monthKey: state.monthKey, displayCurrency: state.currency });

      renderSummary(data.summary);
      renderChart(data.series);
      const empty = el('emptyState');
      if (empty) empty.style.display = data.rows.length ? 'none' : '';
      return data;
    } catch (err) {
      showToast(`讀取失敗：${err.message}`, 'error');
      return null;
    }
  }

  async function syncPickers() {
    const periods = await listAvailablePeriods();
    const monthPicker = el('monthPicker');
    const yearPicker = el('yearPicker');
    if (monthPicker && !monthPicker.value) monthPicker.value = state.monthKey || periods.months[0];
    if (yearPicker && !yearPicker.value) yearPicker.value = state.yearKey || periods.years[0];
    state.monthKey = (monthPicker && monthPicker.value) || state.monthKey || periods.months[0];
    state.yearKey = (yearPicker && yearPicker.value) || state.yearKey || periods.years[0];
  }

  function bind() {
    const seg = el('viewSeg');
    if (seg) {
      seg.addEventListener('click', (event) => {
        const btn = event.target.closest('button[data-view]');
        if (!btn) return;
        state.view = btn.dataset.view;
        seg.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
        const monthPicker = el('monthPicker');
        const yearPicker = el('yearPicker');
        if (monthPicker) monthPicker.style.display = state.view === DASHBOARD_VIEW.MONTH ? '' : 'none';
        if (yearPicker) yearPicker.style.display = state.view === DASHBOARD_VIEW.YEAR ? '' : 'none';
        refresh();
      });
    }

    ['monthPicker', 'yearPicker'].forEach((id) => {
      const node = el(id);
      if (!node) return;
      node.addEventListener('change', () => {
        if (id === 'monthPicker') state.monthKey = node.value;
        else state.yearKey = node.value;
        refresh();
      });
    });
  }

  async function mount() {
    if (typeof document === 'undefined') return { mounted: false, reason: 'no-dom' };
    const missing = REQUIRED_IDS.filter((id) => !el(id));
    if (missing.length) return { mounted: false, reason: `missing:${missing.join(',')}` };

    await syncPickers();
    bind();
    const data = await refresh();
    return { mounted: true, refresh, state, data };
  }

  return { mount, refresh, state };
}

export async function initDashboardPage() {
  return createDashboardPage().mount();
}

export default { createDashboardPage, initDashboardPage };
