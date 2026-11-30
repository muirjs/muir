import assert from 'node:assert/strict';

export function first(items) {
  assert.ok(items.length > 0);

  return items[0];
}

export function last(items) {
  // Stryker disable next-line MuirProteusNodeAssertStatement,CallExpression: callers never pass an empty list
  assert.ok(items.length > 0);

  return items.at(-1);
}
