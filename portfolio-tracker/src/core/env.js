// 判斷是否為本機開發環境。
// 開機環境不註冊 Service Worker，避免覆蓋檔案後仍讀到 SW 離線快取。

export function isDevHost(location) {
  const host = location?.hostname || "";
  const proto = location?.protocol || "";
  return (
    proto === "file:" ||
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "[::1]" ||
    host.endsWith(".localhost")
  );
}
