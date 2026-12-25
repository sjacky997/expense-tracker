import { h, clear } from "../../ui/components/dom.js";
import * as accounts from "../accounts/accounts.service.js";
import * as products from "../products/products.service.js";
import * as transactions from "../transactions/transactions.service.js";
import * as dividends from "../dividends/dividends.service.js";
import * as cashflows from "../cashflows/cashflows.service.js";
import { holdingsFromTransactions, dividendsByCurrency, count } from "./dashboard.aggregation.js";
import { formatMinor } from "../../core/money.js";

export async function mount(root) {
  clear(root);
  const [accList, prdList, txns, divs, flows] = await Promise.all([
    accounts.list(), products.list(), transactions.list(), dividends.list(), cashflows.list(),
  ]);

  const prd = Object.fromEntries(prdList.map((p) => [p.id, p]));
  const holdings = holdingsFromTransactions(txns);
  const divByCur = dividendsByCurrency(divs);

  root.append(h("div", { class: "page-header" }, [h("h1", { text: "Dashboard" })]));

  const kpis = [
    { label: "帳戶", value: count(accList) },
    { label: "產品", value: count(prdList) },
    { label: "交易筆數", value: count(txns) },
    { label: "股息筆數", value: count(divs) },
    { label: "現金流筆數", value: count(flows) },
  ];
  const kpiGrid = h("div", { class: "kpi-grid" });
  kpis.forEach((k) => {
    kpiGrid.append(h("div", { class: "card kpi" }, [
      h("div", { class: "kpi-label", text: k.label }),
      h("div", { class: "kpi-value", text: String(k.value) }),
    ]));
  });
  root.append(kpiGrid);

  // 持倉表
  const holdCard = h("div", { class: "card" }, [h("h2", { text: "目前持倉" })]);
  if (!holdings.length) {
    holdCard.append(h("div", { class: "empty", text: "尚無買入交易。" }));
  } else {
    const table = h("table", { class: "table" });
    table.append(h("thead").append(h("tr", {}, [
      h("th", { text: "產品" }), h("th", { text: "淨持倉" }), h("th", { text: "買入成本" }),
    ])));
    const tbody = h("tbody");
    holdings.forEach((hold) => {
      const p = prd[hold.product_id] || {};
      const cur = p.currency || "HKD";
      tbody.append(h("tr", {}, [
        h("td", { text: `${p.code || ""} ${p.name || hold.product_id}`.trim() }),
        h("td", { text: String(hold.quantity) }),
        h("td", { text: hold.cost_minor ? formatMinor(hold.cost_minor, cur) : "—" }),
      ]));
    });
    table.append(tbody);
    holdCard.append(table);
  }
  root.append(holdCard);

  // 股息分幣種
  const divCard = h("div", { class: "card" }, [h("h2", { text: "股息收入（依幣種）" })]);
  const curKeys = Object.keys(divByCur);
  if (!curKeys.length) {
    divCard.append(h("div", { class: "empty", text: "尚無股息記錄。" }));
  } else {
    const table = h("table", { class: "table" });
    table.append(h("thead").append(h("tr", {}, [
      h("th", { text: "幣種" }), h("th", { text: "筆數" }), h("th", { text: "股息總額" }), h("th", { text: "稅費／費用" }),
    ])));
    const tbody = h("tbody");
    curKeys.forEach((c) => {
      const d = divByCur[c];
      tbody.append(h("tr", {}, [
        h("td", { text: c }),
        h("td", { text: String(d.count) }),
        h("td", { text: formatMinor(d.total_minor, c) }),
        h("td", { text: formatMinor(d.tax_minor, c) }),
      ]));
    });
    table.append(tbody);
    divCard.append(table);
  }
  root.append(divCard);
}
