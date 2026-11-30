// Registers the tests of Vitest's test.each and test.for tables on node:test. node:test underneath makes two outcomes
// differ from Vitest's: a todo test that has a body runs it, as node:test runs todo tests and ignores their outcome,
// and a `fails` test that times out does not pass, as node:test's timeout applies outside the body that `fails`
// inverts. title.ts names the tests.
import { it, type TestContext, type TestOptions } from 'node:test';

import { muirFormatName, muirFormatTitle } from './title.ts';

/** A test's name: a string, or a function or class, which names it by its own name and is never called. */
export type MuirTestName =
  | string
  | ((...args: never) => unknown)
  | (abstract new (...args: never) => unknown);

/** node:test's options for each test of the table, and `fails`, which makes a test pass only when its body fails. */
export interface MuirTestTableOptions extends TestOptions {
  readonly fails?: boolean;
}

export type MuirFlags = Pick<
  MuirTestTableOptions,
  'skip' | 'only' | 'todo' | 'fails'
>;
export type MuirEachCallback = (...args: never) => void | Promise<void>;
type Body = (t: TestContext) => void | Promise<void>;

/** A subtest table's options: the table's options and `parent`, the running test whose subtests the cases become. */
export interface MuirTestSubtestOptions extends MuirTestTableOptions {
  readonly parent: TestContext;
}

/**
 * The typed function a table returns, with the callback type its table function gives `fn`. With `parent`, it returns
 * the promise of the cases, which settles once they have run, for the parent to await.
 */
export interface MuirTestTableReturn<TCallback> {
  (name: MuirTestName, fn?: TCallback, timeout?: number): void;
  (
    name: MuirTestName,
    options: MuirTestTableOptions & { readonly parent?: undefined },
    fn?: TCallback,
  ): void;
  (
    name: MuirTestName,
    options: MuirTestSubtestOptions,
    fn?: TCallback,
  ): Promise<void>;
}

/** The options a table's returned function reads: a table's, with `parent` for a subtest table. */
type Options = MuirTestTableOptions & {
  readonly parent?: MuirTestSubtestOptions['parent'] | undefined;
};

/** What the table's returned function takes, in any of Vitest's call shapes. */
export type MuirRegister<TCallback> = (
  name: MuirTestName,
  optionsOrFn?: TCallback | Options,
  fnOrTimeout?: TCallback | number,
) => Promise<void>;

/** One test of the table: the values its name formats, and how it calls the table's function. */
interface Case<TCallback> {
  readonly items: readonly unknown[];
  readonly run: (fn: TCallback, t: TestContext) => void | Promise<void>;
}

const signatures =
  'muirTestEach and muirTestFor tables take (name, fn), (name, fn, timeout) or (name, options, fn); ' +
  'pass options as the second argument and a single function.';

/**
 * Reads Vitest's call shapes: `(name, fn)`, `(name, fn, timeout)` and `(name, options, fn)`. Untyped callers can pass
 * other shapes, which throw; the parameter types include the nulls and the misplaced options they can pass.
 */
export function muirParseArguments<TCallback extends MuirEachCallback>(
  optionsOrFn: TCallback | Options | null | undefined,
  fnOrTimeout: TCallback | MuirTestTableOptions | number | null | undefined,
): { options: Options; fn?: TCallback } {
  if (
    optionsOrFn === null ||
    (typeof fnOrTimeout === 'object' && fnOrTimeout !== null) ||
    (typeof optionsOrFn === 'function' && typeof fnOrTimeout === 'function')
  ) {
    throw new TypeError(signatures);
  }

  const options =
    typeof fnOrTimeout === 'number'
      ? { timeout: fnOrTimeout }
      : typeof optionsOrFn === 'object'
        ? optionsOrFn
        : {};
  const fn =
    typeof optionsOrFn === 'function'
      ? optionsOrFn
      : typeof fnOrTimeout === 'function'
        ? fnOrTimeout
        : undefined;

  return fn === undefined ? { options } : { options, fn };
}

/** Registers one test per case, each named after `name` and its case, with the table's options. */
export function muirRegister<TCallback extends MuirEachCallback>(
  flags: MuirFlags,
  cases: readonly unknown[],
  caseOf: (row: unknown) => Case<TCallback>,
): MuirRegister<TCallback> {
  return (name, optionsOrFn, fnOrTimeout) => {
    const template = muirFormatName(name);
    const {
      options: { parent, ...given },
      fn,
    } = muirParseArguments(optionsOrFn, fnOrTimeout);
    const defined = Object.entries(given).filter(
      ([, value]) => value !== undefined,
    );
    const { fails, ...testOptions }: MuirTestTableOptions = {
      ...flags,
      ...Object.fromEntries(defined),
    };

    if (!fn) {
      testOptions.todo ||= true;
    }

    const registered = cases.map((row, index) => {
      const { items, run } = caseOf(row);
      const body = fn && ((t: TestContext) => run(fn, t));
      const title = muirFormatTitle(template, items, index);
      const testFn = fails ? body && failing(body) : body;

      return parent
        ? parent.test(title, testOptions, testFn)
        : it(title, testOptions, testFn);
    });

    return Promise.all(registered).then(() => undefined);
  };
}

/** Inverts the outcome of a test's body: the test passes when the body throws or rejects, and fails otherwise. */
function failing(call: Body): Body {
  return async (t) => {
    try {
      await call(t);
    } catch {
      return;
    }

    throw new Error('The test passed, but it is marked to fail.');
  };
}
