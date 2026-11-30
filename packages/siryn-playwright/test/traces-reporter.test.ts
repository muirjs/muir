import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { it, type TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';

import { muirTestFor } from '@muirjs/madrox-node-test';
import type { schema } from '@stryker-mutator/api/core';

import {
  muirSirynPlaywrightCopySurvivorTraces,
  muirSirynPlaywrightProjectRootEnv,
  muirSirynPlaywrightTracesDirEnv,
  muirSirynPlaywrightTracesMarker,
} from '../src/survivor-traces.ts';
import { MuirSirynPlaywrightTracesReporter } from '../src/traces-reporter.ts';
import { logger, strykerOptions, tempTree } from './support/doubles.ts';
import { stubEnv } from './support/fake-playwright.ts';

function isolateEnv(t: TestContext): void {
  stubEnv(t, {
    [muirSirynPlaywrightTracesDirEnv]: undefined,
    [muirSirynPlaywrightProjectRootEnv]: undefined,
  });
}

const survivingReport: schema.MutationTestResult = {
  schemaVersion: '2',
  thresholds: { high: 80, low: 60 },
  files: {
    'src/a.ts': {
      language: 'typescript',
      source: 'a < b',
      mutants: [
        {
          id: '1',
          mutatorName: 'EqualityOperator',
          replacement: 'a > b',
          status: 'Survived',
          location: {
            start: { line: 1, column: 1 },
            end: { line: 1, column: 6 },
          },
        },
      ],
    },
  },
};

function tracedReporter(survivorTraces: string) {
  const { log, lines } = logger();
  const reporter = new MuirSirynPlaywrightTracesReporter(
    strykerOptions({ muirSirynPlaywright: { survivorTraces } }),
    log,
  );

  return { reporter, lines };
}

it('with survivorTraces, the reporter empties the folder', (t) => {
  isolateEnv(t);
  const dir = path.join(
    tempTree(t, 'muir-traces-reporter-', {
      [`traces/${muirSirynPlaywrightTracesMarker}`]: '',
      'traces/stale.zip': '',
    }),
    'traces',
  );

  tracedReporter(dir);

  assert.deepEqual(fs.readdirSync(dir), [muirSirynPlaywrightTracesMarker]);
});

it('with survivorTraces, the reporter hands the folder and the project root to the test runner processes', (t) => {
  isolateEnv(t);
  const dir = path.join(tempTree(t, 'muir-traces-reporter-'), 'traces');

  tracedReporter(dir);

  assert.equal(process.env[muirSirynPlaywrightTracesDirEnv], dir);
  assert.equal(process.env[muirSirynPlaywrightProjectRootEnv], process.cwd());
});

it('with survivorTraces, the reporter warns that tracing can change timing', (t) => {
  isolateEnv(t);

  const { lines } = tracedReporter(
    path.join(tempTree(t, 'muir-traces-reporter-'), 'traces'),
  );

  assert.deepEqual(lines, [
    [
      'warn',
      "muirSirynPlaywright.survivorTraces is set: every test run records a Playwright trace, which can change timing. Compare statuses with an untraced run's report before trusting them.",
    ],
  ]);
});

muirTestFor(['', '.', '..', path.parse(process.cwd()).root])(
  'the reporter refuses survivorTraces "%s", which holds the project, and empties nothing',
  (survivorTraces, t) => {
    isolateEnv(t);
    const { log } = logger();
    const rmSync = t.mock.method(fs, 'rmSync', () => {
      throw new Error(
        'the reporter tried to empty a folder that holds the project',
      );
    });

    assert.throws(
      () =>
        new MuirSirynPlaywrightTracesReporter(
          strykerOptions({ muirSirynPlaywright: { survivorTraces } }),
          log,
        ),
      /which holds files that the muir-siryn-playwright-traces reporter did not write, and the reporter empties that folder/,
    );
    assert.equal(process.env[muirSirynPlaywrightTracesDirEnv], undefined);
    assert.equal(rmSync.mock.callCount(), 0);
  },
);

it('the reporter accepts a folder on another drive or under another root', (t) => {
  isolateEnv(t);
  const dir = path.join(tempTree(t, 'muir-traces-reporter-'), 'traces');

  tracedReporter(dir);

  assert.equal(process.env[muirSirynPlaywrightTracesDirEnv], dir);
});

function inTempProject(t: TestContext): string {
  const cwd = process.cwd();
  // Registered before tempTree's removal, which Windows refuses while the folder is the cwd.
  t.after(() => {
    process.chdir(cwd);
  });
  const tmp = tempTree(t, 'muir-traces-reporter-', {
    'project/package.json': '{}',
  });
  process.chdir(path.join(tmp, 'project'));

  return tmp;
}

const acceptedFolders: readonly (readonly [string, string, string])[] = [
  ['beside the project', '../traces', 'traces'],
  ['inside the project', 'reports/traces', 'project/reports/traces'],
];

muirTestFor(acceptedFolders)(
  'the reporter accepts a folder %s',
  ([, survivorTraces, folder], t) => {
    isolateEnv(t);
    const tmp = inTempProject(t);

    tracedReporter(survivorTraces);

    assert.equal(
      fs.realpathSync(process.env[muirSirynPlaywrightTracesDirEnv] ?? ''),
      fs.realpathSync(path.join(tmp, folder)),
    );
  },
);

it("at the end, the reporter writes index.html with Stryker's report app and each survivor's traces", (t) => {
  isolateEnv(t);
  const dir = path.join(tempTree(t, 'muir-traces-reporter-'), 'traces');
  const { reporter, lines } = tracedReporter(dir);
  muirSirynPlaywrightCopySurvivorTraces(
    { dir, projectRoot: process.cwd() },
    {
      fileName: path.join(process.cwd(), 'src', 'a.ts'),
      mutatorName: 'EqualityOperator',
      replacement: 'a > b',
      location: { start: { line: 0, column: 0 }, end: { line: 0, column: 5 } },
    },
    [],
  );
  lines.length = 0;

  reporter.onMutationTestReportReady(survivingReport);

  const index = path.join(dir, 'index.html');
  const html = fs.readFileSync(index, 'utf8');
  assert.ok(html.includes('var MutationTestElements='));
  assert.ok(html.includes('Traces of this mutant run:'));
  assert.deepEqual(lines, [
    ['info', `Traces of 1 survivor(s): ${pathToFileURL(index).href}`],
  ]);
});

it('at the end, the reporter names the trace folders it could not read', (t) => {
  isolateEnv(t);
  const dir = path.join(tempTree(t, 'muir-traces-reporter-'), 'traces');
  const { reporter, lines } = tracedReporter(dir);
  fs.mkdirSync(path.join(dir, 'broken'));
  fs.mkdirSync(path.join(dir, 'broken-2'));
  lines.length = 0;

  reporter.onMutationTestReportReady(survivingReport);

  const [skipped, ...rest] = lines;
  const prefix = 'Skipped trace folder(s) without a readable mutant.json: ';
  assert.equal(skipped?.[0], 'warn');
  assert.ok(skipped[1].startsWith(prefix));
  assert.deepEqual(skipped[1].slice(prefix.length).split(', ').sort(), [
    path.join(dir, 'broken'),
    path.join(dir, 'broken-2'),
  ]);
  assert.deepEqual(rest, [
    [
      'info',
      `Traces of 0 survivor(s): ${pathToFileURL(path.join(dir, 'index.html')).href}`,
    ],
  ]);
});

it('without survivorTraces, the reporter warns once that it does nothing and sets no environment', (t) => {
  isolateEnv(t);
  const { log, lines } = logger();

  const reporter = new MuirSirynPlaywrightTracesReporter(
    strykerOptions({}),
    log,
  );
  reporter.onMutationTestReportReady(survivingReport);

  assert.equal(process.env[muirSirynPlaywrightTracesDirEnv], undefined);
  assert.equal(process.env[muirSirynPlaywrightProjectRootEnv], undefined);
  assert.deepEqual(lines, [
    [
      'warn',
      'The muir-siryn-playwright-traces reporter does nothing without muirSirynPlaywright.survivorTraces.',
    ],
  ]);
});
