import { h, clear, toast, openModal } from "../../ui/components/dom.js";
import { getAll, clearStore, bulkPut, put } from "../../core/db.js";
import { STORES } from "../../core/schema.js";
import { buildBackup, parseBackup, backupFileName } from "../../core/backup.js";
import { genId } from "../../core/id.js";
import { clearAllRecords } from "./import-export.service.js";
import { buildCSV, csvFileName, CSV_SPECS } from "./csv-export.js";

const EXPORT_STORES = STORES.map((s) => s.name).filter((n) => n !== "importBatches");

const CSV_EXPORTS = [
  { store: "accounts", label: "帳戶 CSV" },
  { store: "products", label: "產品 CSV" },
  { store: "transactions", label: "交易 CSV" },
  { store: "dividends", label: "股息 CSV" },
  { store: "cashflows", label: "現金流 CSV" },
];

async function exportBackup() {
  const data = {};
  for (const name of EXPORT_STORES) data[name] = await getAll(name);
  const backup = buildBackup(data);
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = h("a", { href: url, download: backupFileName() });
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  toast("備份已匯出", "success");
}

async function exportCSV(store) {
  const records = await getAll(store);
  const csv = buildCSV(store, records);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = h("a", { href: url, download: csvFileName(store) });
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  toast(`已匯出 ${records.length} 筆 ${CSV_SPECS[store].file} CSV`, "success");
}

async function restoreBackup(file) {
  const text = await file.text();
  let parsed;
  try {
    parsed = parseBackup(text);
  } catch (e) {
    toast(e.message, "danger");
    return;
  }
  openModal({
    title: "還原備份",
    body: [h("p", { text: "還原會覆蓋目前所有明細資料，確定繼續？" })],
    actions: [
      { label: "取消", onClick: (c) => c() },
      {
        label: "還原",
        primary: true,
        onClick: async (c) => {
          for (const name of EXPORT_STORES) {
            await clearStore(name);
            const rows = parsed.data[name] || [];
            if (rows.length) await bulkPut(name, rows);
          }
          await put("importBatches", {
            id: genId("batch"),
            imported_at: new Date().toISOString(),
            source: file.name,
            count: (parsed.data.transactions || []).length,
            type: "restore",
          });
          c();
          toast("還原完成", "success");
        },
      },
    ],
  });
}

function confirmClear() {
  openModal({
    title: "清除所有紀錄",
    body: [
      h("p", { text: "此動作會刪除所有帳戶、產品、交易、股息、現金流、價格、快照與匯入記錄，且無法復原。" }),
      h("p", { text: "將保留主題與基準幣種等設定。建議先匯出 JSON 備份，稍後可再還原，還原時會覆蓋目前資料、不會重複累加。" }),
    ],
    actions: [
      { label: "取消", onClick: (c) => c() },
      {
        label: "清除紀錄",
        danger: true,
        onClick: async (c) => {
          await clearAllRecords();
          c();
          toast("已清除所有紀錄", "success");
          setTimeout(() => window.location.reload(), 400);
        },
      },
    ],
  });
}

export function mount(root) {
  clear(root);
  root.append(h("div", { class: "page-header" }, [h("h1", { text: "匯入匯出" })]));

  const card = h("div", { class: "card" });
  const exportBtn = h("button", { class: "btn btn-primary", text: "匯出 JSON 備份", onclick: exportBackup });

  const fileInput = h("input", { type: "file", accept: "application/json", style: "display:none" });
  const restoreBtn = h("button", {
    class: "btn",
    text: "從 JSON 備份還原",
    onclick: () => fileInput.click(),
  });
  const clearBtn = h("button", { class: "btn btn-danger", text: "清除紀錄", onclick: confirmClear });
  fileInput.addEventListener("change", () => {
    if (fileInput.files[0]) restoreBackup(fileInput.files[0]);
    fileInput.value = "";
  });

  card.append(exportBtn, restoreBtn, clearBtn, fileInput);
  root.append(card);

  const csvCard = h("div", { class: "card" }, [
    h("p", { class: "card-title", text: "匯出 CSV（試算表用，金額已換算主單位）" }),
  ]);
  for (const item of CSV_EXPORTS) {
    csvCard.append(h("button", {
      class: "btn",
      text: item.label,
      onclick: () => exportCSV(item.store),
    }));
  }
  root.append(csvCard);
}
