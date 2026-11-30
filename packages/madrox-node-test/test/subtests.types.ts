// Checked by `npx nx run @muirjs/madrox-node-test:typecheck` and never run, as no test file imports it: a subtest
// table keeps the callbacks' types and returns the promise its parent awaits; a table of top-level tests returns nothing.
import type { TestContext } from 'node:test';

import type { MuirTestSubtestOptions } from '../src/register.ts';
import { muirTestEach } from '../src/test-each.ts';
import { muirTestFor } from '../src/test-for.ts';

type Equal<TActual, TExpected> = 0 extends 1 & TActual
  ? false
  : [TActual, TExpected] extends [TExpected, TActual]
    ? true
    : false;

declare const t: TestContext;

export const each = muirTestEach([[1, 'a']])('each', { parent: t }, (n, s) => {
  n satisfies number;
  s satisfies string;
});
true satisfies Equal<typeof each, Promise<void>>;

export const forTable = muirTestFor.skip.fails([1])(
  'for',
  { parent: t, timeout: 10 },
  (n, sub) => {
    n satisfies number;
    sub satisfies TestContext;
  },
);
true satisfies Equal<typeof forTable, Promise<void>>;

// Top-level tables return nothing: the lint target's no-floating-promises rule would report these statements otherwise.
muirTestEach([1])('top level', { timeout: 10 }, () => {});
muirTestFor([1])('top level with a timeout', () => {}, 10);

declare const options: MuirTestSubtestOptions;
export const fromVariable = muirTestEach([1])('variable', options, () => {});
true satisfies Equal<typeof fromVariable, Promise<void>>;
