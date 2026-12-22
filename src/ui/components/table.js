/* =========================================================
 * src/ui/components/table.js — 資料表渲染
 * ---------------------------------------------------------
 * 欄位定義驅動：
 *   { key, label, num?, width?, render?(row, index) }
 * 支援空狀態、列點擊、排序（數字欄用數值比較）。
 * 只產生 DOM，不碰資料層。
 * ========================================================= */

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 產生表格 HTML 字串（方便測試與 innerHTML 快路徑） */
export function renderTableHtml(rows = [], columns = [], options = {}) {
  const { emptyText = '還沒有資料', emptyHint = '', rowClass = null, tableClass = '' } = options;

  if (!rows.length) {
    return `<div class="empty"><h3>${escapeHtml(emptyText)}</h3>${
      emptyHint ? `<p>${escapeHtml(emptyHint)}</p>` : ''
    }</div>`;
  }

  const head = columns.map((col) => {
    const cls = col.num ? ' class="num"' : '';
    const width = col.width ? ` style="width:${col.width}"` : '';
    return `<th${cls}${width}>${escapeHtml(col.label)}</th>`;
  }).join('');

  const body = rows.map((row, index) => {
    const extra = typeof rowClass === 'function' ? rowClass(row, index) : '';
    const cells = columns.map((col) => {
      const raw = typeof col.render === 'function' ? col.render(row, index) : row[col.key];
      const cls = col.num ? ' class="num"' : '';
      return `<td${cls}>${raw === undefined || raw === null ? '' : raw}</td>`;
    }).join('');
    return `<tr data-index="${index}"${extra ? ` class="${escapeHtml(extra)}"` : ''}>${cells}</tr>`;
  }).join('');

  return `<div class="table-wrap"><table${tableClass ? ` class="${escapeHtml(tableClass)}"` : ''}>
<thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

/**
 * 把表格掛到容器
 * @param {Element|string} target 元素或選擇器
 * @param {Array} rows
 * @param {Array} columns
 * @param {Object} [options] 同 renderTableHtml，另有 onRowClick(row, index, event)
 */
export function renderTable(target, rows = [], columns = [], options = {}) {
  const host = typeof target === 'string'
    ? (typeof document !== 'undefined' ? document.querySelector(target) : null)
    : target;
  if (!host) return null;

  host.innerHTML = renderTableHtml(rows, columns, options);

  if (typeof options.onRowClick === 'function') {
    host.querySelectorAll('tbody tr[data-index]').forEach((tr) => {
      tr.style.cursor = 'pointer';
      tr.addEventListener('click', (event) => {
        const index = Number(tr.dataset.index);
        options.onRowClick(rows[index], index, event);
      });
    });
  }
  return host;
}

/** 常用欄位工廠 */
export function numberColumn(key, label, formatter = (v) => v) {
  return { key, label, num: true, render: (row) => formatter(row[key], row) };
}

export function textColumn(key, label, formatter = (v) => v) {
  return { key, label, render: (row) => escapeHtml(formatter(row[key], row)) };
}

export function badgeColumn(key, label, map = {}) {
  return {
    key,
    label,
    render: (row) => {
      const item = map[row[key]] || { text: row[key], cls: '' };
      const text = typeof item === 'string' ? item : item.text;
      const cls = typeof item === 'string' ? '' : item.cls;
      return `<span class="badge ${cls}">${escapeHtml(text)}</span>`;
    },
  };
}

/** 依欄位 key 排序（回傳新陣列，不改原陣列） */
export function sortRows(rows = [], key, direction = 'desc') {
  const factor = direction === 'asc' ? 1 : -1;
  return rows.slice().sort((a, b) => {
    const va = a[key];
    const vb = b[key];
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * factor;
    return String(va ?? '').localeCompare(String(vb ?? '')) * factor;
  });
}

export { escapeHtml };

export default { renderTable, renderTableHtml, numberColumn, textColumn, badgeColumn, sortRows, escapeHtml };
