// 輕量自訂日曆選擇器：唯讀文字框 + 彈出月曆面板，避免手動輸入日期。
import { h, clear } from "./dom.js";

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

function toIso(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function datePicker(name, value) {
  const wrap = h("div", { class: "date-picker" });
  const input = h("input", {
    type: "text",
    name,
    placeholder: "年 / 月 / 日",
    readonly: "true",
    value: value || "",
  });
  const panel = h("div", { class: "date-picker-panel", hidden: "true" });

  let selected = value || "";
  let view = value ? new Date(`${value}T00:00:00`) : new Date();

  function shiftMonth(dir) {
    view = new Date(view.getFullYear(), view.getMonth() + dir, 1);
    render();
  }

  function render() {
    clear(panel);

    const head = h("div", { class: "dp-head" }, [
      h("button", { type: "button", class: "dp-nav", text: "‹", onclick: () => shiftMonth(-1) }),
      h("span", { class: "dp-title", text: `${view.getFullYear()} 年 ${view.getMonth() + 1} 月` }),
      h("button", { type: "button", class: "dp-nav", text: "›", onclick: () => shiftMonth(1) }),
    ]);

    const weekRow = h("div", { class: "dp-weekdays" });
    WEEKDAYS.forEach((w) => weekRow.append(h("span", { text: w })));

    const grid = h("div", { class: "dp-grid" });
    const firstOffset = new Date(view.getFullYear(), view.getMonth(), 1).getDay();
    const daysInMonth = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    const prevDays = new Date(view.getFullYear(), view.getMonth(), 0).getDate();
    const today = toIso(new Date());

    for (let i = 0; i < 42; i++) {
      const dayNum = i - firstOffset + 1;
      let dateObj;
      let outside = false;
      if (dayNum < 1) {
        dateObj = new Date(view.getFullYear(), view.getMonth() - 1, prevDays + dayNum);
        outside = true;
      } else if (dayNum > daysInMonth) {
        dateObj = new Date(view.getFullYear(), view.getMonth() + 1, dayNum - daysInMonth);
        outside = true;
      } else {
        dateObj = new Date(view.getFullYear(), view.getMonth(), dayNum);
      }
      const iso = toIso(dateObj);
      const cls = [
        "dp-day",
        outside ? "outside" : "",
        iso === selected ? "selected" : "",
        iso === today ? "today" : "",
      ].filter(Boolean).join(" ");
      const btn = h("button", { type: "button", class: cls, text: String(dateObj.getDate()) });
      btn.addEventListener("click", () => {
        selected = iso;
        input.value = iso;
        close();
        input.dispatchEvent(new Event("change", { bubbles: true }));
      });
      grid.append(btn);
    }

    panel.append(head, weekRow, grid);
  }

  function open() { render(); panel.hidden = false; }
  function close() { panel.hidden = true; }

  input.addEventListener("click", () => {
    if (panel.hidden) open(); else close();
  });
  document.addEventListener("click", (e) => {
    if (!wrap.contains(e.target)) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });

  wrap.append(input, panel);

  Object.defineProperty(wrap, "value", {
    configurable: true,
    get() { return input.value; },
    set(v) { input.value = v || ""; selected = v || ""; },
  });

  return wrap;
}
