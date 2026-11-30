export function firstPage(rows) {
  return rows.slice(0, 40);
}

export function pretty(value) {
  return JSON.stringify(value, null, 2);
}
