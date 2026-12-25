import * as repo from "./cashflows.repository.js";
import { genId } from "../../core/id.js";
import { validate } from "../../core/validation.js";

const FLOW_TYPE = ['interest', 'coupon', 'maturity'];

const RULES = {
    account_id: { required: true, type: "string" },
    product_id: { required: true, type: "string" },
    flow_type: { required: true, enum: FLOW_TYPE },
  };

export async function list() {
  return repo.list();
}

export async function save(record) {
  const { valid, errors } = validate(record, RULES);
  if (!valid) throw Object.assign(new Error("驗證失敗"), { errors });
  const toSave = record.id ? record : { ...record, id: genId("cf") };
  await repo.save(toSave);
  return toSave;
}

export async function removeById(id) {
  return repo.removeById(id);
}
