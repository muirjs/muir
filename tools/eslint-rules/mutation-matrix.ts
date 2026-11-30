// The CI mutation job's matrix: one row per Stryker config, or one per shard of a config that mutation-shards.json
// cuts.

import { globSync } from 'node:fs';
import { posix, sep } from 'node:path';

import { muirIsRecord } from './stryker-report.ts';

export interface MuirStrykerConfig {
  /** The config file's path from the workspace root. */
  readonly file: string;
  readonly project: string;
  /** The mutate target's suffix: `src` for `stryker.config.mjs`, `test-code` for `stryker.test-code.config.mjs`. */
  readonly config: string;
  readonly mutate: readonly string[];
}

export interface MuirMutationMatrixRow {
  readonly project: string;
  readonly config: string;
  /** The project name without its scope, as an artifact name cannot hold a slash. */
  readonly slug: string;
  readonly root: string;
  /** The cache key's patterns, one per line, that leave out the files the config mutates. */
  readonly mutated: string;
  readonly shard?: string;
  /** The shard's `--mutate` value. */
  readonly mutate?: string;
}

/** Each sharded run's shards but the last, as Stryker `mutate` patterns, by `<project>:mutate-<config>`. */
export type MuirShardCuts = ReadonlyMap<string, readonly (readonly string[])[]>;

const notWorkspaceConfigs = new Set([
  'node_modules',
  'e2e/fixtures',
  'spikes',
  'tools/packed-demo',
  'dist',
  'reports',
]);

export function muirRunKey({
  project,
  config,
}: {
  readonly project: string;
  readonly config: string;
}): string {
  return `${project}:mutate-${config}`;
}

/** The workspace's Stryker config files, as sorted paths from `root`. */
export function muirStrykerConfigFiles(root: string): string[] {
  return globSync('**/stryker*.config.mjs', {
    cwd: root,
    exclude: (name) => notWorkspaceConfigs.has(posixPath(name)),
  })
    .map(posixPath)
    .toSorted();
}

function posixPath(path: string): string {
  return path.split(sep).join(posix.sep);
}

/** Reads a loaded config's `mutate`, and its project from the JSON report name `reports/mutation/<project>.<config>.json`. */
export function muirReadStrykerConfig(
  file: string,
  loaded: unknown,
): MuirStrykerConfig {
  // The file is stryker.config.mjs or stryker.<config>.config.mjs.
  const config =
    posix.basename(file).slice('stryker.'.length, -'.config.mjs'.length) ||
    'src';
  const options = muirIsRecord(loaded) ? loaded['default'] : undefined;
  const mutate = muirIsRecord(options) ? options['mutate'] : undefined;
  const jsonReporter = muirIsRecord(options)
    ? options['jsonReporter']
    : undefined;
  const reportFile = muirIsRecord(jsonReporter)
    ? jsonReporter['fileName']
    : undefined;
  const project =
    typeof reportFile === 'string'
      ? /^reports\/mutation\/(?<project>.+)\.(?<config>[^.]+)\.json$/.exec(
          reportFile,
        )?.groups
      : undefined;

  if (
    !Array.isArray(mutate) ||
    !mutate.every((pattern) => typeof pattern === 'string') ||
    project?.['project'] === undefined ||
    project['config'] !== config
  ) {
    throw new Error(
      `${file} needs a mutate list and the JSON report reports/mutation/<project>.${config}.json`,
    );
  }

  return { file, project: project['project'], config, mutate };
}

function isStringList(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((item) => typeof item === 'string')
  );
}

function isShardList(value: unknown): value is string[][] {
  return Array.isArray(value) && value.length > 0 && value.every(isStringList);
}

/** Parses mutation-shards.json: `{ "<project>": { "<config>": [[<pattern>, ...], ...] } }`. */
export function muirParseShardCuts(json: unknown): MuirShardCuts {
  const malformed = new Error(
    'mutation-shards.json must map each project to its configs, and each config to a list of shards, each a list of mutate patterns',
  );

  if (!muirIsRecord(json)) {
    throw malformed;
  }

  return new Map(
    Object.entries(json).flatMap(([project, configs]) => {
      if (!muirIsRecord(configs)) {
        throw malformed;
      }

      return Object.entries(configs).map(([config, shards]) => {
        if (!isShardList(shards)) {
          throw malformed;
        }

        return [muirRunKey({ project, config }), shards];
      });
    }),
  );
}

// A source file the config leaves out goes back into the key, as Stryker cannot see a change to it; a test file it
// leaves out stays out, as Stryker sees every test file.
function mutatedPatterns(mutate: readonly string[]): string[] {
  return mutate.flatMap((pattern) => {
    if (!pattern.startsWith('!')) {
      return [`!${pattern}`];
    }

    return pattern.endsWith('.test.ts') ? [] : [pattern.slice(1)];
  });
}

/**
 * The matrix rows of `configs`. A cut run's last shard mutates its config's files apart from those the other shards
 * name, so a new file lands in it.
 */
export function muirMutationMatrix(
  configs: readonly MuirStrykerConfig[],
  cuts: MuirShardCuts,
): MuirMutationMatrixRow[] {
  const runs = new Set(configs.map(muirRunKey));
  const unknownRuns = [...cuts.keys()].filter((key) => !runs.has(key));

  if (unknownRuns.length > 0) {
    throw new Error(
      `mutation-shards.json cuts ${unknownRuns.join(', ')}, which no Stryker config runs`,
    );
  }

  return configs.flatMap(({ file, project, config, mutate }) => {
    const row = {
      project,
      config,
      slug: project.slice(project.indexOf('/') + 1),
      root: posix.dirname(file),
      mutated: mutatedPatterns(mutate).join('\n'),
    };
    const shards = cuts.get(muirRunKey({ project, config }));

    if (shards === undefined) {
      return [row];
    }

    const named = new Set(
      shards.flat().map((pattern) => pattern.split(':')[0] ?? pattern),
    );

    return [
      ...shards,
      [...mutate, ...[...named].map((name) => `!${name}`)],
    ].map((patterns, index) => ({
      ...row,
      shard: String.fromCodePoint(0x61 + index),
      mutate: patterns.join(','),
    }));
  });
}
