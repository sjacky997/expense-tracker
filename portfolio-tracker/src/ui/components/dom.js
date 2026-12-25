// 通用 DOM 輔助函式。

export function h(tag, attrs = {}, children = []) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined) el.setAttribute(k, v);
  }
  for (const child of [].concat(children)) {
    if (child === null || child === undefined) continue;
    el.append(child.nodeType ? child : document.createTextNode(child));
  }
  return el;
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

let toastBox = null;

export function toast(message, type = "info") {
  if (!toastBox) {
    toastBox = h("div", { class: "toast-box" });
    document.body.append(toastBox);
  }
  const note = h("div", { class: `toast toast-${type}`, text: message });
  toastBox.append(note);
  setTimeout(() => note.remove(), 2600);
}

// 彈窗：回傳 { close }。actions 為 [{ label, primary, onClick(close) }]。
export function openModal({ title, body, actions = [] }) {
  const overlay = h("div", { class: "modal-overlay" });
  const dialog = h("div", { class: "modal" });
  const head = h("div", { class: "modal-head" }, [h("h3", { text: title })]);
  const bodyEl = h("div", { class: "modal-body" }, body);
  const foot = h("div", { class: "modal-foot" });

  const close = () => overlay.remove();
  actions.forEach((a) => {
    const btnClass = a.primary ? "btn btn-primary" : a.danger ? "btn btn-danger" : "btn";
    const btn = h("button", {
      class: btnClass,
      text: a.label,
      onclick: () => a.onClick(close),
    });
    foot.append(btn);
  });
  dialog.append(head, bodyEl, foot);
  overlay.append(dialog);
  overlay.addEventListener("mousedown", (e) => {
    if (e.target === overlay) close();
  });
  document.body.append(overlay);
  return { close, body: bodyEl };
}
