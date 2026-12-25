import * as repo from "./transactions.repository.js";
import { genId } from "../../core/id.js";
import { validate } from "../../core/validation.js";

const TXN_TYPE = ['buy', 'sell', 'fee', 'tax', 'deposit', 'maturity', 'coupon', 'interest'];

const RULES = {
    account_id: { required: true, type: "string" },
    product_id: { required: true, type: "string" },
    type: { required: true, enum: TXN_TYPE },
    trade_date: { required: true, type: "date" },
  };

export async function list() {
  return repo.list();
}

export async function save(record) {
  const { valid, errors } = validate(record, RULES);
  if (!valid) throw Object.assign(new Error("驗證失敗"), { errors });
  const toSave = record.id ? record : { ...record, id: genId("txn") };
  await repo.save(toSave);
  return toSave;
}

export async function removeById(id) {
  return repo.removeById(id);
}
