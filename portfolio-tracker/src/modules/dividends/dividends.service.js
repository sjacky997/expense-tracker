import * as repo from "./dividends.repository.js";
import { genId } from "../../core/id.js";
import { validate } from "../../core/validation.js";
import { nextPayDate } from "../../core/dates.js";

const FREQUENCY = ['monthly', 'quarterly', 'semi_annual', 'annual', 'irregular'];

const RULES = {
    account_id: { required: true, type: "string" },
    product_id: { required: true, type: "string" },
    pay_date: { required: true, type: "date" },
    frequency: { enum: FREQUENCY },
  };

export async function list() {
  return repo.list();
}

export async function save(record) {
  const { valid, errors } = validate(record, RULES);
  if (!valid) throw Object.assign(new Error("驗證失敗"), { errors });
  const toSave = record.id ? { ...record } : { ...record, id: genId("div") };
  if (!toSave.next_pay_date && toSave.pay_date && toSave.frequency) {
    toSave.next_pay_date = nextPayDate(toSave.pay_date, toSave.frequency);
  }
  await repo.save(toSave);
  return toSave;
}

export async function removeById(id) {
  return repo.removeById(id);
}
