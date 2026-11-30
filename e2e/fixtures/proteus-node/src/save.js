export async function save(store, record) {
  store.pending.push(record);
  await store.flush();
}
