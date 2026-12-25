import { renderCrud } from "../../ui/crud.js";
import * as service from "./accounts.service.js";
import { BROKERS, ACCOUNT_TYPES } from "../../core/constants.js";

export function mount(root) {
  renderCrud(root, {
    title: "帳戶",
    service,
    fields: [
      { key: "broker_name", label: "券商／帳戶名稱", type: "broker", required: true, options: BROKERS },
      { key: "account_type", label: "帳戶類型", type: "select", options: ACCOUNT_TYPES },
      { key: "currency", label: "預設幣種", type: "currency" },
      { key: "note", label: "備註", type: "text", fullWidth: true },
    ],
    columns: [
      { key: "broker_name", label: "名稱" },
      { key: "account_type", label: "類型" },
      { key: "currency", label: "預設幣種" },
      { key: "note", label: "備註" },
    ],
  });
}
