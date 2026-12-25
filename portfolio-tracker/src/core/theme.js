// 主題切換：淺色 / 深色 / 跟隨系統，解析後寫到 <html data-theme>。
const root = document.documentElement;
let systemListener = null;

function systemDark() {
  return Boolean(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
}

export function resolveTheme(mode) {
  if (mode === "dark") return "dark";
  if (mode === "light") return "light";
  return systemDark() ? "dark" : "light";
}

export function applyTheme(mode) {
  const resolved = resolveTheme(mode);
  root.dataset.theme = resolved;

  if (systemListener) {
    systemListener.remove();
    systemListener = null;
  }

  if (mode === "system" && window.matchMedia) {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      root.dataset.theme = systemDark() ? "dark" : "light";
    };
    mq.addEventListener("change", onChange);
    systemListener = {
      remove: () => mq.removeEventListener("change", onChange),
    };
  }

  return resolved;
}

// 目前實際套用的主題（dark / light）。
export function getAppliedTheme() {
  return root.dataset.theme || "light";
}
