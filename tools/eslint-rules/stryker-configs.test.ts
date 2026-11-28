import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';

import { muirTestEach } from '@muirjs/madrox-node-test';
import ts from 'typescript';
import { parse } from 'yaml';
import {
  configs,
  expandGlobs,
  type StrykerConfigRow,
  workspaceRoot,
} from './stryker-configs.fixtures.ts';
import { muirIsRecord } from './stryker-report.ts';

function runKey({
  project,
  config,
}: {
  readonly project: string;
  readonly config: string;
}): string {
  return `${project}:mutate-${config}`;
}

// The packages' runs never read e2e/; the e2e runs mutate it, these tests load its Stryker configs, and
// babel-override.test.ts reads its fixtures' package.json.
const ignorePatterns = (file: string): string[] => [
  '/.claude',
  '/.nx',
  '/.scratch',
  '/reports',
  ...(file.startsWith('packages/')
    ? ['/e2e']
    : ['/e2e/fixtures/*/**', '!/e2e/fixtures/*/package.json']),
];

const notWorkspaceConfigs = new Set([
  'node_modules',
  'e2e/fixtures',
  'spikes',
  'tools/packed-demo',
  '.scratch',
  '.claude',
  '.nx',
  'dist',
  'reports',
]);

interface MatrixRow {
  readonly project: string;
  readonly config: string;
  readonly shard: string | undefined;
  readonly mutate: readonly string[] | undefined;
  readonly mutated: readonly string[];
}

// The minutes a CI job may take; a job that grows past them fails, which calls for new shards.
const jobMinutes = 15;

function readJobs(): unknown {
  const workflow: unknown = parse(
    readFileSync(join(workspaceRoot, '.github/workflows/ci.yml'), 'utf8'),
  );

  return muirIsRecord(workflow) ? workflow['jobs'] : undefined;
}

const jobs = readJobs();

function readMatrixInclude(): unknown {
  const job = muirIsRecord(jobs) ? jobs['mutation'] : undefined;
  const strategy = muirIsRecord(job) ? job['strategy'] : undefined;
  const matrix = muirIsRecord(strategy) ? strategy['matrix'] : undefined;

  return muirIsRecord(matrix) ? matrix['include'] : undefined;
}

function isRawMatrixRow(row: unknown): row is {
  project: string;
  config: string;
  shard?: string;
  mutate?: string;
  mutated: string;
} {
  return (
    muirIsRecord(row) &&
    typeof row['project'] === 'string' &&
    typeof row['config'] === 'string' &&
    typeof row['mutated'] === 'string' &&
    (row['shard'] === undefined || typeof row['shard'] === 'string') &&
    (row['mutate'] === undefined || typeof row['mutate'] === 'string')
  );
}

const matrixInclude = readMatrixInclude();
const matrixRawRows = (
  Array.isArray(matrixInclude) ? matrixInclude : []
).filter(isRawMatrixRow);
const matrixRows = matrixRawRows.map(
  ({ project, config, shard, mutate, mutated }): MatrixRow => ({
    project,
    config,
    shard,
    mutate: mutate?.split(','),
    mutated: mutated.split('\n'),
  }),
);
const matrixRuns = Map.groupBy(matrixRows, runKey);
const matrixCases = matrixRows.map((row): [string, MatrixRow] => [
  `${runKey(row)} ${row.shard ?? ''}`.trimEnd(),
  row,
]);

interface LineRange {
  readonly file: string;
  readonly start: number;
  readonly end: number;
}

// Stryker's `file.ts:start-end` mutate syntax, which a shard uses to take part of a file.
function lineRangeOf(pattern: string): LineRange | undefined {
  const match = /^(?<file>[^:]+):(?<start>\d+)-(?<end>\d+)$/.exec(pattern);
  const { file, start, end } = match?.groups ?? {};

  if (file === undefined || start === undefined || end === undefined) {
    return undefined;
  }

  return { file, start: Number(start), end: Number(end) };
}

const splitFileCases = [
  ...Map.groupBy(
    matrixRows.flatMap(({ mutate }) =>
      (mutate ?? []).flatMap((pattern) => lineRangeOf(pattern) ?? []),
    ),
    ({ file }) => file,
  ),
].map(([file, ranges]): [string, LineRange[]] => [
  file,
  ranges.toSorted((a, b) => a.start - b.start),
]);

// A file's text as committed. In a Stryker sandbox, StrykerJS 10.1.1's disableTypeChecks (`disable-type-checks.ts`,
// `prefixWithNoCheck`) shifts every line: it starts a TypeScript file with a `// @ts-nocheck` line, or puts that line
// and a blank one after the file's leading block comment.
function committedText(file: string): string {
  return readFileSync(join(workspaceRoot, file), 'utf8')
    .replace(/^(\s*\/\*.*?\*\/\r?\n)\/\/ @ts-nocheck\r?\n\r?\n/s, '$1')
    .replace(/^\/\/ @ts-nocheck\r?\n/, '');
}

// The spans of the top-level statements, with a top-level class's members in place of the class.
function statementSpans(file: string): { start: number; end: number }[] {
  const source = ts.createSourceFile(
    file,
    committedText(file),
    ts.ScriptTarget.Latest,
    true,
  );
  const lineOf = (position: number): number =>
    source.getLineAndCharacterOfPosition(position).line + 1;

  return source.statements
    .flatMap((statement): ts.Node[] =>
      ts.isClassDeclaration(statement) ? [...statement.members] : [statement],
    )
    .map((node) => ({ start: lineOf(node.getStart()), end: lineOf(node.end) }));
}

async function loadConfig(file: string): Promise<Record<string, unknown>> {
  const module: unknown = await import(
    pathToFileURL(join(workspaceRoot, file)).href
  );
  const config = muirIsRecord(module) ? module['default'] : undefined;
  assert.ok(muirIsRecord(config), `${file} has no default export object`);

  return config;
}

describe('Stryker configs', () => {
  it('lists every Stryker config in the workspace', () => {
    const onDisk = globSync('**/stryker*.config.mjs', {
      cwd: workspaceRoot,
      exclude: (name) => notWorkspaceConfigs.has(name.replaceAll('\\', '/')),
    }).map((file) => file.replaceAll('\\', '/'));

    assert.deepEqual(
      onDisk.toSorted(),
      configs.map(({ file }) => file).toSorted(),
    );
  });

  muirTestEach(configs.map(({ file }) => file))(
    '%s fails the run below a mutation score of 100',
    async (file) => {
      const config = await loadConfig(file);

      assert.deepEqual(config['thresholds'], {
        high: 100,
        low: 100,
        break: 100,
      });
    },
  );

  muirTestEach(
    configs.map((row): [string, StrykerConfigRow] => [row.file, row]),
  )('%s mutates only its listed files', async (file, { mutate }) => {
    const config = await loadConfig(file);

    assert.deepEqual(
      { mutate: config['mutate'], ignorePatterns: config['ignorePatterns'] },
      { mutate, ignorePatterns: ignorePatterns(file) },
    );
  });

  muirTestEach(
    configs.map(({ file, project, config }): [string, string] => [
      file,
      `${project}.${config}`,
    ]),
  )(
    '%s writes its HTML and JSON reports as reports/mutation/%s',
    async (file, reportName) => {
      const config = await loadConfig(file);

      assert.deepEqual(
        { html: config['htmlReporter'], json: config['jsonReporter'] },
        {
          html: { fileName: `reports/mutation/${reportName}.html` },
          json: { fileName: `reports/mutation/${reportName}.json` },
        },
      );
    },
  );
});

describe('CI mutation matrix', () => {
  it('reads every row of the mutation matrix include list', () => {
    assert.ok(
      Array.isArray(matrixInclude),
      'ci.yml has no mutation matrix include list',
    );
    assert.equal(
      matrixRawRows.length,
      matrixInclude.length,
      'a mutation matrix row lacks a project, config or mutated string',
    );
  });

  it('runs each Stryker config once, counting the shards of a config as one', () => {
    assert.deepEqual(
      [...matrixRuns.keys()].toSorted(),
      configs.map(runKey).toSorted(),
    );
  });

  muirTestEach([...matrixRuns])(
    '%s has one row without a shard, or one row per distinct shard',
    (key, rows) => {
      const shards = rows.map(({ shard }) => shard);

      assert.ok(
        (rows.length === 1 && shards[0] === undefined) ||
          (!shards.includes(undefined) &&
            new Set(shards).size === shards.length),
        `${key} runs more than once: its rows have the shards ${shards.map(String).join(', ')}`,
      );
    },
  );

  muirTestEach(matrixCases)(
    '%s sets mutate exactly when it sets shard',
    (_title, { shard, mutate }) => {
      assert.equal(
        mutate === undefined,
        shard === undefined,
        'a row sets one of mutate and shard without the other',
      );
    },
  );

  // A source module that a config leaves out of `mutate` goes back into the key: Stryker cannot see a change to it.
  muirTestEach(matrixCases)(
    '%s excludes the files its config mutates from the cache key',
    (_title, row) => {
      const config = configs.find(
        (candidate) => runKey(candidate) === runKey(row),
      );
      assert.ok(config, `${runKey(row)} has no Stryker config`);

      assert.deepEqual(
        row.mutated,
        config.mutate.flatMap((pattern) => {
          if (!pattern.startsWith('!')) {
            return [`!${pattern}`];
          }

          return pattern.endsWith('.test.ts') ? [] : [pattern.slice(1)];
        }),
      );
    },
  );

  muirTestEach(
    configs
      .filter((config) =>
        matrixRuns
          .get(runKey(config))
          ?.some(({ shard }) => shard !== undefined),
      )
      .map((config): [string, StrykerConfigRow] => [runKey(config), config]),
  )(
    'the shards of %s mutate each file of its config once',
    (key, { mutate }) => {
      const rows = matrixRuns.get(key);
      assert.ok(rows, `${key} has no CI matrix rows`);
      const shardMutates = rows.flatMap(({ mutate: patterns }) =>
        patterns === undefined ? [] : [patterns],
      );
      assert.equal(
        shardMutates.length,
        rows.length,
        `a shard row of ${key} has no mutate`,
      );
      const sharded = shardMutates.flatMap((patterns) =>
        expandGlobs(
          patterns.filter((pattern) => lineRangeOf(pattern) === undefined),
        ),
      );
      const split = new Set(
        shardMutates
          .flat()
          .flatMap((pattern) => lineRangeOf(pattern)?.file ?? []),
      );

      assert.deepEqual(
        [...sharded, ...split].toSorted(),
        expandGlobs(mutate).toSorted(),
      );
    },
  );

  muirTestEach(splitFileCases)(
    '%s is split into line ranges from line 1 to past its end, without a gap or an overlap',
    (file, ranges) => {
      const lines = committedText(file).split('\n').length;

      assert.deepEqual(
        ranges.map(({ start }) => start),
        [1, ...ranges.slice(0, -1).map(({ end }) => end + 1)],
        `the line ranges of ${file} leave a gap or overlap`,
      );
      assert.ok(
        (ranges.at(-1)?.end ?? 0) > lines,
        `the last line range of ${file} ends before the file does`,
      );
    },
  );

  // Stryker places a mutant only when its whole node lies in one range, so a node across a cut is mutated nowhere.
  muirTestEach(splitFileCases)(
    '%s is cut only between two top-level statements or two members of a top-level class',
    (file, ranges) => {
      const spans = statementSpans(file);

      assert.deepEqual(
        ranges
          .slice(0, -1)
          .flatMap(({ end: cut }) =>
            spans
              .filter(({ start, end }) => start <= cut && end > cut)
              .map(
                ({ start, end }) =>
                  `line ${cut} is inside lines ${start}-${end}`,
              ),
          ),
        [],
        `move each cut of ${file} to the last line of a statement`,
      );
    },
  );
});

describe('CI job time', () => {
  it(`stops every job of ci.yml after at most ${jobMinutes} minutes`, () => {
    assert.ok(muirIsRecord(jobs), 'ci.yml has no jobs');
    const timeouts = Object.entries(jobs).flatMap(
      ([name, job]): [string, unknown][] => {
        const timeout = muirIsRecord(job) ? job['timeout-minutes'] : undefined;

        if (timeout === '${{ matrix.timeout }}') {
          return (Array.isArray(matrixInclude) ? matrixInclude : []).map(
            (row: unknown): [string, unknown] => [
              isRawMatrixRow(row)
                ? `${name} ${runKey(row)} ${row.shard ?? ''}`.trimEnd()
                : name,
              muirIsRecord(row) ? row['timeout'] : undefined,
            ],
          );
        }

        return [[name, timeout]];
      },
    );

    assert.deepEqual(
      timeouts.filter(
        ([, timeout]) => typeof timeout !== 'number' || timeout > jobMinutes,
      ),
      [],
    );
  });
});
