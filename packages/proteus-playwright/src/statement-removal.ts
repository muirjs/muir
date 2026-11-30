import type { NodePath, types } from '@babel/core';

import {
  muirProteusPlaywrightIsCall,
  muirProteusPlaywrightIsMember,
  muirProteusPlaywrightIsNamedReceiver,
  muirProteusPlaywrightIsRequestContext,
  muirProteusPlaywrightIsTestCallee,
  muirProteusPlaywrightMemberNameOf,
  muirProteusPlaywrightRowOf,
} from './ast.ts';
import type { MuirProteusPlaywrightMutator } from './mutators.ts';
import { muirProteusPlaywrightNavigationFixtures } from './settings.ts';

export interface MuirProteusPlaywrightRemovalRow {
  readonly mutator: string;
  /**
   * Whether the method's receiver counts, or absent when any receiver does. No row takes a call on an input device or
   * a test runner global.
   */
  readonly receiver?: (path: NodePath, object: types.Node) => boolean;
  /** The positions that make no mutant: teardown, or setup hooks and `finally` blocks as well. */
  readonly skip: 'teardown' | 'setupAndTeardown';
}

export const muirProteusPlaywrightClickAction =
  'MuirProteusPlaywrightClickAction';
export const muirProteusPlaywrightInputAction =
  'MuirProteusPlaywrightInputAction';
export const muirProteusPlaywrightFocusAction =
  'MuirProteusPlaywrightFocusAction';
export const muirProteusPlaywrightNavigationAction =
  'MuirProteusPlaywrightNavigationAction';
export const muirProteusPlaywrightSleepWait = 'MuirProteusPlaywrightSleepWait';
export const muirProteusPlaywrightStateWait = 'MuirProteusPlaywrightStateWait';
export const muirProteusPlaywrightNetworkWait =
  'MuirProteusPlaywrightNetworkWait';
export const muirProteusPlaywrightClock = 'MuirProteusPlaywrightClock';

function row(mutator: string): MuirProteusPlaywrightRemovalRow {
  return { mutator, skip: 'teardown' };
}

const navigationRow = row(muirProteusPlaywrightNavigationAction);
const requestRow: MuirProteusPlaywrightRemovalRow = {
  mutator: muirProteusPlaywrightInputAction,
  receiver: muirProteusPlaywrightIsRequestContext,
  skip: 'setupAndTeardown',
};
const clockRow: MuirProteusPlaywrightRemovalRow = {
  mutator: muirProteusPlaywrightClock,
  receiver: (_path, object) =>
    muirProteusPlaywrightIsNamedReceiver(object, 'clock'),
  skip: 'teardown',
};

/** The method an awaited call statement ends in, mapped to the one mutator that removes the statement. */
export const muirProteusPlaywrightStatementRemovals: Readonly<
  Record<string, MuirProteusPlaywrightRemovalRow>
> = {
  click: row(muirProteusPlaywrightClickAction),
  dblclick: row(muirProteusPlaywrightClickAction),
  tap: row(muirProteusPlaywrightClickAction),
  dragTo: row(muirProteusPlaywrightClickAction),
  dispatchEvent: row(muirProteusPlaywrightClickAction),
  dragAndDrop: row(muirProteusPlaywrightClickAction),
  fill: row(muirProteusPlaywrightInputAction),
  clear: row(muirProteusPlaywrightInputAction),
  press: row(muirProteusPlaywrightInputAction),
  pressSequentially: row(muirProteusPlaywrightInputAction),
  type: row(muirProteusPlaywrightInputAction),
  selectOption: row(muirProteusPlaywrightInputAction),
  selectText: row(muirProteusPlaywrightInputAction),
  setInputFiles: row(muirProteusPlaywrightInputAction),
  drop: row(muirProteusPlaywrightInputAction),
  check: row(muirProteusPlaywrightInputAction),
  uncheck: row(muirProteusPlaywrightInputAction),
  setChecked: row(muirProteusPlaywrightInputAction),
  focus: row(muirProteusPlaywrightFocusAction),
  blur: row(muirProteusPlaywrightFocusAction),
  hover: row(muirProteusPlaywrightFocusAction),
  goto: navigationRow,
  reload: navigationRow,
  goBack: navigationRow,
  goForward: navigationRow,
  delete: requestRow,
  fetch: requestRow,
  get: requestRow,
  head: requestRow,
  patch: requestRow,
  post: requestRow,
  put: requestRow,
  waitForTimeout: row(muirProteusPlaywrightSleepWait),
  waitForLoadState: row(muirProteusPlaywrightStateWait),
  waitForURL: row(muirProteusPlaywrightStateWait),
  waitFor: row(muirProteusPlaywrightStateWait),
  waitForSelector: row(muirProteusPlaywrightStateWait),
  waitForFunction: row(muirProteusPlaywrightStateWait),
  waitForResponse: row(muirProteusPlaywrightNetworkWait),
  waitForRequest: row(muirProteusPlaywrightNetworkWait),
  runFor: clockRow,
  fastForward: clockRow,
};

const teardownHooks: readonly unknown[] = ['afterEach', 'afterAll'];
const setupHooks: readonly unknown[] = ['beforeEach', 'beforeAll'];

interface SkipPolicy {
  readonly hooks: readonly unknown[];
  readonly finallyBlocks: boolean;
}

const skipPolicies: Readonly<
  Record<MuirProteusPlaywrightRemovalRow['skip'], SkipPolicy>
> = {
  teardown: { hooks: teardownHooks, finallyBlocks: false },
  setupAndTeardown: {
    hooks: [...teardownHooks, ...setupHooks],
    finallyBlocks: true,
  },
};

const inputDevices: readonly unknown[] = ['keyboard', 'mouse', 'touchscreen'];
// The globals of Vitest and Jest, whose waitFor and friends share Playwright's method names.
const testRunners: readonly unknown[] = ['vi', 'jest'];

export function muirProteusPlaywrightRemovalMutator<const TName extends string>(
  name: TName,
  sample: string,
): MuirProteusPlaywrightMutator & { readonly name: TName } {
  return {
    name,
    sample,
    *mutate(path, t) {
      const removal = removalOf(path);

      if (removal?.mutator === name && !isSkipped(path, removal.skip)) {
        yield t.emptyStatement();
      }
    },
  };
}

function removalOf(
  path: NodePath,
): MuirProteusPlaywrightRemovalRow | undefined {
  const call = awaitedCall(path.node);

  if (call === undefined) {
    return undefined;
  }

  const { callee } = call;

  if (callee.type === 'Identifier') {
    return isNavigationFixture(path, callee.name) ? navigationRow : undefined;
  }

  if (!muirProteusPlaywrightIsMember(callee)) {
    return undefined;
  }

  const found = muirProteusPlaywrightRowOf(
    muirProteusPlaywrightStatementRemovals,
    awaitedMethod(callee),
  );

  return found?.receiver === undefined || found.receiver(path, callee.object)
    ? found
    : undefined;
}

/** The call of an `await <call>;` statement. */
function awaitedCall(
  node: types.Node,
): types.CallExpression | types.OptionalCallExpression | undefined {
  if (node.type !== 'ExpressionStatement') {
    return undefined;
  }

  const awaited = node.expression;

  return awaited.type === 'AwaitExpression' &&
    muirProteusPlaywrightIsCall(awaited.argument)
    ? awaited.argument
    : undefined;
}

/** The last member of the callee, when it is a member of something that is neither an input device nor a test runner. */
function awaitedMethod(
  callee: types.MemberExpression | types.OptionalMemberExpression,
): string | undefined {
  const { object } = callee;

  return !inputDevices.includes(muirProteusPlaywrightMemberNameOf(object)) &&
    !(object.type === 'Identifier' && testRunners.includes(object.name))
    ? muirProteusPlaywrightMemberNameOf(callee)
    : undefined;
}

/** `name` is in the navigation fixture list and a test, hook or fixture function around `path` destructures it. */
function isNavigationFixture(path: NodePath, name: string): boolean {
  if (!muirProteusPlaywrightNavigationFixtures().includes(name)) {
    return false;
  }

  return (
    path.findParent(
      (ancestor) =>
        ancestor.isFunction() &&
        isFixtureFunction(ancestor) &&
        destructures(ancestor.node.params, name),
    ) !== null
  );
}

/** The first of a function's `params` is an object pattern that binds `name`. */
function destructures(params: types.Function['params'], name: string): boolean {
  const [pattern] = params;

  return (
    pattern?.type === 'ObjectPattern' &&
    pattern.properties.some(
      (property) =>
        property.type === 'ObjectProperty' &&
        property.value.type === 'Identifier' &&
        property.value.name === name,
    )
  );
}

/** A function that Playwright calls with fixtures: an argument of `test(...)` or `test.<x>(...)`, or a `test.extend` fixture. */
function isFixtureFunction(path: NodePath): boolean {
  const { parent: owner, parentPath: ownerPath } = path;

  if (muirProteusPlaywrightIsCall(owner)) {
    return muirProteusPlaywrightIsTestCallee(owner.callee);
  }

  const objectPath =
    owner.type === 'ObjectProperty' ? ownerPath.parentPath : ownerPath;

  return (
    objectPath.node.type === 'ObjectExpression' &&
    isExtendCall(objectPath.parent)
  );
}

function isExtendCall(node: types.Node): boolean {
  return (
    muirProteusPlaywrightIsCall(node) &&
    muirProteusPlaywrightMemberNameOf(node.callee) === 'extend'
  );
}

function isSkipped(
  path: NodePath,
  skip: MuirProteusPlaywrightRemovalRow['skip'],
): boolean {
  const { hooks, finallyBlocks } = skipPolicies[skip];

  return path.getAncestry().some((child) => {
    // Babel types parentPath as set, but the Program path has none.
    if (child.isProgram()) {
      return false;
    }

    const current = child.parentPath;

    return (
      isHookCall(current.node, hooks) ||
      followsUse(current, child.node) ||
      (finallyBlocks && isFinalizer(current.node, child.node))
    );
  });
}

function isHookCall(node: types.Node, hooks: readonly unknown[]): boolean {
  return (
    muirProteusPlaywrightIsCall(node) &&
    hooks.includes(muirProteusPlaywrightMemberNameOf(node.callee))
  );
}

/** `child` is the `finally` block of the try statement `node`. */
function isFinalizer(node: types.Node, child: types.Node): boolean {
  return node.type === 'TryStatement' && node.finalizer === child;
}

/** `child` sits in a function body, after a statement of that body that is `await use(...)`. */
function followsUse(blockPath: NodePath, child: types.Node): boolean {
  const { node: block } = blockPath;

  if (block.type !== 'BlockStatement' || !blockPath.parentPath.isFunction()) {
    return false;
  }

  const { body } = block;

  return body
    .slice(
      0,
      body.findIndex((statement) => statement === child),
    )
    .some(isAwaitedUse);
}

function isAwaitedUse(statement: types.Statement): boolean {
  if (
    statement.type !== 'ExpressionStatement' ||
    statement.expression.type !== 'AwaitExpression'
  ) {
    return false;
  }

  const call = statement.expression.argument;

  return (
    muirProteusPlaywrightIsCall(call) &&
    call.callee.type === 'Identifier' &&
    call.callee.name === 'use'
  );
}
