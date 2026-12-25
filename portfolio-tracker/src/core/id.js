// 產生唯一識別碼。
let counter = 0;

export function genId(prefix = "id") {
  counter += 1;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${counter}${rand}`;
}
