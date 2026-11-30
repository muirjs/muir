import { extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  INSTRUMENTER_CONSTANTS,
  type CoverageAnalysis,
} from '@stryker-mutator/api/core';
import type { MutantActivation } from '@stryker-mutator/api/test-runner';

import { muirSirynNodeTestEncodeHookSettings } from './hook-settings.ts';
import {
  muirSirynNodeTestEnvNames,
  muirSirynNodeTestNamesFile,
} from './record.ts';

export type MuirSirynNodeTestRunOptions =
  | {
      readonly dryRun: true;
      readonly disableBail: boolean;
      readonly coverageAnalysis: CoverageAnalysis;
      /** The files Stryker instrumented, which it reprints without a source map: DryRunOptions.files. */
      readonly instrumented?: ReadonlySet<string>;
      readonly activeMutant?: undefined;
      readonly mutantActivation?: undefined;
      readonly hitLimit?: undefined;
      readonly testFilter?: undefined;
    }
  | {
      readonly dryRun: false;
      readonly disableBail: boolean;
      readonly coverageAnalysis?: undefined;
      readonly instrumented?: undefined;
      readonly activeMutant?: string;
      readonly mutantActivation?: MutantActivation;
      // undefined as Stryker's MutantRunOptions give them: no hit limit, every test.
      readonly hitLimit?: number | undefined;
      readonly testFilter?: readonly string[] | undefined;
    };

// .ts from the source, .js from the build.
const hookUrl = pathToFileURL(
  resolve(import.meta.dirname, `hook${extname(import.meta.filename)}`),
).href;

/** What a test file's environment is made from: the runner's own environment, the file, and the run. */
export interface MuirSirynNodeTestRunEnvInput {
  /** The runner's environment; its NODE_OPTIONS gives way to the hook and `nodeOptions`. */
  readonly base: NodeJS.ProcessEnv;
  readonly file: string;
  readonly outDir: string;
  readonly tmpDir: string;
  /** Where the run writes the test filter for the file, as Linux refuses a variable longer than 128 KiB. */
  readonly filterFile: string;
  readonly run: MuirSirynNodeTestRunOptions;
  readonly cacheDir: string | undefined;
  /** The consumer's NODE_OPTIONS, which follow the runner's hook, as `muirSirynNodeTestConsumerNodeOptions` gives them. */
  readonly nodeOptions: readonly string[];
  readonly memoryLimitMB?: number | undefined;
  readonly heldOpenMs?: number | undefined;
  /** Stryker's timeoutMS: how long a mutant run waits for a test result once a file's event loop is empty. */
  readonly stallMs?: number | undefined;
}

export function muirSirynNodeTestRunEnv({
  base,
  file,
  outDir,
  tmpDir,
  filterFile,
  run,
  cacheDir,
  nodeOptions,
  memoryLimitMB,
  heldOpenMs,
  stallMs,
}: MuirSirynNodeTestRunEnvInput): NodeJS.ProcessEnv & { NODE_OPTIONS: string } {
  const runState = new Set([
    // Set when Stryker itself runs under `node --test`; node:test in the test file would then ignore `.only` and
    // write its report to stdout for an outer runner instead of using its reporters.
    'NODE_TEST_CONTEXT',
    INSTRUMENTER_CONSTANTS.ACTIVE_MUTANT_ENV_VARIABLE,
    ...Object.values(muirSirynNodeTestEnvNames),
  ]);
  // At runtime activation the hook activates the mutant once the tests start, so module-level code runs unmutated.
  // Stryker names whole test files in the filter only for a mutant that runs every test, as a static mutant under
  // --testFiles does, yet asks for runtime activation; such a mutant must be active from the start.
  const runtime =
    run.mutantActivation === 'runtime' &&
    !muirSirynNodeTestNamesFile(run.testFilter, file);
  const env: NodeJS.ProcessEnv & { NODE_OPTIONS: string } = {
    ...Object.fromEntries(
      Object.entries(base).filter(([key]) => !runState.has(key)),
    ),
    // The hook comes first, so a copy of this runner under test takes precedence over the runner running it.
    NODE_OPTIONS: [`--import ${JSON.stringify(hookUrl)}`, ...nodeOptions].join(
      ' ',
    ),
    ...muirSirynNodeTestEncodeHookSettings({
      outDir,
      file,
      dryRun: run.dryRun,
      // The hook ends the file's process group once its parent is no longer this process.
      runnerPid: process.pid,
      activeMutant: runtime ? run.activeMutant : undefined,
      hitLimit: run.hitLimit,
      memoryLimitMB,
      heldOpenMs,
      filterFile: run.testFilter ? filterFile : undefined,
      // The dry run must run every test to collect each one's coverage.
      bail: !run.dryRun && !run.disableBail,
      stallMs: run.dryRun ? undefined : stallMs,
    }),
    // os.tmpdir() reads TMPDIR first on POSIX and TEMP first on Windows, then TMP.
    TMPDIR: tmpDir,
    TEMP: tmpDir,
    TMP: tmpDir,
  };

  if (env['NODE_COMPILE_CACHE'] === undefined && cacheDir !== undefined) {
    env['NODE_COMPILE_CACHE'] = cacheDir;
  }

  if (run.activeMutant !== undefined && !runtime) {
    env[INSTRUMENTER_CONSTANTS.ACTIVE_MUTANT_ENV_VARIABLE] = run.activeMutant;
  }

  return env;
}
