export function exported(namespace: unknown, name: string): unknown {
  if (typeof namespace !== 'object' || namespace === null) {
    throw new TypeError(
      `Expected a module namespace, got ${String(namespace)}`,
    );
  }

  return Reflect.get(namespace, name);
}

export function exportedFunction(namespace: unknown, name: string) {
  const value = exported(namespace, name);

  if (typeof value !== 'function') {
    throw new TypeError(`Expected ${name} to be a function`);
  }

  return value;
}
