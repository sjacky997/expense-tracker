import * as repo from "./settings.repository.js";

const PREF_KEY = "preferences";
const DEFAULTS = { baseCurrency: "HKD", rates: {}, theme: "system" };

export async function getPreferences() {
  const all = await repo.list();
  const hit = all.find((r) => r.key === PREF_KEY);
  return hit
    ? {
        ...DEFAULTS,
        baseCurrency: hit.baseCurrency || "HKD",
        rates: hit.rates || {},
        theme: hit.theme || "system",
      }
    : { ...DEFAULTS };
}

export async function setPreferences(pref) {
  await repo.save({ key: PREF_KEY, ...pref });
}

export async function list() {
  return repo.list();
}

export async function removeById(id) {
  return repo.removeById(id);
}
