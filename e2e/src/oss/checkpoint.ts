import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { muirIsRecord, muirParseReport } from '../report.ts';
import { muirDecidingFields, type MuirDecidingFields } from './result.ts';

/** The name the driver adds to Stryker's `--reporters`. */
export const muirCheckpointReporterName = 'muir-checkpoint';

/** The workspace's `muir-checkpoint` reporter, which keeps the mutants tested so far in Stryker's `incrementalFile`. */
export const muirCheckpointReporterFile = fileURLToPath(
  new URL('../../../tools/stryker-checkpoint.ts', import.meta.url),
);

/** What decides a side's mutant results beyond the code Stryker diffs itself, so a run that differs starts afresh. */
export interface MuirCheckpointKeyInputs extends MuirDecidingFields {
  readonly mutate: readonly string[];
  readonly strykerConfig: string;
}

/** Of the named fields only, so a header passed whole adds none of its others, such as its start time. */
export function muirCheckpointKey(inputs: MuirCheckpointKeyInputs): string {
  return JSON.stringify([
    ...muirDecidingFields.map((field) => inputs[field]),
    inputs.mutate,
    inputs.strykerConfig,
  ]);
}

export function muirInstalledVersions(hiddenLockfile: string): string[] {
  const lockfile: unknown = JSON.parse(hiddenLockfile);
  const packages = muirIsRecord(lockfile) ? lockfile['packages'] : undefined;

  if (!muirIsRecord(packages)) {
    throw new Error(
      'npm\'s node_modules/.package-lock.json lists no "packages".',
    );
  }

  return Object.entries(packages)
    .map(
      ([path, entry]) =>
        `${path}@${muirIsRecord(entry) && typeof entry['version'] === 'string' ? entry['version'] : ''}`,
    )
    .sort();
}

/** The arguments that have Stryker resume from `file`, keep it up to date through the reporter, and overwrite it at the end. */
export function muirCheckpointArgs(file: string): string[] {
  return [
    '--incremental',
    '--incrementalFile',
    file,
    '--appendPlugins',
    muirCheckpointReporterFile,
  ];
}

/**
 * Keeps the checkpoint at `file` only when it was written under `key`, and returns how many mutants it holds. Stryker
 * still retests those whose code or tests changed.
 */
export function muirStartCheckpoint(file: string, key: string): number {
  const keyFile = `${file}.key`;

  if (!existsSync(keyFile) || readFileSync(keyFile, 'utf8') !== key) {
    if (existsSync(file)) {
      process.stdout.write(
        `Discarded ${file}: it was written by a run with other options, tarballs or project.\n`,
      );
    }

    rmSync(file, { force: true });
    writeFileSync(keyFile, key);
  }

  return existsSync(file) ? muirCheckpointMutants(file) : 0;
}

/** After a run that wrote its report, which the side's `mutation.json` now holds, or one that could not resume. */
export function muirEndCheckpoint(file: string): void {
  [file, `${file}.key`, `${file}.tmp`].forEach((path) => {
    rmSync(path, { force: true });
  });
}

/** How many mutants the checkpoint at `file` holds. */
export function muirCheckpointMutants(file: string): number {
  return [...muirParseReport(readFileSync(file, 'utf8')).values()].reduce(
    (count, mutants) => count + mutants.length,
    0,
  );
}
