import assert from 'node:assert/strict';

import { muirMoiraMutatorsIsRecord } from '../../src/is-record.ts';

export function exported(namespace: unknown, name: string): unknown {
  assert.ok(muirMoiraMutatorsIsRecord(namespace));

  return Reflect.get(namespace, name);
}

export function exportedFunction(namespace: unknown, name: string) {
  const value = exported(namespace, name);
  assert.ok(value instanceof Function);

  return value;
}
