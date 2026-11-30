export function contentLength(body) {
  return Buffer.byteLength(body);
}

export function parseJson(text, callback) {
  let value;

  try {
    value = JSON.parse(text);
  } catch (err) {
    callback(err);

    return;
  }

  callback(null, value);
}
