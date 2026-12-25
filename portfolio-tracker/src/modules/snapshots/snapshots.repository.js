import { getAll, get, put, remove } from "../../core/db.js";

const STORE = "monthlySnapshots";

export const list = () => getAll(STORE);
export const getById = (id) => get(STORE, id);
export const save = (record) => put(STORE, record);
export const removeById = (id) => remove(STORE, id);
