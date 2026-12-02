// The digest that keys a CI mutation row's incremental file: the inputs that Nx resolves for the row's mutate target,
// less the files whose changes Stryker's incremental mode sees.

import { createHash } from 'node:crypto';

import { muirIsRecord } from './stryker-report.ts';

export interface MuirMutationRowFiles {
  readonly root: string;
  /** The `mutate` patterns of the row, comma-separated: its shard's, or else its config's. */
  readonly mutated: string;
}

export interface MuirWorkspaceFiles {
  readonly read: (file: string) => string | Uint8Array;
  /** The files that match one of `patterns`, as paths from the workspace root joined with a slash. */
  readonly glob: (patterns: readonly string[]) => readonly string[];
}

/**
 * The files a row mutates: those its patterns match, less those its negated patterns match. A `file.ts:start-end`
 * pattern, which takes part of a file, names the whole file.
 */
export function muirMutatedFiles(
  mutated: string,
  glob: MuirWorkspaceFiles['glob'],
): Set<string> {
  const patterns = mutated.split(',');
  const excluded = new Set(
    glob(
      patterns
        .filter((pattern) => pattern.startsWith('!'))
        .map((pattern) => pattern.slice(1)),
    ),
  );

  return new Set(
    glob(
      patterns
        .filter((pattern) => !pattern.startsWith('!'))
        .map((pattern) => pattern.replace(/:\d+-\d+$/, '')),
    ).filter((file) => !excluded.has(file)),
  );
}

/**
 * The files of `files` whose changes Stryker's incremental mode does not see: all but the files the row mutates and
 * the test files under its root, which Stryker sees as it runs them.
 */
export function muirOutsideInputs(
  files: readonly string[],
  root: string,
  mutatedFiles: ReadonlySet<string>,
): string[] {
  return files.filter(
    (file) =>
      !mutatedFiles.has(file) &&
      !(file.startsWith(`${root}/`) && file.endsWith('.test.ts')),
  );
}

function isStringList(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === 'string')
  );
}

/**
 * The SHA-256, in hex, of the row's mutated patterns, the outside input files with their contents, and the external
 * dependencies of `nxInputs`, the output of `nx show target inputs <project>:<target> --json`.
 */
export function muirInputsDigest(
  nxInputs: unknown,
  { root, mutated }: MuirMutationRowFiles,
  workspace: MuirWorkspaceFiles,
): string {
  const files = muirIsRecord(nxInputs) ? nxInputs['files'] : undefined;
  const external = muirIsRecord(nxInputs) ? nxInputs['external'] : undefined;

  if (!isStringList(files) || !isStringList(external)) {
    throw new Error(
      'The Nx inputs need a files list and an external list, as `nx show target inputs --json` prints them.',
    );
  }

  const hash = createHash('sha256').update(`${mutated}\0`);
  const outside = muirOutsideInputs(
    files,
    root,
    muirMutatedFiles(mutated, workspace.glob),
  );

  for (const file of outside.toSorted()) {
    const text = workspace.read(file);
    hash.update(`${file}\0${text.length}\0`).update(text);
  }

  for (const dependency of external.toSorted()) {
    hash.update(`${dependency}\0`);
  }

  return hash.digest('hex');
}
