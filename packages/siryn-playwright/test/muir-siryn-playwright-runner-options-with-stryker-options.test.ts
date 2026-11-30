import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { it } from 'node:test';

import { Ajv } from 'ajv';

import {
  muirSirynPlaywrightOptionProperties,
  muirSirynPlaywrightReadRunnerOptions,
  strykerValidationSchema,
} from '../src/muir-siryn-playwright-runner-options-with-stryker-options.ts';
import {
  muirSirynPlaywrightMinTestTimeoutMs,
  muirSirynPlaywrightRunStartMs,
  muirSirynPlaywrightStopHeadroomMs,
} from '../src/timeouts.ts';
import { strykerOptions, thrownMessage } from './support/doubles.ts';

const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const readmeOptions = readme
  .split(/^## /m)
  .find((section) => section.startsWith('Options\n'));

const defaults = {
  configFile: undefined,
  projects: undefined,
  workers: 1,
  retries: undefined,
  survivorTraces: undefined,
  traceScreenshots: false,
  webServer: { mutate: false, isolate: true },
  strykerTimeoutMS: 10_000,
};

it('the runner options resolve the config file and take the schema default for workers', () => {
  assert.deepEqual(
    muirSirynPlaywrightReadRunnerOptions(
      strykerOptions({
        muirSirynPlaywright: { configFile: 'e2e/playwright.config.ts' },
      }),
    ),
    { ...defaults, configFile: path.resolve('e2e/playwright.config.ts') },
  );
});

it('the runner options keep the projects and workers the user set', () => {
  const options = muirSirynPlaywrightReadRunnerOptions(
    strykerOptions({
      muirSirynPlaywright: { projects: ['chromium'], workers: 2, retries: 0 },
    }),
  );

  assert.equal(options.configFile, undefined);
  assert.deepEqual(options.projects, ['chromium']);
  assert.equal(options.workers, 2);
  assert.equal(options.retries, 0);
});

it('the runner options refuse --testFiles', () => {
  assert.throws(
    () =>
      muirSirynPlaywrightReadRunnerOptions(
        strykerOptions({ testFiles: ['a.spec.ts'] }),
      ),
    { message: /--testFiles/ },
  );
});

it('the runner options refuse muirSirynPlaywright options that are not an object or have a field of the wrong type, or a workers count that is no integer of at least 1', () => {
  const refused = [
    'chromium',
    [],
    { workers: null },
    { configFile: 1 },
    { projects: 'chromium' },
    { projects: ['chromium', 1] },
    { workers: '2' },
    { workers: 1.5 },
    { workers: 0 },
    { retries: '1' },
    { retries: 0.5 },
    { retries: -1 },
    { survivorTraces: 1 },
    { traceScreenshots: 'on' },
  ];

  assert.deepEqual(
    refused.map((muirSirynPlaywright) =>
      thrownMessage(() =>
        muirSirynPlaywrightReadRunnerOptions(
          strykerOptions({ muirSirynPlaywright }),
        ),
      ),
    ),
    refused.map(
      (muirSirynPlaywright) =>
        `The muirSirynPlaywright options do not match their schema: ${JSON.stringify(muirSirynPlaywright)}`,
    ),
  );
});

it('without muirSirynPlaywright options or with an empty --testFiles the runner takes its defaults', () => {
  assert.deepEqual(
    muirSirynPlaywrightReadRunnerOptions(strykerOptions({})),
    defaults,
  );
  assert.deepEqual(
    muirSirynPlaywrightReadRunnerOptions(strykerOptions({ testFiles: [] })),
    defaults,
  );
});

it('without a webServer option the runner leaves server mutants alone and isolates server runs', () => {
  assert.deepEqual(
    muirSirynPlaywrightReadRunnerOptions(strykerOptions({})).webServer,
    {
      mutate: false,
      isolate: true,
    },
  );
});

it('webServer.isolate: false keeps the default for mutate', () => {
  assert.deepEqual(
    muirSirynPlaywrightReadRunnerOptions(
      strykerOptions({
        muirSirynPlaywright: { webServer: { isolate: false } },
      }),
    ).webServer,
    { mutate: false, isolate: false },
  );
});

it('webServer.mutate: true turns server mutants on', () => {
  assert.deepEqual(
    muirSirynPlaywrightReadRunnerOptions(
      strykerOptions({ muirSirynPlaywright: { webServer: { mutate: true } } }),
    ).webServer,
    { mutate: true, isolate: true },
  );
});

it("webServer.mutate: 'auto' is kept for the runner to decide", () => {
  assert.deepEqual(
    muirSirynPlaywrightReadRunnerOptions(
      strykerOptions({
        muirSirynPlaywright: { webServer: { mutate: 'auto' } },
      }),
    ).webServer,
    { mutate: 'auto', isolate: true },
  );
});

it('webServer.mutate refuses any value but true, false or auto, and names them', () => {
  assert.throws(
    () =>
      muirSirynPlaywrightReadRunnerOptions(
        strykerOptions({
          muirSirynPlaywright: { webServer: { mutate: 'on' } },
        }),
      ),
    {
      message:
        'muirSirynPlaywright.webServer.mutate must be true, false or \'auto\', got "on".',
    },
  );
});

it('webServer.isolate refuses anything but true or false', () => {
  assert.throws(
    () =>
      muirSirynPlaywrightReadRunnerOptions(
        strykerOptions({
          muirSirynPlaywright: { webServer: { isolate: 'no' } },
        }),
      ),
    {
      message:
        'muirSirynPlaywright.webServer.isolate must be true or false, got "no".',
    },
  );
});

it('webServer refuses anything but an object', () => {
  const refused = [true, 'auto', null, []];

  assert.deepEqual(
    refused.map((webServer) =>
      thrownMessage(() =>
        muirSirynPlaywrightReadRunnerOptions(
          strykerOptions({ muirSirynPlaywright: { webServer } }),
        ),
      ),
    ),
    refused.map(
      (webServer) =>
        `muirSirynPlaywright.webServer must be an object with mutate and isolate, got ${JSON.stringify(webServer)}.`,
    ),
  );
});

it('webServer refuses an option it does not have, and names the ones it has', () => {
  assert.throws(
    () =>
      muirSirynPlaywrightReadRunnerOptions(
        strykerOptions({
          muirSirynPlaywright: { webServer: { mutate: true, port: 3000 } },
        }),
      ),
    {
      message:
        'muirSirynPlaywright.webServer has no option port; it takes mutate and isolate.',
    },
  );
});

// The Ajv settings of Stryker's OptionsValidator (@stryker-mutator/core, src/config/options-validator.ts),
// which checks a config against the schema a plugin exports.
function validate(options: object) {
  const ajv = new Ajv({
    useDefaults: true,
    allErrors: true,
    jsPropertySyntax: true,
    verbose: true,
    logger: false,
    strict: false,
  });
  const check = ajv.compile(strykerValidationSchema);
  const copy = structuredClone(options);

  return { valid: check(copy), options: copy };
}

it("Stryker's check of the options fills in the defaults", () => {
  assert.deepEqual(validate({}), {
    valid: true,
    options: { muirSirynPlaywright: { workers: 1, traceScreenshots: false } },
  });
  assert.equal(
    validate({
      muirSirynPlaywright: {
        configFile: 'a.ts',
        projects: ['chromium'],
        workers: 2,
        retries: 1,
      },
    }).valid,
    true,
  );
});

it("Stryker's check of the options refuses wrong types, workers below 1 and unknown options", () => {
  const refused = [
    { configFile: 1 },
    { projects: 'chromium' },
    { projects: [1] },
    { workers: 1.5 },
    { workers: 0 },
    { retries: -1 },
    { traceScreenshots: 'on' },
    { browser: 'chromium' },
  ];

  assert.deepEqual(
    refused.filter(
      (muirSirynPlaywright) => validate({ muirSirynPlaywright }).valid,
    ),
    [],
  );
  assert.equal(validate({ muirSirynPlaywright: [] }).valid, false);
});

it("Stryker's check of the options takes webServer with mutate true, false or auto and a boolean isolate, and nothing else", () => {
  const taken = [
    { mutate: true },
    { mutate: false, isolate: true },
    { mutate: 'auto', isolate: false },
  ];
  const refused = [true, [], { mutate: 'on' }, { isolate: 'no' }, { port: 1 }];
  const valid = (webServer: unknown) =>
    validate({ muirSirynPlaywright: { webServer } }).valid;

  assert.deepEqual(
    taken.filter((webServer) => !valid(webServer)),
    [],
  );
  assert.deepEqual(refused.filter(valid), []);
});

it('every option says what it is for', () => {
  assert.deepEqual(
    Object.entries(muirSirynPlaywrightOptionProperties)
      .filter(([, { description }]) => !/^[A-Z].{20,}\.$/.test(description))
      .map(([name]) => name),
    [],
  );

  assert.equal(
    strykerValidationSchema.$schema,
    'http://json-schema.org/draft-07/schema#',
  );
});

it('the README lists exactly the options the schema has', () => {
  assert.ok(readmeOptions, 'README.md has an Options section');
  const listed = [...readmeOptions.matchAll(/^- `(\w+)`:/gm)].map(
    ([, name]) => name,
  );

  assert.deepEqual(listed, Object.keys(muirSirynPlaywrightOptionProperties));
});

it('the README states the per-test timeout the runner sets', () => {
  const [, headroom, floor] =
    /less ([\d.]+) s but\s+at\s+least\s+([\d.]+) s/.exec(readme) ?? [];

  assert.equal(
    Number(headroom) * 1000,
    muirSirynPlaywrightRunStartMs + muirSirynPlaywrightStopHeadroomMs,
  );
  assert.equal(Number(floor) * 1000, muirSirynPlaywrightMinTestTimeoutMs);
});

it('the README states when the runner stops a mutant run, and below which timeout it does not', () => {
  const [, headroom] = /still\s+going\s+([\d.]+) s before/.exec(readme) ?? [];
  const [, noStopBelow] =
    /timeout\s+is\s+under\s+([\d.]+) s/.exec(readme) ?? [];

  assert.equal(Number(headroom) * 1000, muirSirynPlaywrightStopHeadroomMs);
  assert.equal(
    Number(noStopBelow) * 1000,
    muirSirynPlaywrightRunStartMs +
      muirSirynPlaywrightMinTestTimeoutMs +
      muirSirynPlaywrightStopHeadroomMs,
  );
});
