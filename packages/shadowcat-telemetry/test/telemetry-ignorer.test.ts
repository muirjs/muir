import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { muirTestEach } from '@muirjs/madrox-node-test';
import {
  muirAssertEveryOutcome,
  muirIgnorerOutcomes,
  muirValidateOptions,
} from '@muirjs/test-util-ignorer-packages';

import { strykerValidationSchema } from '../src/index.ts';
import {
  muirShadowcatTelemetrySchema,
  muirShadowcatTelemetryIgnorer,
} from '../src/telemetry-ignorer.ts';

const analyticsReason =
  'muir-shadowcat-telemetry: analytics call; DOM tests do not observe what it sends';
const callsReason =
  'muir-shadowcat-telemetry: telemetry call from muirShadowcatTelemetry.calls; DOM tests do not observe what it sends';
const errorReason =
  'muir-shadowcat-telemetry: error-monitoring call; DOM tests do not observe what it reports';

/** A test that asserts every mutant of `code` has `outcome`. */
const everyOutcome =
  (code: string, outcome: string, options: object = {}) =>
  () =>
    muirAssertEveryOutcome(
      muirShadowcatTelemetryIgnorer(options),
      code,
      outcome,
    );

describe('muir-shadowcat-telemetry', () => {
  muirTestEach([
    'gtag',
    'window.gtag',
    'fbq',
    'ttq.track',
    'dataLayer.push',
    'window.dataLayer.push',
    'analytics.track',
    'analytics.page',
    'analytics.identify',
    'analytics.group',
    'analytics.alias',
    'analytics.screen',
    'posthog.capture',
    'posthog.identify',
    'posthog.group',
    'posthog.alias',
    'posthog.register',
    'posthog.reset',
    'mixpanel.track',
    'mixpanel.identify',
    'mixpanel.register',
    'mixpanel.people.set',
    'plausible',
    'window.plausible',
    'umami.track',
    'amplitude.track',
    'amplitude.logEvent',
    'amplitude.identify',
  ])(
    'ignores every mutant of a %s call statement, with the analytics reason',
    (callee) =>
      everyOutcome(
        `${callee}('event', { plan: on ? 'a' : 'b' });`,
        analyticsReason,
      )(),
  );

  muirTestEach([
    'Sentry.captureException',
    'Sentry.captureMessage',
    'Sentry.addBreadcrumb',
    'Sentry.setUser',
    'Sentry.setTag',
    'Sentry.setTags',
    'Sentry.setContext',
    'Sentry.setExtra',
    'Sentry.flush',
  ])(
    'ignores every mutant of a %s call statement, with the error-monitoring reason',
    (callee) =>
      everyOutcome(
        `${callee}(on ? 'a' : 'b', { level: 'warning' });`,
        errorReason,
      )(),
  );

  muirTestEach(['captureException', 'captureMessage'])(
    'ignores every mutant of a $0 call statement when $0 comes from a @sentry package',
    (name) =>
      everyOutcome(
        `import { ${name} } from '@sentry/react-router';\n${name}(on ? 'a' : 'b');`,
        errorReason,
      )(),
  );

  it(
    'ignores every mutant of a captureException call statement when its @sentry import also names other functions',
    everyOutcome(
      "import { captureException, captureMessage } from '@sentry/node';\ncaptureException(on ? 'a' : 'b');",
      errorReason,
    ),
  );

  muirTestEach([
    '',
    "import { captureException } from './errors';\n",
    "import { captureException } from 'sentry';\n",
    "import { captureMessage } from '@sentry/node';\n",
    "import { captureException as report } from '@sentry/node';\n",
    "export { captureException } from '@sentry/node';\n",
  ])(
    'keeps the mutants of a bare captureException call statement after %j',
    (imports) =>
      everyOutcome(`${imports}captureException(on ? 'a' : 'b');`, 'placed')(),
  );

  it(
    'keeps the mutants of a call to a parameter that shadows a captureException imported from @sentry',
    everyOutcome(
      "import { captureException } from '@sentry/node';\nexport function f(captureException) { captureException(on ? 'a' : 'b'); }",
      'placed',
    ),
  );

  muirTestEach([
    'window.gtag?.',
    'window.dataLayer?.push',
    'window?.dataLayer?.push',
  ])('ignores every mutant of an optional call statement %s()', (callee) =>
    everyOutcome(
      `${callee}('event', { plan: on ? 'a' : 'b' });`,
      analyticsReason,
    )(),
  );

  muirTestEach(['await', 'void'])(
    'ignores every mutant of a telemetry call statement under %s',
    (operator) =>
      everyOutcome(
        `${operator} Sentry.flush(on ? 2000 : 0, 'a');`,
        errorReason,
      )(),
  );

  it(
    'keeps the mutants of Sentry.init, whose options unit tests can check',
    everyOutcome(
      "Sentry.init({ dsn: on ? 'a' : 'b', beforeSend: (event) => (on ? null : event) });",
      'placed',
    ),
  );

  muirTestEach([
    "export const id = analytics.track('event', on ? 'a' : 'b');",
    "export function f() { return gtag('event', on ? 'a' : 'b'); }",
    "sent = posthog.capture('event', on ? 'a' : 'b');",
    "track(analytics.track('event', on ? 'a' : 'b'));",
  ])('keeps the mutants of a telemetry call whose result is used: %s', (code) =>
    everyOutcome(code, 'placed')(),
  );

  muirTestEach([
    'new gtag',
    'new analytics.track',
    "analytics['track']",
    'lib.analytics.track',
    'analytics.track.call',
  ])(
    'keeps the mutants of a %s statement, whose callee is constructed, computed or not a listed name',
    (callee) => everyOutcome(`${callee}('event', on ? 'a' : 'b');`, 'placed')(),
  );

  muirTestEach(['track', 'telemetry.send'])(
    'ignores every mutant of a %s call statement listed in muirShadowcatTelemetry.calls, with the calls reason',
    (callee) =>
      everyOutcome(`${callee}('event', on ? 'a' : 'b');`, callsReason, {
        muirShadowcatTelemetry: { calls: ['track', 'telemetry.send'] },
      })(),
  );

  muirTestEach([
    ['gtag', analyticsReason],
    ['Sentry.flush', errorReason],
  ] satisfies readonly (readonly [string, string])[])(
    'gives a %s call statement its built-in reason when muirShadowcatTelemetry.calls lists it too',
    (callee, reason) =>
      everyOutcome(`${callee}('event', on ? 'a' : 'b');`, reason, {
        muirShadowcatTelemetry: { calls: [callee] },
      })(),
  );

  [
    'track',
    null,
    {},
    [1],
    [''],
    ['a b'],
    ['a.'],
    ['.a'],
    ['a..b'],
    ['a-b'],
    ['a[0]'],
    ['a()'],
    ['track', null],
  ].forEach((calls) => {
    it(`refuses calls ${JSON.stringify(calls)} when it is created`, () => {
      assert.throws(
        () =>
          muirShadowcatTelemetryIgnorer({
            muirShadowcatTelemetry: { calls },
          }),
        {
          message: `@muirjs/shadowcat-telemetry: muirShadowcatTelemetry.calls must be an array of callee names such as track or analytics.track, not ${JSON.stringify(calls)}.`,
        },
      );
    });
  });

  muirTestEach([
    {},
    { muirShadowcatTelemetry: {} },
    { muirShadowcatTelemetry: { calls: [] } },
    { muirShadowcatTelemetry: { calls: ['$track', '_t.send', 'a1.b2.c3'] } },
  ])('accepts the options %j', (options) => {
    assert.equal(
      typeof muirShadowcatTelemetryIgnorer(options).shouldIgnore,
      'function',
    );
  });

  it(
    'keeps the mutants of a telemetry call statement whose arguments hold an arrow function, as the function can act on the page',
    everyOutcome(
      "analytics.track('Clicked', {}, {}, () => { navigate(on ? '/a' : '/b'); });",
      'placed',
    ),
  );

  it(
    'keeps the mutants of a telemetry call statement whose object argument holds a callback property',
    everyOutcome(
      "window.dataLayer.push({ event: 'x', eventCallback: () => { setDone(on && ok); } });",
      'placed',
    ),
  );

  it('keeps the mutants of the statement beside an ignored telemetry call statement', async () => {
    assert.deepEqual(
      new Set(
        await muirIgnorerOutcomes(
          muirShadowcatTelemetryIgnorer({}),
          "gtag('event', on ? 'a' : 'b');\nsetOpen(on ? 1 : 2);",
        ),
      ),
      new Set([analyticsReason, 'placed']),
    );
  });

  it(
    'keeps the mutants of a telemetry call that is the body of an arrow function, as it is no statement',
    everyOutcome(
      "export const view = <button onClick={() => gtag('event', on ? 'a' : 'b')}>Buy</button>;",
      'placed',
    ),
  );

  it(
    'keeps the mutants of a call statement to an unknown callee',
    everyOutcome("format('a', on ? 'b' : 'c');", 'placed'),
  );
});

describe('the muir-shadowcat-telemetry options schema', () => {
  it('describes muirShadowcatTelemetry.calls as a list of callee names', () => {
    assert.deepEqual(muirShadowcatTelemetrySchema, {
      type: 'object',
      additionalProperties: false,
      description: 'Options of the muir-shadowcat-telemetry ignorer.',
      properties: {
        calls: {
          type: 'array',
          items: {
            type: 'string',
            pattern: '^[A-Za-z_$][\\w$]*(\\.[A-Za-z_$][\\w$]*)*$',
          },
          description:
            'Callees, such as track or analytics.track, added to the built-in ones. muir-shadowcat-telemetry hides the ' +
            'mutants of a statement that is just a call to one of them, unless an argument can act on the page.',
        },
      },
    });
  });

  it('lets core accept muirShadowcatTelemetry without an unknown-option warning', async () => {
    assert.deepEqual(
      await muirValidateOptions(
        { muirShadowcatTelemetry: { calls: ['track'] } },
        [strykerValidationSchema],
      ),
      { valid: true, log: [] },
    );
  });

  [
    { calls: 'track' },
    { calls: [1] },
    { calls: ['a b'] },
    { callees: ['track'] },
    [],
  ].forEach((muirShadowcatTelemetry) => {
    it(`lets core refuse muirShadowcatTelemetry ${JSON.stringify(muirShadowcatTelemetry)}`, async () => {
      const { valid, log } = await muirValidateOptions(
        { muirShadowcatTelemetry },
        [strykerValidationSchema],
      );

      assert.equal(valid, false);
      assert.ok(
        log.some(
          (line) =>
            line.startsWith('error') && line.includes('muirShadowcatTelemetry'),
        ),
        log.join('\n'),
      );
    });
  });
});
