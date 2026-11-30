import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type {
  CoverageAnalysis,
  MutantCoverage,
} from '@stryker-mutator/api/core';
import type { Logger } from '@stryker-mutator/api/logging';

import { muirTestEach } from '@muirjs/madrox-node-test';
import { muirTestFor } from '@muirjs/madrox-node-test';
import type {
  MuirSirynNodeTestProcessRecord,
  MuirSirynNodeTestRecordedTest,
} from '../../src/record.ts';
import {
  dryRun,
  logger,
  mutantRunOptions,
  strykerOptions,
} from '../runner.fixtures.ts';
import { MuirSirynNodeTestTestRunner } from '../../src/runner.ts';

const file = join('/repo', 'a.test.mjs');

describe('MuirSirynNodeTestTestRunner options', () => {
  const runner = (muirSirynNodeTest: unknown) =>
    new MuirSirynNodeTestTestRunner(
      { ...strykerOptions(), muirSirynNodeTest },
      logger(),
    );
  /** What the runner's constructor throws for `muirSirynNodeTest`, or undefined when it takes them. */
  const refusal = (muirSirynNodeTest: unknown): unknown => {
    try {
      runner(muirSirynNodeTest);

      return undefined;
    } catch (error) {
      return error;
    }
  };

  it("takes Stryker's two constructor parameters only", () => {
    assert.equal(MuirSirynNodeTestTestRunner.length, 2);
  });

  muirTestEach([
    ['no options', undefined],
    ['empty options', {}],
    [
      'every option',
      {
        testFiles: ['a.test.ts'],
        nodeArgs: ['--enable-source-maps'],
        maxMemoryMB: 512,
      },
    ],
  ])('takes %s', (_title, options) => {
    assert.equal(refusal(options), undefined);
  });

  muirTestFor([null, [], 'options'])(
    'refuses %j, which is no options object',
    (options) => {
      assert.throws(() => runner(options), {
        message: 'not valid muirSirynNodeTest options',
      });
    },
  );

  muirTestEach([
    [{ testFiles: 'a.test.ts' }, 'testFiles'],
    [{ testFiles: [1] }, 'testFiles'],
    [{ nodeArgs: '--enable-source-maps' }, 'nodeArgs'],
    [{ nodeArgs: [null] }, 'nodeArgs'],
    [{ maxMemoryMB: '512' }, 'maxMemoryMB'],
  ])('refuses %j, naming %s', (options, field) => {
    assert.throws(() => runner(options), {
      message: `not valid muirSirynNodeTest options: ${field}`,
    });
  });
});

describe('MuirSirynNodeTestTestRunner dry run coverage', () => {
  /** A runner whose test file reports `record` without running. */
  class RecordingRunner extends MuirSirynNodeTestTestRunner {
    readonly #record: MuirSirynNodeTestProcessRecord;

    constructor(
      record: MuirSirynNodeTestProcessRecord,
      log: Logger,
      muirSirynNodeTest: {
        readonly nodeArgs?: readonly string[];
        readonly testFiles?: readonly string[];
      } = {},
    ) {
      super(
        strykerOptions({
          muirSirynNodeTest: {
            maxMemoryMB: 512,
            nodeArgs: [],
            ...muirSirynNodeTest,
          },
        }),
        log,
      );
      this.#record = record;
    }

    override runFile() {
      return Promise.resolve({
        records: [this.#record],
        exitCode: 0,
        stderr: '',
        fileArgs: [],
        nodeOptions: [],
      });
    }
  }

  const test = `${file} > passes`;
  const dryRunWarnings = async (
    coverageAnalysis: CoverageAnalysis,
    mutantCoverage: MutantCoverage,
    status: MuirSirynNodeTestRecordedTest['status'] = 'passed',
    others: readonly MuirSirynNodeTestRecordedTest[] = [],
  ) => {
    const warnings: string[] = [];
    const tests = [{ id: test, status, timeSpentMs: 1 }, ...others];
    const record: MuirSirynNodeTestProcessRecord = {
      main: true,
      tests,
      mutantCoverage,
    };

    await new RecordingRunner(record, logger({ warnings })).dryRun({
      ...dryRun,
      coverageAnalysis,
      testFiles: [file],
    });

    return warnings;
  };

  muirTestFor<CoverageAnalysis>(['perTest', 'all'])(
    'warns once, naming the likely causes, when the tests reach no instrumented code with coverage analysis %s',
    async (coverageAnalysis) => {
      const warnings = await dryRunWarnings(coverageAnalysis, {
        static: {},
        perTest: { [test]: {} },
      });
      const [warning = ''] = warnings;

      assert.equal(warnings.length, 1);
      assert.match(warning, /NoCoverage/);
      assert.match(warning, /dist\//);
      assert.match(warning, /sandbox/);
    },
  );

  it('warns when the tests reach no instrumented code and only some of them are skipped', async () => {
    const passes: MuirSirynNodeTestRecordedTest = {
      id: `${file} > also passes`,
      status: 'passed',
      timeSpentMs: 1,
    };

    assert.equal(
      (
        await dryRunWarnings(
          'perTest',
          { static: {}, perTest: {} },
          'skipped',
          [passes],
        )
      ).length,
      1,
    );
  });

  muirTestEach<
    [
      string,
      CoverageAnalysis,
      MutantCoverage,
      MuirSirynNodeTestRecordedTest['status'],
    ]
  >([
    ['a static hit', 'perTest', { static: { 1: 1 }, perTest: {} }, 'passed'],
    [
      'a hit in a test',
      'perTest',
      { static: {}, perTest: { [test]: { 1: 1 } } },
      'passed',
    ],
    [
      'a hit with coverage analysis all',
      'all',
      { static: {}, perTest: { [test]: { 1: 1 } } },
      'passed',
    ],
    ['coverage analysis off', 'off', { static: {}, perTest: {} }, 'passed'],
    ['only skipped tests', 'perTest', { static: {}, perTest: {} }, 'skipped'],
  ])(
    'does not warn about coverage with %s',
    async (_title, coverageAnalysis, mutantCoverage, status) => {
      assert.deepEqual(
        await dryRunWarnings(coverageAnalysis, mutantCoverage, status),
        [],
      );
    },
  );

  muirTestEach([
    [
      'one reporter',
      ['--test-reporter=tap', '--enable-source-maps'],
      '--test-reporter=tap',
    ],
    [
      'a destination with its value',
      ['--test-reporter-destination', 'stdout'],
      '--test-reporter-destination stdout',
    ],
  ])(
    'warns once about %s it leaves out of nodeArgs, naming it',
    async (_title, nodeArgs, named) => {
      const warnings: string[] = [];
      const record: MuirSirynNodeTestProcessRecord = {
        main: true,
        tests: [{ id: test, status: 'passed', timeSpentMs: 1 }],
        mutantCoverage: { static: {}, perTest: { [test]: { 1: 1 } } },
      };

      const runner = new RecordingRunner(record, logger({ warnings }), {
        nodeArgs,
      });

      await runner.dryRun({ ...dryRun, testFiles: [file] });
      await runner.mutantRun(mutantRunOptions({ testFilter: [test] }));

      assert.deepEqual(
        warnings.filter((warning) => warning.startsWith('Left out')),
        [
          `Left out \`${named}\` of muirSirynNodeTest.nodeArgs, because the runner uses its own node:test reporter.`,
        ],
      );
    },
  );

  it('warns once when no dry run left a list of the mutants it reached outside every test', async () => {
    const warnings: string[] = [];
    const record: MuirSirynNodeTestProcessRecord = {
      main: true,
      tests: [{ id: test, status: 'passed', timeSpentMs: 1 }],
    };
    const runner = new RecordingRunner(record, logger({ warnings }), {
      testFiles: ['never-dry-run/*.test.mjs'],
    });

    await runner.mutantRun(mutantRunOptions({ testFilter: [test] }));
    await runner.mutantRun(mutantRunOptions({ testFilter: [test] }));

    assert.deepEqual(
      warnings.filter((warning) => warning.includes('outside every test')),
      [
        'The dry run left no list of the mutants it reached outside every test, so each mutant is active only as ' +
          'Stryker asks, and a mutant that only module-level code reaches may survive.',
      ],
    );
  });

  it('reads the list of the mutants reached outside every test that an earlier dry run left, without a warning', async () => {
    const warnings: string[] = [];
    const record: MuirSirynNodeTestProcessRecord = {
      main: true,
      tests: [{ id: test, status: 'passed', timeSpentMs: 1 }],
      mutantCoverage: { static: { 1: 1 }, perTest: {} },
    };

    await new RecordingRunner(record, logger()).dryRun({
      ...dryRun,
      testFiles: [file],
    });
    await new RecordingRunner(record, logger({ warnings })).mutantRun(
      mutantRunOptions({ testFilter: [test] }),
    );

    assert.deepEqual(
      warnings.filter((warning) => warning.includes('outside every test')),
      [],
    );
  });
});
