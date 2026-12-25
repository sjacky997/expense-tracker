import * as repo from "./products.repository.js";
import { genId } from "../../core/id.js";
import { validate } from "../../core/validation.js";
import { CURRENCIES } from "../../core/constants.js";

const PRODUCT_TYPE = ['stock', 'etf', 'bond', 'fixed_deposit'];

const RULES = {
    product_type: { required: true, enum: PRODUCT_TYPE },
    code: { required: true, type: "string" },
    name: { required: true, type: "string" },
    currency: { required: true, enum: CURRENCIES },
  };

export async function list() {
  return repo.list();
}

export async function save(record) {
  const { valid, errors } = validate(record, RULES);
  if (!valid) throw Object.assign(new Error("驗證失敗"), { errors });
  const toSave = record.id ? record : { ...record, id: genId("prd") };
  await repo.save(toSave);
  return toSave;
}

export async function removeById(id) {
  return repo.removeById(id);
}
