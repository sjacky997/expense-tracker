/* =========================================================
 * src/services/backup-constants.js — 備份相關常數
 * ---------------------------------------------------------
 * 獨立成小檔案，避免 backup-service 與 app-config 互相 import 造成循環。
 * ========================================================= */

/** 幾天沒備份就提醒 */
export const DEFAULT_BACKUP_REMIND_DAYS = 7;

/** 備份檔名前綴 */
export const BACKUP_PREFIX = 'expense-tracker';

/** 備份檔後綴 */
export const BACKUP_SUFFIX = 'backup';

export default {
  DEFAULT_BACKUP_REMIND_DAYS,
  BACKUP_PREFIX,
  BACKUP_SUFFIX,
};
