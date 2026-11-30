import type { NodePath, types } from '@babel/core';

type TypeWrapper =
  | types.TSSatisfiesExpression
  | types.TSNonNullExpression
  | types.TSTypeAssertion;

/** `<x> satisfies <T>`, `<x>!` or `<T><x>`; Stryker's instrumenter visits nothing inside `as`, but it visits inside these. */
function isTypeWrapper(node: types.Node): node is TypeWrapper {
  return (
    node.type === 'TSSatisfiesExpression' ||
    node.type === 'TSNonNullExpression' ||
    node.type === 'TSTypeAssertion'
  );
}

/** The expression inside any type wrapper around `node`. */
export function muirProteusPlaywrightUnwrapped(node: types.Node): types.Node {
  return isTypeWrapper(node)
    ? muirProteusPlaywrightUnwrapped(node.expression)
    : node;
}

/** The path of the outermost type wrapper around `path`, or `path` itself. */
export function muirProteusPlaywrightOutermost(path: NodePath): NodePath {
  return isTypeWrapper(path.parent)
    ? muirProteusPlaywrightOutermost(path.parentPath)
    : path;
}

/** `<x>(...)` or `<x>?.(...)`. */
export function muirProteusPlaywrightIsCall(
  node: types.Node | null | undefined,
): node is types.CallExpression | types.OptionalCallExpression {
  return (
    node?.type === 'CallExpression' || node?.type === 'OptionalCallExpression'
  );
}

/** `<x>.<y>`, `<x>[<y>]`, or either through `?.`. */
export function muirProteusPlaywrightIsMember(
  node: types.Node,
): node is types.MemberExpression | types.OptionalMemberExpression {
  return (
    node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression'
  );
}

/** The property name of `<x>.<name>` or `<x>?.<name>`. */
export function muirProteusPlaywrightMemberNameOf(
  node: types.Node,
): string | undefined {
  return muirProteusPlaywrightIsMember(node) &&
    !node.computed &&
    node.property.type === 'Identifier'
    ? node.property.name
    : undefined;
}

/** The row of `table` under `key`, or undefined when `key` is undefined or no own key of it. */
export function muirProteusPlaywrightRowOf<T>(
  table: Readonly<Record<string, T>>,
  key: string | undefined,
): T | undefined {
  return key !== undefined && Object.hasOwn(table, key)
    ? table[key]
    : undefined;
}

/** The key of a non-computed property: the name of an identifier key, or the value of a string key. */
export function muirProteusPlaywrightPropertyKey(
  property: types.Node,
): string | undefined {
  if (
    (property.type !== 'ObjectProperty' && property.type !== 'ObjectMethod') ||
    property.computed
  ) {
    return undefined;
  }

  const { key } = property;

  if (key.type === 'Identifier') {
    return key.name;
  }

  return key.type === 'StringLiteral' ? key.value : undefined;
}

/** An object literal with a property whose key, by `propertyKey`, is `key`. */
export function muirProteusPlaywrightHasProperty(
  object: types.Node,
  key: string,
): boolean {
  return (
    object.type === 'ObjectExpression' &&
    object.properties.some(
      (property) => muirProteusPlaywrightPropertyKey(property) === key,
    )
  );
}

/** `<name>`, `<x>.<name>` or `<x>?.<name>`. */
export function muirProteusPlaywrightIsNamedReceiver(
  node: types.Node,
  name: string,
): boolean {
  return (
    (node.type === 'Identifier' && node.name === name) ||
    muirProteusPlaywrightMemberNameOf(node) === name
  );
}

/**
 * An APIRequestContext, which sends requests: `<x>.request`, `<x>?.request`, or a bare `request` that a parameter
 * binds, as a fixture or as the argument of a function the test calls.
 */
export function muirProteusPlaywrightIsRequestContext(
  path: NodePath,
  node: types.Node,
): boolean {
  return (
    muirProteusPlaywrightMemberNameOf(node) === 'request' ||
    (node.type === 'Identifier' &&
      node.name === 'request' &&
      path.scope.getBinding('request')?.kind === 'param')
  );
}

/**
 * An APIRequest, which `newContext` is called on: `request`, `<x>.request` or `<x>?.request`. A bare `request` counts
 * however it is bound, as `import { request } from '@playwright/test'` gives one.
 */
export function muirProteusPlaywrightIsRequestFactory(
  node: types.Node,
): boolean {
  return muirProteusPlaywrightIsNamedReceiver(node, 'request');
}

/** `test`, or a member chain on it such as `test.describe.serial`. */
export function muirProteusPlaywrightIsTestCallee(callee: types.Node): boolean {
  if (muirProteusPlaywrightIsMember(callee)) {
    return muirProteusPlaywrightIsTestCallee(callee.object);
  }

  return callee.type === 'Identifier' && callee.name === 'test';
}
