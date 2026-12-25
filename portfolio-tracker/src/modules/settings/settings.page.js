import { h, clear, toast } from "../../ui/components/dom.js";
import * as service from "./settings.service.js";
import { CURRENCIES } from "../../core/constants.js";
import { applyTheme } from "../../core/theme.js";

const THEME_OPTIONS = [
  { value: "system", label: "跟隨系統" },
  { value: "light", label: "淺色" },
  { value: "dark", label: "深色" },
];

export async function mount(root) {
  clear(root);
  const pref = await service.getPreferences();
  root.append(h("div", { class: "page-header" }, [h("h1", { text: "設定" })]));

  const card = h("div", { class: "card" });

  const themeLabel = h("label", { text: "主題" });
  const themeSel = h("select", { id: "theme" });
  THEME_OPTIONS.forEach((t) => {
    const op = h("option", { value: t.value, text: t.label });
    if (t.value === pref.theme) op.selected = true;
    themeSel.append(op);
  });

  const currencyLabel = h("label", { text: "基準幣種" });
  const sel = h("select", { id: "base-currency" });
  CURRENCIES.forEach((c) => {
    const op = h("option", { value: c, text: c });
    if (c === pref.baseCurrency) op.selected = true;
    sel.append(op);
  });

  const saveBtn = h("button", {
    class: "btn btn-primary",
    text: "儲存",
    onclick: async () => {
      await service.setPreferences({
        baseCurrency: sel.value,
        rates: pref.rates,
        theme: themeSel.value,
      });
      applyTheme(themeSel.value);
      toast("設定已儲存", "success");
    },
  });

  card.append(
    h("div", { class: "form-field" }, [themeLabel, themeSel]),
    h("div", { class: "form-field" }, [currencyLabel, sel]),
    saveBtn,
  );
  root.append(card);
}
