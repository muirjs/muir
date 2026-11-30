import { spawn } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { glob } from 'node:fs/promises';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { MutantCoverage, StrykerOptions } from '@stryker-mutator/api/core';
import type { Logger } from '@stryker-mutator/api/logging';
import {
  commonTokens,
  declareClassPlugin,
  PluginKind,
  tokens,
} from '@stryker-mutator/api/plugin';
import {
  DryRunStatus,
  TestStatus,
  toMutantRunResult,
  type DryRunOptions,
  type DryRunResult,
  type MutantRunOptions,
  type MutantRunResult,
  type TestResult,
  type TestRunner,
  type TestRunnerCapabilities,
} from '@stryker-mutator/api/test-runner';

import { muirSirynNodeTestTestRunnerConcurrency } from './concurrency.ts';
import {
  muirSirynNodeTestMergeAsStatic,
  muirSirynNodeTestMergeCoverage,
  muirSirynNodeTestOutsideTests,
} from './coverage.ts';
import {
  muirSirynNodeTestDirPrefix,
  muirSirynNodeTestRemoveDir,
  muirSirynNodeTestRemoveLeftDirs,
} from './dirs.ts';
import {
  muirSirynNodeTestDryRunDir,
  muirSirynNodeTestDryRunStore,
  muirSirynNodeTestOwnDryRun,
  muirSirynNodeTestStoredStrings,
  type MuirSirynNodeTestDryRunStore,
  type MuirSirynNodeTestStoredStringsKind,
} from './dry-run-store.ts';
import {
  muirSirynNodeTestFileOutcome,
  muirSirynNodeTestNodeCommand,
  type MuirSirynNodeTestFileOutcome,
  type MuirSirynNodeTestFileRun,
} from './file-outcome.ts';
import {
  muirSirynNodeTestMemoryLimits,
  type MuirSirynNodeTestMemoryLimits,
} from './memory-limits.ts';
import {
  muirSirynNodeTestConsumerNodeOptions,
  muirSirynNodeTestReporterArgs,
  muirSirynNodeTestWithoutReporters,
} from './node-options.ts';
import {
  muirSirynNodeTestNodeRange,
  muirSirynNodeTestOptionDefaults,
  muirSirynNodeTestParseOptions,
  muirSirynNodeTestSupportsNode,
} from './options.ts';
import { muirSirynNodeTestRunInPool } from './pool.ts';
import {
  muirSirynNodeTestGroupOptions,
  muirSirynNodeTestProcessEnd,
} from './process-end.ts';
import {
  muirSirynNodeTestIsRecordName,
  muirSirynNodeTestParseRecord,
} from './record.ts';
import {
  muirSirynNodeTestRunEnv,
  type MuirSirynNodeTestRunOptions,
} from './run-env.ts';
import schema from './schema/node-test-runner-options.json' with { type: 'json' };
import {
  muirSirynNodeTestStartUpOf,
  muirSirynNodeTestStartUps,
  type MuirSirynNodeTestStartUps,
} from './start-up.ts';
import {
  muirSirynNodeTestFilesFor,
  muirSirynNodeTestFilterWithin,
} from './test-filter.ts';
import {
  muirSirynNodeTestCopySandbox,
  muirSirynNodeTestRebase,
  muirSirynNodeTestRebaseRecord,
  muirSirynNodeTestRemoveCopy,
  type MuirSirynNodeTestSandboxCopy,
} from './worker-copy.ts';

/** A mutant run's deadline, which ends a file's process once `signal` aborts, as a timeout for `reason`. */
interface MuirSirynNodeTestDeadline {
  readonly signal: AbortSignal;
  readonly reason: string;
}

// .ts from the source, .js from the build.
const reporterUrl = pathToFileURL(
  resolve(import.meta.dirname, `reporter${extname(import.meta.filename)}`),
).href;

const dryRunOwner = muirSirynNodeTestOwnDryRun();

function hasHits({ static: hits, perTest }: MutantCoverage): boolean {
  return [hits, ...Object.values(perTest)].some(
    (ofTest) => Object.keys(ofTest).length > 0,
  );
}

const shortenedHeldOpen = new WeakMap<MuirSirynNodeTestTestRunner, number>();

/** Shortens the time a test file of `runner` may stay alive after its tests to `ms`, for the runner's own tests. */
export function muirSirynNodeTestShortenHeldOpen(
  runner: MuirSirynNodeTestTestRunner,
  ms: number,
): void {
  shortenedHeldOpen.set(runner, ms);
}

/** The Stryker options the runner reads, of all that Stryker passes it. */
type RunnerStrykerOptions = Pick<
  StrykerOptions,
  | 'allowEmpty'
  | 'checkers'
  | 'concurrency'
  | 'inPlace'
  | 'testFiles'
  | 'timeoutFactor'
  | 'timeoutMS'
> & {
  readonly muirSirynNodeTest?: unknown;
};

export class MuirSirynNodeTestTestRunner implements TestRunner {
  static inject = tokens(commonTokens.options, commonTokens.logger);

  #testFiles: string[] = [];
  /**
   * The test files the dry run ran, which every runner's mutant runs run. Stryker gives the dry run sandbox copies of
   * its --testFiles, which an absolute pattern of `#patterns` finds outside the sandbox.
   */
  #dryRunFiles?: string[] | undefined;
  /** Under which the dry-run store keeps what the dry run ran and reached, apart from other projects or patterns. */
  readonly #dryRunKey: string;
  /**
   * Every process compiles the hook and its imports; Node's compile cache makes that a one-time cost per runner.
   * The directory is this runner's own, because the cache keeps an entry for every file a process loads, including
   * the throwaway fixtures of the tests, and Node's default directory would grow with every run.
   */
  #cacheDir?: string;
  /** Stryker's pool disposes a runner whose init has not settled yet, so dispose waits for it. */
  #initialized?: Promise<void>;
  readonly #workerCopy: boolean;
  /** The sandbox and this runner's copy of it, in which its test files run, under experimentalWorkerCopy. */
  #copy?: MuirSirynNodeTestSandboxCopy & { readonly sandbox: string };
  readonly #patterns: string[];
  readonly #nodeArgs: string[];
  readonly #reporterArgs: string[];
  #mutantsOutsideTests?: ReadonlySet<string>;
  readonly #dryRunConcurrency: number;
  readonly #dryRunStore: MuirSirynNodeTestDryRunStore;
  readonly #memoryLimits: MuirSirynNodeTestMemoryLimits;
  readonly #startUps: MuirSirynNodeTestStartUps;
  readonly #allowEmpty: boolean;
  readonly #stallMs: number;
  readonly #log: Logger;

  constructor(options: RunnerStrykerOptions, log: Logger) {
    const muirSirynNodeTest = muirSirynNodeTestParseOptions(
      options.muirSirynNodeTest,
    );
    const patterns =
      muirSirynNodeTest.testFiles ??
      muirSirynNodeTestOptionDefaults.testFiles.default;
    // Only the dry run gets Stryker's --testFiles; the mutant runs of other workers must find those files too.
    this.#patterns = [...patterns, ...options.testFiles];
    this.#dryRunKey = JSON.stringify([process.cwd(), ...this.#patterns]);
    const nodeArgs =
      muirSirynNodeTest.nodeArgs ??
      muirSirynNodeTestOptionDefaults.nodeArgs.default;
    this.#nodeArgs = muirSirynNodeTestWithoutReporters(nodeArgs);
    this.#reporterArgs = muirSirynNodeTestReporterArgs(nodeArgs);
    this.#dryRunConcurrency = muirSirynNodeTestTestRunnerConcurrency(
      options.concurrency,
      options.checkers.length > 0,
      availableParallelism(),
    );
    this.#dryRunStore = muirSirynNodeTestDryRunStore(
      muirSirynNodeTestDryRunDir(dryRunOwner),
    );
    this.#memoryLimits = muirSirynNodeTestMemoryLimits(
      muirSirynNodeTest.maxMemoryMB,
      this.#dryRunStore,
      log,
    );
    this.#startUps = muirSirynNodeTestStartUps(
      this.#dryRunStore,
      options.timeoutFactor,
      log,
    );
    this.#allowEmpty = options.allowEmpty;
    this.#stallMs = options.timeoutMS;
    this.#workerCopy = muirSirynNodeTest.experimentalWorkerCopy ?? false;
    this.#log = log;

    if (this.#workerCopy && options.inPlace) {
      throw new Error(
        'muirSirynNodeTest.experimentalWorkerCopy cannot run with inPlace, where each worker would copy the project itself.',
      );
    }
  }

  capabilities(): TestRunnerCapabilities {
    return { reloadEnvironment: true };
  }

  init(): Promise<void> {
    this.#initialized = this.#init();

    return this.#initialized;
  }

  async #init(): Promise<void> {
    const { node } = process.versions;

    if (!muirSirynNodeTestSupportsNode(node)) {
      throw new Error(
        `The muir-siryn-node-test test runner needs Node.js ${muirSirynNodeTestNodeRange}, and this is Node.js ${node}.`,
      );
    }

    // glob gives a file once per spelling, relative for a relative pattern and absolute for an absolute one.
    const files: string[] = [];

    for await (const file of glob(this.#patterns, {
      exclude: (name) => name === 'node_modules',
    })) {
      files.push(resolve(file));
    }

    this.#testFiles = [...new Set(files)].sort();

    if (this.#testFiles.length === 0) {
      const message = `No test files match ${JSON.stringify(this.#patterns)}`;

      if (!this.#allowEmpty) {
        throw new Error(message);
      }

      this.#log.warn(`${message}; running none, as allowEmpty is set.`);
    }

    muirSirynNodeTestRemoveLeftDirs(tmpdir());

    if (process.env['NODE_COMPILE_CACHE'] === undefined) {
      this.#cacheDir = mkdtempSync(
        join(tmpdir(), muirSirynNodeTestDirPrefix('cache', process.pid)),
      );
    }

    if (this.#workerCopy) {
      const sandbox = process.cwd();
      muirSirynNodeTestRemoveLeftDirs(dirname(sandbox));
      const started = performance.now();
      this.#copy = {
        sandbox,
        ...muirSirynNodeTestCopySandbox(sandbox, process.pid),
      };
      this.#log.debug(
        `Copied the sandbox to ${this.#copy.dir} in ${Math.round(performance.now() - started)} ms (experimentalWorkerCopy)`,
      );
    }
  }

  async dispose(): Promise<void> {
    await Promise.allSettled([this.#initialized]);
    // At once, as Stryker gives dispose 2 s and each removal may retry for that long.
    await Promise.all([
      this.#cacheDir === undefined
        ? undefined
        : muirSirynNodeTestRemoveDir(this.#cacheDir, this.#log),
      this.#copy && muirSirynNodeTestRemoveCopy(this.#copy, this.#log),
    ]);
  }

  async dryRun(options: DryRunOptions): Promise<DryRunResult> {
    const files = options.testFiles?.length
      ? options.testFiles.map((file) => resolve(file))
      : this.#testFiles;
    const run = {
      dryRun: true,
      disableBail: options.disableBail,
      coverageAnalysis: options.coverageAnalysis,
      instrumented: new Set(options.files?.map((file) => resolve(file))),
    } satisfies MuirSirynNodeTestRunOptions;
    const memoryLimitMB = this.#memoryLimits.forDryRun();

    // Only the dry run warns, so a run with several workers warns once.
    if (this.#reporterArgs.length > 0) {
      this.#log.warn(
        `Left out \`${this.#reporterArgs.join(' ')}\` of muirSirynNodeTest.nodeArgs, because the ` +
          'runner uses its own node:test reporter.',
      );
    }

    this.#dryRunStore.start();
    this.#dryRunStore.write(this.#dryRunKey, 'files', JSON.stringify(files));
    this.#dryRunFiles = files;
    const mutantsOutsideTests: string[][] = [];

    // The dry run runs as many files at once as Stryker later runs test runners for the mutants, so the test times it
    // reports, which size each mutant's timeout, include the slowdown of processes competing for the cores.
    const result = await this.#run(
      files,
      run,
      this.#dryRunConcurrency,
      (file) => this.runFile(file, run, memoryLimitMB),
      // The same fileMs as every test's time, so the start-up a mutant run's deadline takes off is never more than the
      // time Stryker's timeout counted for it.
      (file, fileRun, fileMs) => {
        mutantsOutsideTests.push(
          muirSirynNodeTestOutsideTests(fileRun.records),
        );
        this.#memoryLimits.record(file, fileRun.records);
        this.#startUps.record(
          file,
          muirSirynNodeTestStartUpOf(
            fileRun.records.flatMap((record) => record.tests),
            fileMs,
          ),
        );
      },
    );
    this.#mutantsOutsideTests = new Set(mutantsOutsideTests.flat());
    this.#dryRunStore.write(
      this.#dryRunKey,
      'outside-tests',
      JSON.stringify([...this.#mutantsOutsideTests]),
    );

    if (
      result.status === DryRunStatus.Complete &&
      result.mutantCoverage &&
      !hasHits(result.mutantCoverage) &&
      result.tests.some((test) => test.status !== TestStatus.Skipped)
    ) {
      this.#log.warn(
        "The dry run's tests reached no mutated code, so Stryker will report every mutant as NoCoverage. Likely " +
          'causes: the tests import built code, such as dist/, instead of the source files Stryker mutates, or the ' +
          "code under test lies outside Stryker's sandbox.",
      );
    }

    return result;
  }

  #stored(kind: MuirSirynNodeTestStoredStringsKind): string[] | undefined {
    return muirSirynNodeTestStoredStrings(
      this.#dryRunKey,
      kind,
      this.#dryRunStore.read(this.#dryRunKey, kind),
    );
  }

  #outsideTests(): ReadonlySet<string> {
    if (!this.#mutantsOutsideTests) {
      const stored = this.#stored('outside-tests');

      if (stored === undefined) {
        this.#log.warn(
          'The dry run left no list of the mutants it reached outside every test, so each mutant is active only as ' +
            'Stryker asks, and a mutant that only module-level code reaches may survive.',
        );
      }

      this.#mutantsOutsideTests = new Set(stored);
    }

    return this.#mutantsOutsideTests;
  }

  async mutantRun(options: MutantRunOptions): Promise<MutantRunResult> {
    const started = performance.now();
    this.#dryRunFiles ??= this.#stored('files');
    const outsideTests = this.#outsideTests();
    const files = muirSirynNodeTestFilesFor(
      this.#dryRunFiles ?? this.#testFiles,
      options.testFilter,
    );
    // Stryker's own timer stays as the backstop, and a Timeout the runner reports keeps Stryker's worker.
    const deadlineMs = Math.ceil(
      this.#startUps.deadline(files, options.testFilter, options.timeout),
    );
    const deadline = {
      signal: AbortSignal.timeout(deadlineMs),
      reason:
        `Passed the runner's deadline of ${deadlineMs} ms, which counts each test file's start-up once ` +
        `(Stryker's timeout: ${Math.round(options.timeout)} ms)`,
    };
    const run = {
      dryRun: false,
      disableBail: options.disableBail,
      activeMutant: options.activeMutant.id,
      mutantActivation: outsideTests.has(options.activeMutant.id)
        ? 'static'
        : options.mutantActivation,
      hitLimit: options.hitLimit,
      testFilter: options.testFilter,
    } satisfies MuirSirynNodeTestRunOptions;
    const result = await this.#run(files, run, 1, (file) =>
      this.runFile(file, run, this.#memoryLimits.forMutantRun(file), deadline),
    );
    const mutantResult = toMutantRunResult(result);

    // toMutantRunResult sums the test times, which count each file's time outside its tests once per test. A mutant
    // run runs one file at a time, so its own time is the time of the file runs it made, each its process with the
    // setup and removal of its run directory.
    return 'duration' in mutantResult
      ? { ...mutantResult, duration: Math.round(performance.now() - started) }
      : mutantResult;
  }

  async #run(
    files: string[],
    run: MuirSirynNodeTestRunOptions,
    limit: number,
    runOne: (file: string) => Promise<MuirSirynNodeTestFileRun>,
    /** Told of each file's run and its time, `fileMs`, the time that `muirSirynNodeTestToTestResults` spreads over the file's tests. */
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
          !run.dryRun &&
          tests.some((test) => test.status === TestStatus.Failed);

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

  /** Ends the file's process, and what processEnd ends with it, once `deadline` aborts, also when it already has. */
  async runFile(
    file: string,
    run: MuirSirynNodeTestRunOptions,
    memoryLimitMB?: number,
    deadline?: MuirSirynNodeTestDeadline,
  ): Promise<MuirSirynNodeTestFileRun> {
    const runDir = mkdtempSync(
      join(tmpdir(), muirSirynNodeTestDirPrefix('run', process.pid)),
    );
    const outDir = join(runDir, 'out');
    const tmpDir = join(runDir, 'tmp');

    try {
      mkdirSync(outDir);
      mkdirSync(tmpDir);
      const nodeOptions = muirSirynNodeTestConsumerNodeOptions(process.env);
      const copy = this.#copy;
      const runAs = copy
        ? muirSirynNodeTestRebase(file, copy.sandbox, copy.dir)
        : file;
      const runFor: MuirSirynNodeTestRunOptions =
        copy && !run.dryRun
          ? {
              ...run,
              testFilter: run.testFilter?.map((id) =>
                muirSirynNodeTestRebase(id, copy.sandbox, copy.dir),
              ),
            }
          : run;
      const filterFile = join(runDir, 'filter.json');

      if (runFor.testFilter) {
        writeFileSync(
          filterFile,
          JSON.stringify(
            muirSirynNodeTestFilterWithin(runFor.testFilter, runAs),
          ),
        );
      }

      const env = muirSirynNodeTestRunEnv({
        base: process.env,
        file: runAs,
        outDir,
        tmpDir,
        filterFile,
        run: runFor,
        cacheDir: this.#cacheDir,
        nodeOptions,
        memoryLimitMB,
        heldOpenMs: shortenedHeldOpen.get(this),
        stallMs: this.#stallMs,
      });
      const fileArgs = [...this.#nodeArgs, file];
      const args = [`--test-reporter=${reporterUrl}`, ...this.#nodeArgs, runAs];
      const cwd = copy?.dir ?? process.cwd();

      if (this.#log.isDebugEnabled()) {
        this.#log.debug(
          `Running: \`${muirSirynNodeTestNodeCommand(args)}\` in ${cwd}`,
        );
      }

      const child = spawn(process.execPath, args, {
        cwd,
        env,
        // stdin an open pipe that never ends, as node --test gives each test file: on an ended stdin, a test that hands
        // process.stdin to a subprocess can wait forever.
        stdio: ['pipe', 'ignore', 'pipe'],
        ...muirSirynNodeTestGroupOptions(process.platform),
      });
      let killedByDeadline: string | undefined;
      let exited = false;
      child.once('exit', () => {
        exited = true;
      });
      const end = () => {
        // A process that already exited is settling, which the deadline cannot make longer.
        if (!exited) {
          killedByDeadline = deadline?.reason;
          child.kill('SIGKILL');
        }
      };

      if (deadline?.signal.aborted) {
        end();
      }

      deadline?.signal.addEventListener('abort', end);
      const { exitCode, stderr } = await muirSirynNodeTestProcessEnd(
        child,
        process.platform,
      ).finally(() => {
        deadline?.signal.removeEventListener('abort', end);
      });
      let unreadable: string | undefined;
      const records = readdirSync(outDir)
        .filter(muirSirynNodeTestIsRecordName)
        .flatMap((name) => {
          try {
            const record = muirSirynNodeTestParseRecord(
              readFileSync(join(outDir, name), 'utf8'),
            );

            return [
              copy
                ? muirSirynNodeTestRebaseRecord(record, copy.dir, copy.sandbox)
                : record,
            ];
          } catch (error) {
            // muirSirynNodeTestWriteRecord leaves a whole record or none, so this is a file that something else wrote at a record's
            // name, or one that cannot be read.
            unreadable = `${name}: ${error instanceof Error ? error.message : String(error)}`;

            return [];
          }
        });

      return {
        records,
        exitCode,
        stderr,
        fileArgs,
        nodeOptions,
        ...(unreadable && { unreadable }),
        ...(killedByDeadline !== undefined && { killedByDeadline }),
      };
    } finally {
      await muirSirynNodeTestRemoveDir(runDir, this.#log);
    }
  }
}

export const strykerPlugins = [
  declareClassPlugin(
    PluginKind.TestRunner,
    'muir-siryn-node-test',
    MuirSirynNodeTestTestRunner,
  ),
];

export const strykerValidationSchema = schema;
