// 通用 CRUD 頁面工廠：列表 + 表單彈窗 + 刪除確認。
import { h, clear, toast, openModal } from "./components/dom.js";
import { datePicker } from "./components/date-picker.js";
import { toMinor, toMajor } from "../core/money.js";
import { sortBy } from "../core/sort.js";
import {
  CURRENCIES, PRODUCT_TYPES, TXN_TYPES, FLOW_TYPES, FREQUENCIES,
} from "../core/constants.js";

const STATIC_OPTIONS = {
  currency: CURRENCIES.map((v) => ({ value: v, label: v })),
  product_type: PRODUCT_TYPES,
  txn_type: TXN_TYPES,
  flow_type: FLOW_TYPES,
  frequency: FREQUENCIES,
};

function makeControl(field, value, dynamicOptions) {
  const staticOpts = field.options || STATIC_OPTIONS[field.type];
  if (["select", "currency", "product_type", "txn_type", "flow_type", "frequency"].includes(field.type)) {
    const sel = h("select", { name: field.key });
    sel.append(h("option", { value: "", text: "請選擇" }));
    (staticOpts || []).forEach((o) => {
      const op = h("option", { value: o.value, text: o.label });
      if (String(o.value) === String(value)) op.selected = true;
      sel.append(op);
    });
    return sel;
  }
  if (field.type === "account" || field.type === "product") {
    const sel = h("select", { name: field.key });
    sel.append(h("option", { value: "", text: "請選擇" }));
    (dynamicOptions[field.type] || []).forEach((o) => {
      const op = h("option", { value: o.value, text: o.label });
      if (String(o.value) === String(value)) op.selected = true;
      sel.append(op);
    });
    return sel;
  }
  if (field.type === "broker") {
    const wrapper = h("div", { class: "control-inline" });
    const sel = h("select", { name: field.key });
    sel.append(h("option", { value: "", text: "請選擇" }));
    (field.options || []).forEach((o) => {
      sel.append(h("option", { value: o.value, text: o.label }));
    });
    const custom = h("input", { type: "text", name: `${field.key}__custom`, placeholder: "輸入券商名稱" });
    custom.style.display = "none";

    const preset = (field.options || []).some((o) => o.value === value);
    if (preset) {
      sel.value = value;
    } else if (value) {
      sel.value = "__other__";
      custom.value = value;
      custom.style.display = "";
    }
    sel.addEventListener("change", () => {
      const other = sel.value === "__other__";
      custom.style.display = other ? "" : "none";
      if (other) custom.focus();
    });

    Object.defineProperty(wrapper, "value", {
      configurable: true,
      get() {
        if (sel.value === "__other__") return custom.value.trim();
        return sel.value;
      },
    });
    wrapper.append(sel, custom);
    return wrapper;
  }
  if (field.type === "date") return datePicker(field.key, value || "");
  if (field.type === "number") return h("input", { type: "text", inputmode: "decimal", name: field.key, value: value ?? "" });
  if (field.type === "money") return h("input", { type: "text", inputmode: "decimal", name: field.key, value: value ?? "" });
  return h("input", { type: "text", name: field.key, value: value || "" });
}

export async function renderCrud(root, cfg) {
  clear(root);
  root.append(h("div", { class: "page-header" }, [h("h1", { text: cfg.title })]));

  const toolbar = h("div", { class: "toolbar" }, [
    h("button", { class: "btn btn-primary", text: "新增", onclick: () => openForm(null) }),
  ]);
  const tableWrap = h("div", { class: "card" });
  root.append(toolbar, tableWrap);

  let rows = [];
  let sortKey = cfg.sort?.key || null;
  let sortDir = cfg.sort?.direction || "asc";
  const dynamicOptions = { account: [], product: [] };

  function sortKeyOf(col) {
    return col.sortKey || col.key;
  }

  function currentSortCol() {
    return cfg.columns.find((c) => sortKeyOf(c) === sortKey) || null;
  }

  async function loadDynamicOptions() {
    if (cfg.loadAccounts) dynamicOptions.account = await cfg.loadAccounts();
    if (cfg.loadProducts) dynamicOptions.product = await cfg.loadProducts();
  }

  function toForm(record) {
    const form = {};
    for (const f of cfg.fields) {
      const rk = f.recordKey || f.key;
      if (f.type === "money") {
        const cur = record[f.currencyKey] || "HKD";
        form[f.key] = record[rk] == null ? "" : toMajor(record[rk], cur);
      } else {
        form[f.key] = record[rk] ?? "";
      }
    }
    return form;
  }

  function toRecord(values, existing) {
    const record = existing ? { ...existing } : {};
    for (const f of cfg.fields) {
      const rk = f.recordKey || f.key;
      const raw = values[f.key];
      if (f.type === "money") {
        const cur = values[f.currencyKey] || "HKD";
        record[rk] = raw === "" ? 0 : toMinor(raw, cur);
      } else if (f.type === "number") {
        record[rk] = raw === "" ? null : Number(raw);
      } else {
        record[rk] = raw;
      }
    }
    return record;
  }

  function renderTable() {
    clear(tableWrap);
    if (!rows.length) {
      tableWrap.append(h("div", { class: "empty", text: "尚無資料，點擊「新增」建立第一筆。" }));
      return;
    }
    const sortCol = currentSortCol();
    const displayRows = sortKey
      ? sortBy(rows, {
          key: sortKey,
          direction: sortDir,
          secondaryKey: cfg.secondaryKey || null,
          accessor: sortCol?.accessor || null,
        })
      : rows;
    const table = h("table", { class: "table" });
    const thead = h("thead");
    const headRow = h("tr");
    cfg.columns.forEach((c) => {
      const th = h("th");
      if (c.sortable) {
        const active = sortKeyOf(c) === sortKey;
        const arrow = active ? (sortDir === "asc" ? "↑" : "↓") : "⇅";
        th.classList.add("sortable");
        th.append(
          h("span", { class: "th-label", text: c.label }),
          h("span", { class: `sort-arrow${active ? " active" : ""}`, text: arrow })
        );
        th.addEventListener("click", () => {
          if (active) {
            sortDir = sortDir === "asc" ? "desc" : "asc";
          } else {
            sortKey = sortKeyOf(c);
            sortDir = "asc";
          }
          renderTable();
        });
      } else {
        th.textContent = c.label;
      }
      headRow.append(th);
    });
    headRow.append(h("th", { text: "操作" }));
    thead.append(headRow);
    const tbody = h("tbody");
    displayRows.forEach((row) => {
      const tr = h("tr");
      cfg.columns.forEach((c) => {
        const text = c.render ? c.render(row) : row[c.key] ?? "";
        tr.append(h("td", { text: text }));
      });
      const actions = h("td", {}, [
        h("button", { class: "btn btn-sm", text: "編輯", onclick: () => openForm(row) }),
        h("button", { class: "btn btn-sm btn-danger", text: "刪除", onclick: () => confirmDelete(row) }),
      ]);
      tr.append(actions);
      tbody.append(tr);
    });
    table.append(thead, tbody);
    tableWrap.append(table);
  }

  function openForm(record) {
    const initial = record ? toForm(record) : {};
    const formEl = h("div", { class: "form-grid" });
    const controls = {};
    const errorBox = h("div", { class: "form-errors" });

    cfg.fields.forEach((f) => {
      const control = makeControl(f, initial[f.key], dynamicOptions);
      controls[f.key] = control;
      const label = h("label", {}, [f.label, f.required ? " *" : ""]);
      const fieldClass = f.fullWidth ? "form-field form-field--full" : "form-field";
      formEl.append(h("div", { class: fieldClass }, [label, control]));
    });

    const { close } = openModal({
      title: record ? "編輯" : "新增",
      body: [formEl, errorBox],
      actions: [
        { label: "取消", onClick: (c) => c() },
        {
          label: "儲存",
          primary: true,
          onClick: async (c) => {
            const values = {};
            for (const f of cfg.fields) values[f.key] = controls[f.key].value;
            const rec = toRecord(values, record);
            try {
              await cfg.service.save(rec);
              toast("已儲存", "success");
              c();
              refresh();
            } catch (err) {
              clear(errorBox);
              const errs = err.errors || {};
              Object.values(errs).forEach((msg) => errorBox.append(h("div", { class: "error", text: msg })));
              if (!Object.keys(errs).length) errorBox.append(h("div", { class: "error", text: err.message }));
            }
          },
        },
      ],
    });
  }

  function confirmDelete(row) {
    openModal({
      title: "確認刪除",
      body: [h("p", { text: "確定要刪除這筆記錄嗎？此動作無法復原。" })],
      actions: [
        { label: "取消", onClick: (c) => c() },
        {
          label: "刪除",
          primary: true,
          onClick: async (c) => {
            await cfg.service.removeById(row.id);
            toast("已刪除", "success");
            c();
            refresh();
          },
        },
      ],
    });
  }

  async function refresh() {
    rows = await cfg.service.list();
    renderTable();
  }

  await loadDynamicOptions();
  await refresh();
}
