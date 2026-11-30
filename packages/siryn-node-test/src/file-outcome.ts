import type { MutantCoverage } from '@stryker-mutator/api/core';
import {
  determineHitLimitReached,
  DryRunStatus,
  TestStatus,
  type DryRunResult,
  type TestResult,
} from '@stryker-mutator/api/test-runner';

import { muirSirynNodeTestOverlapCoverage } from './coverage.ts';
import { muirSirynNodeTestStderrTailBytes } from './process-end.ts';
import {
  muirSirynNodeTestOutsideMs,
  muirSirynNodeTestTestId,
  type MuirSirynNodeTestProcessRecord,
  type MuirSirynNodeTestRecordedTest,
} from './record.ts';
import type { MuirSirynNodeTestRunOptions } from './run-env.ts';

/** What a file run leaves: its process records, how its process ended, and how to run it again. */
export interface MuirSirynNodeTestFileRun {
  readonly records: readonly MuirSirynNodeTestProcessRecord[];
  readonly exitCode: number | null;
  readonly stderr: string;
  /** node's arguments after the runner's reporter: muirSirynNodeTest.nodeArgs and the test file. */
  readonly fileArgs: readonly string[];
  /** The consumer's NODE_OPTIONS that the test file ran with, as `muirSirynNodeTestConsumerNodeOptions` gives them. */
  readonly nodeOptions: readonly string[];
  readonly unreadable?: string;
  /** The deadline's reason, set when the deadline of a mutant run ended the file's process while it ran. */
  readonly killedByDeadline?: string;
}

/** A file run's end of the whole run, or its tests' results and coverage. */
export type MuirSirynNodeTestFileOutcome =
  | { readonly end: DryRunResult }
  | {
      readonly results: readonly TestResult[];
      readonly coverages: readonly (MutantCoverage | undefined)[];
      readonly failed: boolean;
    };

/**
 * A test's name leaves out the test file, which its id starts with, as Stryker's runners name tests after their suites
 * only.
 *
 * Each test's time includes the time the file's run, `fileMs`, spent outside its outermost tests, whose time includes
 * their subtests': running any test of the file runs the file's whole process. Stryker's mutant timeout scales with
 * the summed time of the tests it runs, so it then scales with the processes it starts, which Stryker's other workers
 * slow down as well. It counts a file's start-up once per covering test; `mutantRun` ends a run once each file's
 * start-up has been counted once, and Stryker's timer stays as the backstop.
 *
 * A test keeps its start position only when `positioned`: Stryker diffs each test's span in the test file's source, so a
 * position in a reprinted, instrumented copy would cut out the wrong span.
 */
export function muirSirynNodeTestToTestResults(
  testFile: string,
  recorded: MuirSirynNodeTestRecordedTest[],
  fileMs: number,
  positioned = true,
): TestResult[] {
  const prefix = muirSirynNodeTestTestId(testFile, '');
  const outside = muirSirynNodeTestOutsideMs(recorded, fileMs);

  return recorded.map((test) => {
    const base = {
      id: test.id,
      name: test.id.slice(prefix.length),
      fileName: testFile,
      timeSpentMs: Math.round(test.timeSpentMs + outside),
      ...(positioned &&
        test.startPosition && { startPosition: test.startPosition }),
    };

    if (test.status === 'failed') {
      return {
        ...base,
        status: TestStatus.Failed,
        failureMessage: test.failureMessage ?? 'Test failed',
      };
    }

    return {
      ...base,
      status:
        test.status === 'passed' ? TestStatus.Success : TestStatus.Skipped,
    };
  });
}

export function muirSirynNodeTestNodeCommand(args: readonly string[]): string {
  return ['node', ...args.map((arg) => `"${arg}"`)].join(' ');
}

/**
 * Reports a test file that failed outside its tests as Stryker's tap runner does: command, diagnostics, and the tail of
 * stderr that `processEnd` keeps.
 */
export function muirSirynNodeTestFileError(
  testFile: string,
  {
    records,
    exitCode,
    stderr,
    fileArgs,
    nodeOptions,
  }: MuirSirynNodeTestFileRun,
): string {
  const diagnostics = records.flatMap((record) => record.diagnostics ?? []);
  const heldOpen = records.flatMap((record) => record.heldOpen ?? []);
  const output = stderr.trim();
  const withNodeOptions =
    nodeOptions.length > 0
      ? ` with NODE_OPTIONS set to \`${nodeOptions.join(' ')}\``
      : '';

  return [
    `Error running file "${testFile}": node exited with code ${String(exitCode)} outside any test.`,
    `To reproduce it without the mutant, run \`${muirSirynNodeTestNodeCommand(['--test', ...fileArgs])}\` in ` +
      `${process.cwd()}${withNodeOptions}, without the runner's reporter and hook.`,
    ...(heldOpen.length > 0
      ? [
          `It stayed alive after its tests, held open by ${heldOpen.join(', ')}, until the runner ended it; node:test ` +
            'reports an error raised after a test ended only when its process ends by itself.',
        ]
      : []),
    ...(diagnostics.length > 0 ? ['Diagnostics:', ...diagnostics] : []),
    ...(output
      ? [
          `Stderr, at most its last ${muirSirynNodeTestStderrTailBytes / 1024} KiB:`,
          output,
        ]
      : []),
  ].join('\n');
}

function errorEnd(errorMessage: string): MuirSirynNodeTestFileOutcome {
  return { end: { status: DryRunStatus.Error, errorMessage } };
}

function dryRunErrorElseTimeout(
  run: MuirSirynNodeTestRunOptions,
  errorMessage: string,
  reason: string,
): MuirSirynNodeTestFileOutcome {
  return run.dryRun
    ? errorEnd(errorMessage)
    : { end: { status: DryRunStatus.Timeout, reason } };
}

export function muirSirynNodeTestFileOutcome(
  file: string,
  fileRun: MuirSirynNodeTestFileRun,
  fileMs: number,
  run: MuirSirynNodeTestRunOptions,
): MuirSirynNodeTestFileOutcome {
  const { records, exitCode, unreadable } = fileRun;

  if (fileRun.killedByDeadline !== undefined) {
    return {
      end: { status: DryRunStatus.Timeout, reason: fileRun.killedByDeadline },
    };
  }

  const memoryLimitReached = records.find(
    (record) => record.memoryLimitReached,
  )?.memoryLimitReached;

  if (memoryLimitReached) {
    const { rssMB, limitMB } = memoryLimitReached;
    const errorMessage =
      `A process of "${file}" held ${rssMB} MB in the dry run, more than muirSirynNodeTest.maxMemoryMB (${limitMB} MB), so ` +
      "its mutant runs would time out. Raise muirSirynNodeTest.maxMemoryMB, or leave it out to derive each file's limit from " +
      'the dry run.';

    return dryRunErrorElseTimeout(
      run,
      errorMessage,
      `Memory limit reached (${rssMB}/${limitMB} MB)`,
    );
  }

  if (unreadable !== undefined) {
    return errorEnd(`Unreadable test results for "${file}": ${unreadable}`);
  }

  const main = records.find((record) => record.main);
  const stalledMs = main?.stalledMs;

  if (stalledMs !== undefined) {
    return {
      end: {
        status: DryRunStatus.Timeout,
        reason: `A test was still pending ${stalledMs} ms after its file's event loop emptied (Stryker's timeoutMS)`,
      },
    };
  }

  for (const record of records) {
    const timeout = determineHitLimitReached(record.hitCount, run.hitLimit);

    if (timeout) {
      return { end: timeout };
    }
  }

  const results = muirSirynNodeTestToTestResults(
    file,
    records.flatMap((record) => record.tests),
    fileMs,
    !run.instrumented?.has(file),
  );
  const failed = results.some((result) => result.status === TestStatus.Failed);

  // Like Stryker's own runners, a failure that no test explains is an error, not a killed mutant.
  if (exitCode !== 0 && !failed) {
    return errorEnd(muirSirynNodeTestFileError(file, fileRun));
  }

  if (!main) {
    return errorEnd(
      `Missing test results for "${file}": its process ended without writing them. Either the Stryker hook ` +
        'did not run in it, it left without running exit listeners (process.reallyExit, process.abort), or it ran ' +
        'under the permission model without write access to the temporary directory.',
    );
  }

  // The hook ended a file that something its tests opened kept alive, which `node --test` would wait for forever: in
  // the dry run an error to fix, and in a mutant run a timeout, which the runner's deadline or Stryker's own timer
  // reports first unless the file's tests take most of the budget.
  if (!failed && main.heldOpen) {
    const heldBy = main.heldOpen.join(', ');
    const errorMessage =
      `Test file "${file}" stayed alive after its tests and root after hooks ended, held open by ${heldBy}, so ` +
      'node --test would not end either. Close what its tests open in an after hook, or pass --test-force-exit in ' +
      'muirSirynNodeTest.nodeArgs, as for node --test (NODE_OPTIONS does not allow it); node:test then loses errors ' +
      'raised after the tests and root after hooks end.';

    return dryRunErrorElseTimeout(
      run,
      errorMessage,
      `Test file "${file}" stayed alive, held open by ${heldBy}`,
    );
  }

  // Stryker treats a test runner that exits during a run as crashed, whatever its exit code, and so do its runners
  // that run the tests in their own process; the tests that node:test did not report are unknown.
  if (!failed && main.unfinished) {
    return errorEnd(
      `Unfinished test results for "${file}": its process exited before node:test reported every test, as when ` +
        'a test calls process.exit().',
    );
  }

  return {
    results,
    coverages: records.map((record) =>
      muirSirynNodeTestOverlapCoverage(record, main.testSpans),
    ),
    failed,
  };
}
