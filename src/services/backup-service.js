/* =========================================================
 * src/services/backup-service.js — 備份提醒
 * ---------------------------------------------------------
 * 只負責「什麼時候該提醒使用者備份」與「備份檔叫什麼名字」，
 * 實際的匯出動作委派 import-export-service。
 * ========================================================= */

import { getLastBackupAt, setLastBackupAt } from '../config/app-config.js';
import { buildBackupFilename } from '../utils/json.js';
import { exportJson, buildEnvelope } from './import-export-service.js';
import { daysSince, nowISO } from '../domain/dates.js';
import { DEFAULT_BACKUP_REMIND_DAYS } from './backup-constants.js';

/**
 * 是否需要提醒備份
 * @param {Object} [options]
 * @param {number} [options.days] 幾天沒備份就提醒，預設 7
 * @param {boolean} [options.force] 忽略上次備份時間
 */
export function shouldRemind(options = {}) {
  const { days = DEFAULT_BACKUP_REMIND_DAYS, force = false } = options;
  if (force) return true;

  const last = getLastBackupAt();
  if (!last) return true;

  const elapsed = daysSince(String(last).slice(0, 10));
  if (elapsed === null) return true;
  return elapsed >= days;
}

export function getBackupStatus(options = {}) {
  const { days = DEFAULT_BACKUP_REMIND_DAYS } = options;
  const last = getLastBackupAt();
  const elapsed = last ? daysSince(String(last).slice(0, 10)) : null;
  return {
    lastBackupAt: last || null,
    elapsedDays: elapsed,
    remindDays: days,
    shouldRemind: shouldRemind({ days }),
    message: !last
      ? '尚未備份過，建議先匯出一份 JSON。'
      : `距離上次備份 ${elapsed} 天${elapsed >= days ? '，建議再匯出一份。' : '。'}`,
  };
}

export function suggestFilename(date = new Date()) {
  return buildBackupFilename('expense-tracker', date, 'backup');
}

/** 執行備份：匯出 JSON 並記錄時間 */
export async function backupNow(filename) {
  const result = await exportJson(filename || suggestFilename());
  const at = nowISO();
  setLastBackupAt(at);
  return { ...result, backedUpAt: at };
}

/** 只取資料不觸發下載（給「預覽備份內容」或雲端備份用） */
export async function backupSnapshot() {
  const envelope = await buildEnvelope();
  return {
    envelope,
    filename: suggestFilename(),
    size: JSON.stringify(envelope).length,
  };
}

export function markBackedUp(at = nowISO()) {
  setLastBackupAt(at);
  return at;
}

export default {
  shouldRemind,
  getBackupStatus,
  suggestFilename,
  backupNow,
  backupSnapshot,
  markBackedUp,
};
