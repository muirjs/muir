import type { MutantCoverage } from '@stryker-mutator/api/core';
import {
  DryRunStatus,
  TestStatus,
  type DryRunResult,
  type TestResult,
} from '@stryker-mutator/api/test-runner';

import {
  muirSirynNodeTestMergeAsStatic,
  muirSirynNodeTestMergeCoverage,
} from './coverage.ts';
import {
  muirSirynNodeTestFileOutcome,
  type MuirSirynNodeTestFileOutcome,
  type MuirSirynNodeTestFileRun,
} from './file-outcome.ts';
import { muirSirynNodeTestRunInPool } from './pool.ts';
import type { MuirSirynNodeTestRunOptions } from './run-env.ts';

/**
 * Runs `files`, at most `limit` at once, through `runOne`, and gives Stryker's result of the whole run. `afterRun` is
 * told of each file's run and its time, `fileMs`, the time that `muirSirynNodeTestToTestResults` spreads over the
 * file's tests.
 */
export async function muirSirynNodeTestRunFiles(
  files: string[],
  run: MuirSirynNodeTestRunOptions,
  limit: number,
  runOne: (file: string) => Promise<MuirSirynNodeTestFileRun>,
  afterRun?: (
    file: string,
    fileRun: MuirSirynNodeTestFileRun,
    fileMs: number,
  ) => void,
): Promise<DryRunResult> {
  const tests: TestResult[] = [];
  const coverages: (MutantCoverage | undefined)[] = [];
  const ends = (outcome: MuirSirynNodeTestFileOutcome) =>
    'end' in outcome || (!run.disableBail && outcome.failed);
  const outcomes = await muirSirynNodeTestRunInPool(
    files,
    limit,
    async (file) => {
      const started = performance.now();
      const fileRun = await runOne(file);
      const fileMs = performance.now() - started;
      afterRun?.(file, fileRun, fileMs);

      return muirSirynNodeTestFileOutcome(file, fileRun, fileMs, run);
    },
    ends,
  );

  for (const outcome of outcomes) {
    if ('end' in outcome) {
      // With bail disabled, the tests that failed before a later file timed out or errored still kill the mutant.
      const killedBefore =
        !run.dryRun && tests.some((test) => test.status === TestStatus.Failed);

      if (!killedBefore) {
        return outcome.end;
      }

      break;
    }

    tests.push(...outcome.results);
    coverages.push(...outcome.coverages);
  }

  // Mutant runs leave coverageAnalysis unset and so merge coverage too; toMutantRunResult drops it.
  return {
    status: DryRunStatus.Complete,
    tests,
    ...(run.coverageAnalysis !== 'off' && {
      mutantCoverage: (run.coverageAnalysis === 'all'
        ? muirSirynNodeTestMergeAsStatic
        : muirSirynNodeTestMergeCoverage)(coverages),
    }),
  };
}
