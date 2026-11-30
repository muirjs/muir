export async function load(read) {
  try {
    return await read();
  } catch {
    return 'fallback';
  }
}
