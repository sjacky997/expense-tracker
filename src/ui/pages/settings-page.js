/* =========================================================
 * src/ui/pages/settings-page.js — 設定頁控制器
 * ---------------------------------------------------------
 * 綁定 settings.html 既有 id：
 *   顯示幣 displayCurrency/saveDisplayBtn/resetDisplayBtn
 *   匯率表 rateTbody/saveRatesBtn/resetRatesBtn
 *   匯出   exportJsonBtn/exportCsvBtn/lastExportInfo
 *   匯入   importFile
 *   危險區 clearAllBtn
 *   資訊   dbInfo/infoDbName/infoDbVersion/infoTx/infoPrice/infoProduct/infoStore/infoDisplay
 * ========================================================= */

import {
  getRates,
  saveRates,
  resetRates,
  getRatesSource,
  persistRatesToDB,
} from '../../services/exchange-service.js';
import {
  exportJson,
  exportTransactionsCsv,
  exportPricesCsv,
  importData,
  inspectImport,
  clearAllData,
} from '../../services/import-export-service.js';
import { getBackupStatus, markBackedUp } from '../../services/backup-service.js';
import {
  getDisplayCurrency,
  setDisplayCurrency,
  BASE_CURRENCY,
  CURRENCIES,
} from '../../config/app-config.js';
import { IMPORT_MODE } from '../../config/constants.js';
import { getDBInfo } from '../../db/db.js';
import { showToast } from '../components/toast.js';
import { confirmModal } from '../components/modal.js';

const REQUIRED_IDS = ['displayCurrency', 'rateTbody'];

const el = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);
const setText = (id, text) => { const n = el(id); if (n) n.textContent = text; };

export function createSettingsPage() {
  const state = { currency: getDisplayCurrency(), rates: {} };

  /* ---------- 顯示幣 ---------- */
  function renderCurrencySelect() {
    const select = el('displayCurrency');
    if (!select) return;
    const list = (CURRENCIES || []).map((c) => c.code);
    select.innerHTML = list
      .map((code) => `<option value="${code}"${code === state.currency ? ' selected' : ''}>${code}</option>`)
      .join('');
  }

  function saveDisplayCurrency() {
    const select = el('displayCurrency');
    if (!select) return;
    state.currency = select.value || BASE_CURRENCY;
    setDisplayCurrency(state.currency);
    setText('infoDisplay', state.currency);
    showToast(`顯示幣已改為 ${state.currency}`, 'success');
  }

  function resetDisplayCurrency() {
    state.currency = BASE_CURRENCY;
    setDisplayCurrency(BASE_CURRENCY);
    const select = el('displayCurrency');
    if (select) select.value = BASE_CURRENCY;
    setText('infoDisplay', BASE_CURRENCY);
    showToast(`已重設為基準幣 ${BASE_CURRENCY}`, 'success');
  }

  /* ---------- 匯率 ---------- */
  function renderRates() {
    const tbody = el('rateTbody');
    if (!tbody) return;
    const rates = state.rates || getRates();
    const codes = Object.keys(rates).filter((code) => code !== BASE_CURRENCY).sort();

    if (!codes.length) {
      tbody.innerHTML = '<tr><td colspan="2" class="empty">目前沒有其他幣別</td></tr>';
      return;
    }

    tbody.innerHTML = codes.map((code) => `
      <tr>
        <td>${code}</td>
        <td class="num"><input type="number" min="0" step="0.0001" data-rate="${code}" value="${rates[code]}"></td>
      </tr>`).join('');
  }

  function readRateInputs() {
    const next = { ...(state.rates || getRates()) };
    const tbody = el('rateTbody');
    if (!tbody) return next;
    tbody.querySelectorAll('input[data-rate]').forEach((input) => {
      const value = Number(input.value);
      if (Number.isFinite(value) && value > 0) next[input.dataset.rate] = value;
    });
    return next;
  }

  async function saveRatesFromForm() {
    try {
      state.rates = readRateInputs();
      saveRates(state.rates);
      await persistRatesToDB(state.rates);
      renderRates();
      showToast('匯率已儲存', 'success');
    } catch (err) {
      showToast(`儲存匯率失敗：${err.message}`, 'error');
    }
  }

  function resetRatesFromForm() {
    resetRates();
    state.rates = getRates();
    renderRates();
    showToast('匯率已還原預設值', 'success');
  }

  /* ---------- 匯出 / 匯入 ---------- */
  async function doExportJson() {
    try {
      const { filename } = await exportJson();
      markBackedUp();
      setText('lastExportInfo', `上次匯出：${filename}`);
      showToast('已匯出 JSON', 'success');
    } catch (err) {
      showToast(`匯出失敗：${err.message}`, 'error');
    }
  }

  async function doExportCsv() {
    try {
      const tx = await exportTransactionsCsv();
      const price = await exportPricesCsv();
      showToast(`已匯出 CSV：交易 ${tx.count} 筆、物價 ${price.count} 筆`, 'success');
    } catch (err) {
      showToast(`匯出 CSV 失敗：${err.message}`, 'error');
    }
  }

  async function doImport(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const inspected = inspectImport(text);
      if (!inspected.ok) {
        showToast(`檔案格式有誤：${inspected.errors[0] && inspected.errors[0].message}`, 'error');
        return;
      }

      const c = inspected.counts;
      const ok = await confirmModal({
        title: '匯入資料',
        message: `將匯入交易 ${c.transactions} 筆、物價 ${c.price_observations} 筆、商品 ${c.products} 個、店舖 ${c.stores} 間。<br>合併模式：同 id 會覆蓋，不會清空現有資料。`,
        confirmLabel: '開始匯入',
      });
      if (!ok) return;

      const report = await importData(text, { mode: IMPORT_MODE.MERGE });
      showToast(`匯入完成${report.skippedTransactions ? `（略過 ${report.skippedTransactions} 筆）` : ''}`, 'success');
      await refreshInfo();
    } catch (err) {
      showToast(`匯入失敗：${err.message}`, 'error');
    }
  }

  async function doClearAll() {
    const ok = await confirmModal({
      title: '清空所有資料',
      message: '這會刪除所有交易、物價、商品與店舖紀錄，且無法復原。建議先匯出一份 JSON。',
      confirmLabel: '確定清空',
      danger: true,
    });
    if (!ok) return;
    try {
      await clearAllData();
      await refreshInfo();
      showToast('已清空資料', 'success');
    } catch (err) {
      showToast(`清空失敗：${err.message}`, 'error');
    }
  }

  /* ---------- DB 資訊 ---------- */
  async function refreshInfo() {
    try {
      const info = await getDBInfo();
      setText('infoDbName', info ? info.name : '—');
      setText('infoDbVersion', info ? String(info.version) : '—');
      const counts = (info && info.counts) || {};
      setText('infoTx', String(counts.transactions ?? '—'));
      setText('infoPrice', String(counts.price_observations ?? '—'));
      setText('infoProduct', String(counts.products ?? '—'));
      setText('infoStore', String(counts.stores ?? '—'));
      setText('infoDisplay', state.currency);
      const source = getRatesSource();
      const dbInfo = el('dbInfo');
      if (dbInfo) {
        dbInfo.textContent = `匯率來源：${source === 'db' ? '資料庫' : source === 'local' ? '本機設定' : '預設值'}`;
      }
      return info;
    } catch (err) {
      showToast(`讀取資料庫資訊失敗：${err.message}`, 'error');
      return null;
    }
  }

  /* ---------- 綁定 ---------- */
  function bind() {
    const on = (id, event, handler) => {
      const node = el(id);
      if (node) node.addEventListener(event, handler);
    };

    on('saveDisplayBtn', 'click', saveDisplayCurrency);
    on('resetDisplayBtn', 'click', resetDisplayCurrency);
    on('saveRatesBtn', 'click', saveRatesFromForm);
    on('resetRatesBtn', 'click', resetRatesFromForm);
    on('exportJsonBtn', 'click', doExportJson);
    on('exportCsvBtn', 'click', doExportCsv);
    on('refreshInfoBtn', 'click', refreshInfo);
    on('clearAllBtn', 'click', doClearAll);

    const file = el('importFile');
    if (file) {
      file.addEventListener('change', async () => {
        const picked = file.files && file.files[0];
        await doImport(picked);
        file.value = '';
      });
    }
  }

  async function mount() {
    if (typeof document === 'undefined') return { mounted: false, reason: 'no-dom' };
    const missing = REQUIRED_IDS.filter((id) => !el(id));
    if (missing.length) return { mounted: false, reason: `missing:${missing.join(',')}` };

    state.rates = getRates();
    renderCurrencySelect();
    renderRates();
    bind();

    const info = await refreshInfo();
    const backup = getBackupStatus();
    setText('lastExportInfo', backup.message);
    return { mounted: true, state, info, backup };
  }

  return { mount, refreshInfo, state };
}

export async function initSettingsPage() {
  return createSettingsPage().mount();
}

export default { createSettingsPage, initSettingsPage };
