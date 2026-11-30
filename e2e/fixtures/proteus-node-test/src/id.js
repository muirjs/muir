export function parseId(text) {
  if (text === '') {
    throw new Error('empty id');
  }

  return Number(text);
}

export async function loadId(text) {
  return parseId(text);
}
