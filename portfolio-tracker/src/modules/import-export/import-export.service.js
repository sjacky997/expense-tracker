import * as repo from "./import-export.repository.js";
import { genId } from "../../core/id.js";
import { validate } from "../../core/validation.js";
import { clearStore } from "../../core/db.js";
import { RECORD_STORES } from "../../core/schema.js";


const RULES = {};

export async function list() {
  return repo.list();
}

export async function save(record) {
  const { valid, errors } = validate(record, RULES);
  if (!valid) throw Object.assign(new Error("驗證失敗"), { errors });
  const toSave = record.id ? record : { ...record, id: genId("batch") };
  await repo.save(toSave);
  return toSave;
}

export async function removeById(id) {
  return repo.removeById(id);
}

// 清除所有業務紀錄（保留 settings 偏好設定）。
export async function clearAllRecords() {
  for (const name of RECORD_STORES) {
    await clearStore(name);
  }
}
