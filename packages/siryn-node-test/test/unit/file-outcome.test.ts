import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { TestStatus } from '@stryker-mutator/api/test-runner';

import { muirTestFor } from '@muirjs/madrox-node-test';
import {
  muirSirynNodeTestFileError,
  muirSirynNodeTestToTestResults,
} from '../../src/file-outcome.ts';

const file = join('/repo', 'a.test.mjs');

describe('muirSirynNodeTestToTestResults', () => {
  const base = (id: string) => ({
    id,
    name: id.slice(`${file} > `.length),
    fileName: file,
  });

  it('reports each recorded test with its status, failure message, and rounded time plus the time the file spent outside its tests', () => {
    assert.deepEqual(
      muirSirynNodeTestToTestResults(
        file,
        [
          { id: `${file} > passes`, status: 'passed', timeSpentMs: 1.6 },
          {
            id: `${file} > fails`,
            status: 'failed',
            failureMessage: 'boom',
            timeSpentMs: 2.4,
          },
          { id: `${file} > fails silently`, status: 'failed', timeSpentMs: 0 },
          { id: `${file} > skipped`, status: 'skipped', timeSpentMs: 0.4 },
        ],
        10.4,
      ),
      [
        {
          ...base(`${file} > passes`),
          timeSpentMs: 8,
          status: TestStatus.Success,
        },
        {
          ...base(`${file} > fails`),
          timeSpentMs: 8,
          status: TestStatus.Failed,
          failureMessage: 'boom',
        },
        {
          ...base(`${file} > fails silently`),
          timeSpentMs: 6,
          status: TestStatus.Failed,
          failureMessage: 'Test failed',
        },
        {
          ...base(`${file} > skipped`),
          timeSpentMs: 6,
          status: TestStatus.Skipped,
        },
      ],
    );
  });

  it("counts a parent test's time once, as it includes the time of the subtests it runs", () => {
    assert.deepEqual(
      muirSirynNodeTestToTestResults(
        file,
        [
          { id: `${file} > parent > first`, status: 'passed', timeSpentMs: 1 },
          {
            id: `${file} > parent > second > third`,
            status: 'passed',
            timeSpentMs: 2,
          },
          { id: `${file} > parent > second`, status: 'passed', timeSpentMs: 3 },
          { id: `${file} > parent`, status: 'passed', timeSpentMs: 5 },
          { id: `${file} > parenthood`, status: 'passed', timeSpentMs: 1 },
        ],
        10,
      ).map((result) => result.timeSpentMs),
      [5, 6, 7, 9, 5],
    );
  });

  it('reports where a test is declared when the hook recorded it', () => {
    const startPosition = { line: 4, column: 2 };

    assert.deepEqual(
      muirSirynNodeTestToTestResults(
        file,
        [
          {
            id: `${file} > passes`,
            status: 'passed',
            timeSpentMs: 1,
            startPosition,
          },
        ],
        1,
      ),
      [
        {
          ...base(`${file} > passes`),
          timeSpentMs: 1,
          status: TestStatus.Success,
          startPosition,
        },
      ],
    );
  });
});

describe('muirSirynNodeTestFileError', () => {
  const command =
    `To reproduce it without the mutant, run \`node "--test" "--no-deprecation" "${file}"\` in ${process.cwd()}, ` +
    "without the runner's reporter and hook.";

  muirTestFor<
    readonly [
      string,
      number | null,
      string,
      readonly {
        readonly diagnostics?: readonly string[];
        readonly heldOpen?: readonly string[];
      }[],
      readonly string[],
    ]
  >([
    [
      'trimmed stderr',
      1,
      '  \nline 1\nline 2 \n',
      [],
      ['Stderr, at most its last 8 KiB:', 'line 1', 'line 2'],
    ],
    ['no stderr', 3, ' \n', [], []],
    ['the missing exit code of a killed process', null, '', [], []],
    [
      'the diagnostics of every process',
      1,
      'out',
      [{ diagnostics: ['late 1'] }, {}, { diagnostics: ['late 2'] }],
      [
        'Diagnostics:',
        'late 1',
        'late 2',
        'Stderr, at most its last 8 KiB:',
        'out',
      ],
    ],
    [
      'what held it open, which hid an error raised after a test ended',
      1,
      '',
      [{ heldOpen: ['TCPServerWrap', 'Timeout'] }, { heldOpen: [] }],
      [
        'It stayed alive after its tests, held open by TCPServerWrap, Timeout, until the runner ended it; node:test ' +
          'reports an error raised after a test ended only when its process ends by itself.',
      ],
    ],
  ])(
    'names the file, the exit code and the command, with %s',
    ([, exitCode, stderr, records, end]) => {
      const run = {
        records: records.map((record) => ({
          tests: [],
          ...(record.diagnostics && { diagnostics: [...record.diagnostics] }),
          ...(record.heldOpen && { heldOpen: [...record.heldOpen] }),
        })),
        exitCode,
        stderr,
        fileArgs: ['--no-deprecation', file],
        nodeOptions: [],
      };

      assert.equal(
        muirSirynNodeTestFileError(file, run),
        [
          `Error running file "${file}": node exited with code ${String(exitCode)} outside any test.`,
          command,
          ...end,
        ].join('\n'),
      );
    },
  );

  it("names the test file's NODE_OPTIONS without the runner's hook and reporters", () => {
    const run = {
      records: [],
      exitCode: 1,
      stderr: '',
      fileArgs: ['--stack-size=900', file],
      nodeOptions: ['--import tsx', '--max-old-space-size=100'],
    };

    assert.equal(
      muirSirynNodeTestFileError(file, run).split('\n')[1],
      `To reproduce it without the mutant, run \`node "--test" "--stack-size=900" "${file}"\` in ${process.cwd()} ` +
        "with NODE_OPTIONS set to `--import tsx --max-old-space-size=100`, without the runner's reporter and hook.",
    );
  });

  it('names a NODE_OPTIONS of one option', () => {
    const run = {
      records: [],
      exitCode: 1,
      stderr: '',
      fileArgs: [file],
      nodeOptions: ['--import tsx'],
    };

    assert.match(
      muirSirynNodeTestFileError(file, run),
      / with NODE_OPTIONS set to `--import tsx`, /,
    );
  });
});
