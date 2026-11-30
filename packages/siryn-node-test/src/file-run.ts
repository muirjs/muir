import { spawn } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { Logger } from '@stryker-mutator/api/logging';

import {
  muirSirynNodeTestDirPrefix,
  muirSirynNodeTestRemoveDir,
} from './dirs.ts';
import {
  muirSirynNodeTestNodeCommand,
  type MuirSirynNodeTestFileRun,
} from './file-outcome.ts';
import { muirSirynNodeTestConsumerNodeOptions } from './node-options.ts';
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
import { muirSirynNodeTestFilterWithin } from './test-filter.ts';
import {
  muirSirynNodeTestRebase,
  muirSirynNodeTestRebaseRecord,
  type MuirSirynNodeTestSandboxCopy,
} from './worker-copy.ts';

// .ts from the source, .js from the build.
const reporterUrl = pathToFileURL(
  resolve(import.meta.dirname, `reporter${extname(import.meta.filename)}`),
).href;

/** A mutant run's deadline, which ends a file's process once `signal` aborts, as a timeout for `reason`. */
export interface MuirSirynNodeTestDeadline {
  readonly signal: AbortSignal;
  readonly reason: string;
}

/** What every file run of one test runner shares. */
export interface MuirSirynNodeTestFileRunContext {
  /** The sandbox and the runner's copy of it, in which its test files run, under experimentalWorkerCopy. */
  readonly copy:
    | (MuirSirynNodeTestSandboxCopy & { readonly sandbox: string })
    | undefined;
  /** muirSirynNodeTest.nodeArgs without reporters. */
  readonly nodeArgs: readonly string[];
  /** The runner's own compile cache directory, when the environment names none. */
  readonly cacheDir: string | undefined;
  /** Stryker's timeoutMS. */
  readonly stallMs: number;
  /** How long a test file may stay alive after its tests; the hook's own time when undefined. */
  readonly heldOpenMs?: number | undefined;
  readonly log: Logger;
}

/**
 * Runs one test file in its own process and reads its process records. Ends the file's process, and what processEnd
 * ends with it, once `deadline` aborts, also when it already has.
 */
export async function muirSirynNodeTestRunFile(
  {
    copy,
    nodeArgs,
    cacheDir,
    stallMs,
    heldOpenMs,
    log,
  }: MuirSirynNodeTestFileRunContext,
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
        JSON.stringify(muirSirynNodeTestFilterWithin(runFor.testFilter, runAs)),
      );
    }

    const env = muirSirynNodeTestRunEnv({
      base: process.env,
      file: runAs,
      outDir,
      tmpDir,
      filterFile,
      run: runFor,
      cacheDir,
      nodeOptions,
      memoryLimitMB,
      heldOpenMs,
      stallMs,
    });
    const fileArgs = [...nodeArgs, file];
    const args = [`--test-reporter=${reporterUrl}`, ...nodeArgs, runAs];
    const cwd = copy?.dir ?? process.cwd();

    if (log.isDebugEnabled()) {
      log.debug(`Running: \`${muirSirynNodeTestNodeCommand(args)}\` in ${cwd}`);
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
    await muirSirynNodeTestRemoveDir(runDir, log);
  }
}
