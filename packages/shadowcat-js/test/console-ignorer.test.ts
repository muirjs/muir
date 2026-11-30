import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { muirTestEach } from '@muirjs/madrox-node-test';
import {
  muirAssertEveryOutcome,
  muirValidateOptions,
} from '@muirjs/test-util-ignorer-packages';

import {
  muirShadowcatJsConsoleIgnorer,
  muirShadowcatJsConsoleSchema,
} from '../src/console-ignorer.ts';
import { strykerValidationSchema } from '../src/index.ts';

const consoleReason =
  'muir-shadowcat-js-console: console output; DOM tests do not observe it';
const consoleMethods = [
  'assert',
  'clear',
  'count',
  'countReset',
  'debug',
  'dir',
  'dirxml',
  'error',
  'group',
  'groupCollapsed',
  'groupEnd',
  'info',
  'log',
  'table',
  'time',
  'timeEnd',
  'timeLog',
  'trace',
  'warn',
];

/** A test that asserts every mutant of `code` has `outcome`. */
const everyOutcome =
  (code: string, outcome: string, options: object = {}, name?: string) =>
  () =>
    muirAssertEveryOutcome(
      muirShadowcatJsConsoleIgnorer(options),
      code,
      outcome,
      name,
    );

describe('muir-shadowcat-js-console', () => {
  muirTestEach(['log', 'debug', 'info', 'trace'])(
    'ignores every mutant of a console.%s statement by default, with the console reason',
    (method) =>
      everyOutcome(
        `console.${method}('saved', on ? 'a' : 'b');`,
        consoleReason,
      )(),
  );

  muirTestEach([
    "export const done = console.log('saved', on ? 'a' : 'b');",
    "export function f() { return console.log('saved', on ? 'a' : 'b'); }",
    "ok || console.log('saved', on ? 'a' : 'b');",
    "report(console.log('saved', on ? 'a' : 'b'));",
    "export const view = <p>{console.log('saved', on ? 'a' : 'b')}</p>;",
  ])('keeps the mutants of a console call whose result is used: %s', (code) =>
    everyOutcome(code, 'placed')(),
  );

  muirTestEach([
    "new console.log('saved', on ? 'a' : 'b');",
    "console['log']('saved', on ? 'a' : 'b');",
    "console[log]('saved', on ? 'a' : 'b');",
  ])(
    'keeps the mutants of a console statement whose callee is constructed or computed: %s',
    (code) => everyOutcome(code, 'placed')(),
  );

  it(
    'ignores every mutant of an optional console?.log call statement',
    everyOutcome("console?.log('saved', on ? 'a' : 'b');", consoleReason),
  );

  muirTestEach(['await', 'void'])(
    'ignores every mutant of a console.log statement under %s',
    (operator) =>
      everyOutcome(
        `${operator} console.log('saved', on ? 'a' : 'b');`,
        consoleReason,
      )(),
  );

  muirTestEach(['warn', 'error'])(
    'ignores a console.%s statement when muirShadowcatJsConsole.methods lists it',
    (method) =>
      everyOutcome(
        `console.${method}('saved', on ? 'a' : 'b');`,
        consoleReason,
        {
          muirShadowcatJsConsole: { methods: ['warn', 'error'] },
        },
      )(),
  );

  it(
    'keeps a console.log statement when muirShadowcatJsConsole.methods replaces the default list without it',
    everyOutcome("console.log('saved', on ? 'a' : 'b');", 'placed', {
      muirShadowcatJsConsole: { methods: ['warn'] },
    }),
  );

  [
    'warn',
    null,
    {},
    [1],
    [''],
    ['lgo'],
    ['console.log'],
    ['toString'],
    ['log', null],
  ].forEach((methods) => {
    it(`refuses methods ${JSON.stringify(methods)} when it is created`, () => {
      assert.throws(
        () =>
          muirShadowcatJsConsoleIgnorer({
            muirShadowcatJsConsole: { methods },
          }),
        {
          message: `@muirjs/shadowcat-js: muirShadowcatJsConsole.methods must be an array of console method names, such as log or warn, not ${JSON.stringify(methods)}.`,
        },
      );
    });
  });

  muirTestEach([
    {},
    { muirShadowcatJsConsole: {} },
    { muirShadowcatJsConsole: { methods: [] } },
    { muirShadowcatJsConsole: { methods: consoleMethods } },
  ])('accepts the options %j', (options) => {
    assert.equal(
      typeof muirShadowcatJsConsoleIgnorer(options).shouldIgnore,
      'function',
    );
  });

  muirTestEach([
    ['an update', 'console.log(count++);'],
    ['a call', 'console.log(queue.shift());'],
    ['an arrow function', "console.log(() => (on ? 'a' : 'b'));"],
    [
      'a function expression',
      "console.log(function () { return on ? 'a' : 'b'; });",
    ],
    [
      'an object method',
      "console.log({ toString() { return on ? 'a' : 'b'; } });",
    ],
    [
      'a class method',
      "console.log(class { run() { return on ? 'a' : 'b'; } });",
    ],
    [
      'a private class method',
      "console.log(class { #run() { return on ? 'a' : 'b'; } });",
    ],
    ['a new expression', "console.log(new Session(on ? 'a' : 'b'));"],
    ['a tagged template', "console.log(sql`select ${on ? 'a' : 'b'}`);"],
    ['an assignment', "console.log((mode = on ? 'a' : 'b'));"],
    ['an await', 'console.log(await (on ? a : b));'],
    [
      'a yield',
      "export function* steps() { console.log(yield on ? 'a' : 'b'); }",
    ],
    ['a delete', "console.log(delete cache[on ? 'a' : 'b']);"],
    ['a dynamic import', "console.log(import(on ? './a' : './b'));"],
    [
      'a decorated class',
      "console.log(@track class { mode = on ? 'a' : 'b'; });",
    ],
    [
      'a throw statement',
      "console.log(class { static { throw on ? 'a' : 'b'; } });",
    ],
  ] satisfies readonly (readonly [string, string])[])(
    'keeps the mutants of a console.log statement whose argument holds %s, as removing the statement changes what the page does',
    (_effect, code) => everyOutcome(code, 'placed')(),
  );

  muirTestEach([
    ['a pipeline', "console.log((on ? 'a' : 'b') |> format);"],
    ['a throw expression', "console.log(throw (on ? 'a' : 'b'));"],
  ] satisfies readonly (readonly [string, string])[])(
    'keeps the mutants of a console.log statement in a .jsx file whose argument holds %s',
    (_effect, code) => everyOutcome(code, 'placed', {}, 'a.jsx')(),
  );

  muirTestEach(['console.warn', 'console.error', 'format', 'logger.log'])(
    'keeps the mutants of a %s statement by default',
    (callee) => everyOutcome(`${callee}('saved', on ? 'a' : 'b');`, 'placed')(),
  );
});

describe('the muir-shadowcat-js-console options schema', () => {
  it('describes muirShadowcatJsConsole.methods as a list of console method names', () => {
    assert.deepEqual(muirShadowcatJsConsoleSchema, {
      type: 'object',
      additionalProperties: false,
      description: 'Options of the muir-shadowcat-js-console ignorer.',
      properties: {
        methods: {
          type: 'array',
          items: { enum: consoleMethods },
          description:
            'The console methods whose call statements muir-shadowcat-js-console hides, unless an argument can act on the ' +
            'page. Replaces the default list: log, debug, info and trace.',
        },
      },
    });
  });

  it('lets core accept muirShadowcatJsConsole without an unknown-option warning', async () => {
    assert.deepEqual(
      await muirValidateOptions(
        { muirShadowcatJsConsole: { methods: ['log', 'warn'] } },
        [strykerValidationSchema],
      ),
      { valid: true, log: [] },
    );
  });

  [
    { methods: 'log' },
    { methods: ['lgo'] },
    { methods: [1] },
    { calls: ['log'] },
    [],
  ].forEach((muirShadowcatJsConsole) => {
    it(`lets core refuse muirShadowcatJsConsole ${JSON.stringify(muirShadowcatJsConsole)}`, async () => {
      const { valid, log } = await muirValidateOptions(
        { muirShadowcatJsConsole },
        [strykerValidationSchema],
      );

      assert.equal(valid, false);
      assert.ok(
        log.some(
          (line) =>
            line.startsWith('error') && line.includes('muirShadowcatJsConsole'),
        ),
        log.join('\n'),
      );
    });
  });
});
