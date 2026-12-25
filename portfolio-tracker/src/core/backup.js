// JSON 備份匯出／匯入與 schemaVersion 檢查。
export const SCHEMA_VERSION = 1;

export function buildBackup(recordsByStore) {
  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    ...recordsByStore,
  };
}

export function parseBackup(text) {
  const data = JSON.parse(text);
  if (!data || typeof data.schemaVersion !== "number") {
    throw new Error("備份格式無效：缺少 schemaVersion");
  }
  if (data.schemaVersion > SCHEMA_VERSION) {
    throw new Error(`備份版本 ${data.schemaVersion} 高於目前支援版本 ${SCHEMA_VERSION}`);
  }
  return {
    schemaVersion: data.schemaVersion,
    exportedAt: data.exportedAt || null,
    data: data,
  };
}

export function backupFileName() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
  return `portfolio-backup-${stamp}.json`;
}
