import {
  cpSync,
  lstatSync,
  mkdtempSync,
  readlinkSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

import type { Logger } from '@stryker-mutator/api/logging';

import {
  muirSirynNodeTestDirPrefix,
  muirSirynNodeTestRemoveDir,
} from './dirs.ts';
import type { MuirSirynNodeTestProcessRecord } from './record.ts';

/** Moves every path under `from` in `text` to `to`; a test's name can hold the folder its process works in. */
export function muirSirynNodeTestRebase(
  text: string,
  from: string,
  to: string,
): string {
  return text
    .split(from)
    .reduce(
      (rebased, rest) => rebased + (/^[\w.-]/.test(rest) ? from : to) + rest,
    );
}

/** The copy's folder and every link made in it, which a removal takes apart before the folder (see `muirSirynNodeTestRemoveCopy`). */
export interface MuirSirynNodeTestSandboxCopy {
  readonly dir: string;
  readonly links: readonly string[];
}

export function muirSirynNodeTestCopySandbox(
  sandbox: string,
  pid: number,
): MuirSirynNodeTestSandboxCopy {
  const copy = mkdtempSync(
    join(dirname(sandbox), muirSirynNodeTestDirPrefix('copy', pid)),
  );
  const links: string[] = [];

  try {
    cpSync(sandbox, copy, {
      recursive: true,
      filter: (source) => {
        if (!lstatSync(source).isSymbolicLink()) {
          return true;
        }

        // A junction, as Stryker links node_modules, needs no symlink privilege on Windows, so a link whose target is
        // missing becomes one too; POSIX ignores the type.
        const isDirectory =
          // Stryker disable next-line LogicalOperator,BooleanLiteral: Windows only, as POSIX ignores the link type; the Windows run kills it
          statSync(source, { throwIfNoEntry: false })?.isDirectory() ?? true;
        const link = muirSirynNodeTestRebase(source, sandbox, copy);
        symlinkSync(
          readlinkSync(source),
          link,
          isDirectory ? 'junction' : 'file',
        );
        links.push(link);

        return false;
      },
    });
  } catch (error) {
    rmSync(copy, { recursive: true });
    throw error;
  }

  return { dir: copy, links };
}

/**
 * Removes each link on its own first: the recursive removal of a folder can follow a junction when its own removal is
 * refused, and would then empty what the junction points at.
 */
export async function muirSirynNodeTestRemoveCopy(
  copy: MuirSirynNodeTestSandboxCopy,
  log: Logger,
  {
    unlink = unlinkSync,
    remove = muirSirynNodeTestRemoveDir,
  }: {
    unlink?: (link: string) => void;
    remove?: (dir: string, log: Logger) => Promise<void>;
  } = {},
): Promise<void> {
  try {
    copy.links.forEach((link) => {
      unlink(link);
    });
  } catch (error) {
    log.warn(
      `Left ${copy.dir} for a later runner to remove: ${error instanceof Error ? error.message : String(error)}`,
    );

    return;
  }

  await remove(copy.dir, log);
}

/** Where a runner's file runs work, and how the sandbox's paths and test ids read there and back. */
export interface MuirSirynNodeTestPlace {
  readonly cwd: string;
  /** A path or test id of the sandbox as the file run sees it. */
  readonly toRun: (text: string) => string;
  /** A process record that the file run wrote, with its test ids in the sandbox. */
  readonly fromRun: (
    record: MuirSirynNodeTestProcessRecord,
  ) => MuirSirynNodeTestProcessRecord;
}

/**
 * The runner's worker copy of the sandbox, or, without one, the working directory, where paths and test ids stay as
 * they are.
 */
export function muirSirynNodeTestPlace(
  copy:
    | (MuirSirynNodeTestSandboxCopy & { readonly sandbox: string })
    | undefined,
): MuirSirynNodeTestPlace {
  if (!copy) {
    return {
      cwd: process.cwd(),
      toRun: (text) => text,
      fromRun: (record) => record,
    };
  }

  const { sandbox, dir } = copy;

  return {
    cwd: dir,
    toRun: (text) => muirSirynNodeTestRebase(text, sandbox, dir),
    fromRun: (record) => muirSirynNodeTestRebaseRecord(record, dir, sandbox),
  };
}

export function muirSirynNodeTestRebaseRecord(
  record: MuirSirynNodeTestProcessRecord,
  from: string,
  to: string,
): MuirSirynNodeTestProcessRecord {
  const rebaseKeys = <T>(
    byTest: Readonly<Record<string, T>>,
  ): Record<string, T> =>
    Object.fromEntries(
      Object.entries(byTest).map(([id, value]) => [
        muirSirynNodeTestRebase(id, from, to),
        value,
      ]),
    );
  const { mutantCoverage, testSpans } = record;

  return {
    ...record,
    tests: record.tests.map((test) => ({
      ...test,
      id: muirSirynNodeTestRebase(test.id, from, to),
    })),
    ...(mutantCoverage && {
      mutantCoverage: {
        ...mutantCoverage,
        perTest: rebaseKeys(mutantCoverage.perTest),
      },
    }),
    ...(testSpans && { testSpans: rebaseKeys(testSpans) }),
  };
}
