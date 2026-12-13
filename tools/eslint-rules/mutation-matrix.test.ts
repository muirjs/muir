import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { muirTestEach } from '@muirjs/madrox-node-test';
import ts from 'typescript';
import { parse } from 'yaml';
import {
  type MuirMutationMatrixRow,
  muirMutationMatrix,
  muirParseShardCuts,
  muirReadStrykerConfig,
  muirRunKey,
  muirStrykerConfigFiles,
} from './mutation-matrix.ts';
import {
  configs,
  expandGlobs,
  workspaceRoot,
} from './stryker-configs.fixtures.ts';
import { muirIsRecord } from './stryker-report.ts';

const srcConfig = {
  file: 'packages/a/stryker.config.mjs',
  project: '@muirjs/a',
  config: 'src',
  mutate: ['packages/a/src/**/*.ts'],
};

function loadedConfig(mutate: unknown, reportName: string): unknown {
  return {
    default: {
      mutate,
      jsonReporter: { fileName: `reports/mutation/${reportName}.json` },
    },
  };
}

describe('muirMutationMatrix', () => {
  it('runs a config that no cut names as one row without a shard', () => {
    assert.deepEqual(muirMutationMatrix([srcConfig], new Map()), [
      {
        project: '@muirjs/a',
        config: 'src',
        slug: 'a',
        root: 'packages/a',
        mutated: 'packages/a/src/**/*.ts',
      },
    ]);
  });

  it('flags the rows of a config named for a browser, shards included, and no other row', () => {
    assert.deepEqual(
      muirMutationMatrix(
        [
          srcConfig,
          {
            ...srcConfig,
            file: 'packages/a/stryker.test-browser.config.mjs',
            config: 'test-browser',
          },
        ],
        new Map([['@muirjs/a:mutate-test-browser', [['packages/a/src/b.ts']]]]),
      ).map(({ config, shard, browser }) => ({ config, shard, browser })),
      [
        { config: 'src', shard: undefined, browser: undefined },
        { config: 'test-browser', shard: 'a', browser: true },
        { config: 'test-browser', shard: 'b', browser: true },
      ],
    );
  });

  it('keeps the name of a project without a scope as its slug', () => {
    assert.deepEqual(
      muirMutationMatrix(
        [{ ...srcConfig, file: 'e2e/stryker.config.mjs', project: 'e2e' }],
        new Map(),
      ).map(({ slug, root }) => ({ slug, root })),
      [{ slug: 'e2e', root: 'e2e' }],
    );
  });

  it('names the patterns a row mutates: its shard patterns, or else its config patterns, negated ones included', () => {
    assert.deepEqual(
      muirMutationMatrix(
        [
          {
            ...srcConfig,
            mutate: ['packages/a/src/**/*.ts', '!packages/a/src/d.ts'],
          },
        ],
        new Map([['@muirjs/a:mutate-src', [['packages/a/src/b.ts:1-20']]]]),
      ).map(({ mutated }) => mutated),
      [
        'packages/a/src/b.ts:1-20',
        'packages/a/src/**/*.ts,!packages/a/src/d.ts,!packages/a/src/b.ts',
      ],
    );
    assert.deepEqual(
      muirMutationMatrix(
        [{ ...srcConfig, mutate: ['tools/a/*.ts', '!tools/a/*.test.ts'] }],
        new Map(),
      ).map(({ mutated }) => mutated),
      ['tools/a/*.ts,!tools/a/*.test.ts'],
    );
  });

  it('gives each cut shard a letter and its patterns, and the last shard every file the others leave out', () => {
    const cuts = new Map([
      [
        '@muirjs/a:mutate-src',
        [
          ['packages/a/src/b.ts:1-20', 'packages/a/src/c.ts'],
          ['packages/a/src/b.ts:21-99999'],
        ],
      ],
    ]);

    assert.deepEqual(
      muirMutationMatrix([srcConfig], cuts).map(({ shard, mutate }) => ({
        shard,
        mutate,
      })),
      [
        { shard: 'a', mutate: 'packages/a/src/b.ts:1-20,packages/a/src/c.ts' },
        { shard: 'b', mutate: 'packages/a/src/b.ts:21-99999' },
        {
          shard: 'c',
          mutate:
            'packages/a/src/**/*.ts,!packages/a/src/b.ts,!packages/a/src/c.ts',
        },
      ],
    );
  });

  it('gives every shard of a config the fields of its config', () => {
    const rows = muirMutationMatrix(
      [srcConfig],
      new Map([['@muirjs/a:mutate-src', [['packages/a/src/b.ts']]]]),
    );

    assert.deepEqual(
      rows.map(({ project, config, slug, root }) => ({
        project,
        config,
        slug,
        root,
      })),
      [
        { project: '@muirjs/a', config: 'src', slug: 'a', root: 'packages/a' },
        { project: '@muirjs/a', config: 'src', slug: 'a', root: 'packages/a' },
      ],
    );
  });

  it('throws on a cut of a run that no config has', () => {
    assert.throws(
      () =>
        muirMutationMatrix(
          [srcConfig],
          new Map([
            ['@muirjs/a:mutate-test-code', [['packages/a/test/b.test.ts']]],
            ['@muirjs/b:mutate-src', [['packages/b/src/c.ts']]],
          ]),
        ),
      {
        message:
          'mutation-shards.json cuts @muirjs/a:mutate-test-code, @muirjs/b:mutate-src, which no Stryker config runs',
      },
    );
  });

  it('throws on a single cut of a run that no config has', () => {
    assert.throws(
      () =>
        muirMutationMatrix(
          [srcConfig],
          new Map([['@muirjs/b:mutate-src', [['packages/b/src/c.ts']]]]),
        ),
      {
        message:
          'mutation-shards.json cuts @muirjs/b:mutate-src, which no Stryker config runs',
      },
    );
  });
});

describe('muirParseShardCuts', () => {
  it('keys each config of each project by its run', () => {
    assert.deepEqual(
      muirParseShardCuts({
        '@muirjs/a': {
          src: [['a.ts'], ['b.ts', 'c.ts']],
          'test-code': [['d.ts']],
        },
        e2e: { src: [['e.ts']] },
      }),
      new Map([
        ['@muirjs/a:mutate-src', [['a.ts'], ['b.ts', 'c.ts']]],
        ['@muirjs/a:mutate-test-code', [['d.ts']]],
        ['e2e:mutate-src', [['e.ts']]],
      ]),
    );
  });

  muirTestEach([
    ['a list', [['a.ts']]],
    ['a project that maps to a list', { '@muirjs/a': [['a.ts']] }],
    ['a config with no shard', { '@muirjs/a': { src: [] } }],
    ['a config whose shards are patterns', { '@muirjs/a': { src: ['a.ts'] } }],
    ['an empty shard', { '@muirjs/a': { src: [['a.ts'], []] } }],
    ['a pattern that is not a string', { '@muirjs/a': { src: [['a.ts', 1]] } }],
  ])('throws on %s', (_title, json) => {
    assert.throws(() => muirParseShardCuts(json), {
      message:
        'mutation-shards.json must map each project to its configs, and each config to a list of shards, each a list of mutate patterns',
    });
  });
});

describe('muirReadStrykerConfig', () => {
  muirTestEach([
    ['packages/a/stryker.config.mjs', '@muirjs/a.src', '@muirjs/a', 'src'],
    [
      'packages/a/stryker.test-code.config.mjs',
      '@muirjs/a.test-code',
      '@muirjs/a',
      'test-code',
    ],
    ['e2e/stryker.config.mjs', 'e2e.src', 'e2e', 'src'],
  ])(
    'reads %s with the report %s as project %s and config %s',
    (file, reportName, project, config) => {
      assert.deepEqual(
        muirReadStrykerConfig(file, loadedConfig(['a.ts'], reportName)),
        { file, project, config, mutate: ['a.ts'] },
      );
    },
  );

  muirTestEach([
    ['no default export', 'packages/a/stryker.config.mjs', {}],
    [
      'no mutate list',
      'packages/a/stryker.config.mjs',
      loadedConfig('a.ts', '@muirjs/a.src'),
    ],
    [
      'a mutate pattern that is not a string',
      'packages/a/stryker.config.mjs',
      loadedConfig(['a.ts', 1], '@muirjs/a.src'),
    ],
    [
      'no JSON report',
      'packages/a/stryker.config.mjs',
      { default: { mutate: ['a.ts'] } },
    ],
    [
      'a JSON report of another config',
      'packages/a/stryker.config.mjs',
      loadedConfig(['a.ts'], '@muirjs/a.test-code'),
    ],
    [
      'a JSON report outside reports/mutation',
      'packages/a/stryker.config.mjs',
      {
        default: {
          mutate: ['a.ts'],
          jsonReporter: { fileName: 'out/reports/mutation/@muirjs/a.src.json' },
        },
      },
    ],
    [
      'a report that is not JSON',
      'packages/a/stryker.config.mjs',
      {
        default: {
          mutate: ['a.ts'],
          jsonReporter: { fileName: 'reports/mutation/@muirjs/a.src.json.gz' },
        },
      },
    ],
  ])('throws on a config with %s', (_title, file, loaded) => {
    assert.throws(() => muirReadStrykerConfig(file, loaded), {
      message:
        'packages/a/stryker.config.mjs needs a mutate list and the JSON report reports/mutation/<project>.src.json',
    });
  });

  it('names the config of the file it throws on', () => {
    assert.throws(
      () => muirReadStrykerConfig('e2e/stryker.test-code.config.mjs', {}),
      {
        message:
          'e2e/stryker.test-code.config.mjs needs a mutate list and the JSON report reports/mutation/<project>.test-code.json',
      },
    );
  });
});

describe('muirStrykerConfigFiles', () => {
  it('lists every Stryker config in the workspace, sorted', () => {
    assert.deepEqual(
      muirStrykerConfigFiles(workspaceRoot),
      configs.map(({ file }) => file).toSorted(),
    );
  });

  it('leaves out the configs under dot folders and the folders that hold no workspace config, and joins paths with a slash', (t) => {
    const root = mkdtempSync(join(tmpdir(), 'mutation-matrix-'));
    t.after(() => {
      rmSync(root, { recursive: true, force: true });
    });
    [
      'node_modules',
      'e2e/fixtures',
      'spikes',
      'tools/packed-demo',
      '.scratch',
      '.claude',
      '.nx',
      'dist',
      'reports',
      'packages/a',
      'packages/a/nested',
      'e2e',
    ].forEach((dir) => {
      mkdirSync(join(root, dir), { recursive: true });
      writeFileSync(join(root, dir, 'stryker.config.mjs'), '');
    });

    assert.deepEqual(muirStrykerConfigFiles(root), [
      'e2e/stryker.config.mjs',
      'packages/a/nested/stryker.config.mjs',
      'packages/a/stryker.config.mjs',
    ]);
  });
});

// The run of mutation-matrix.cli.ts for this workspace. A failed run leaves the matrix empty, and the first test of
// the workspace's matrix fails.
function workspaceMatrix() {
  const cliRun = spawnSync(
    process.execPath,
    [
      '--conditions=@muirjs/source',
      join(import.meta.dirname, 'mutation-matrix.cli.ts'),
    ],
    {
      encoding: 'utf8',
      windowsHide: true,
      // Nx sets FORCE_COLOR, and Node warns on stderr when NO_COLOR is set beside it.
      env: { ...process.env, NO_COLOR: undefined },
    },
  );
  const cliOutput: unknown =
    cliRun.status === 0 ? JSON.parse(cliRun.stdout) : undefined;
  const cliInclude = muirIsRecord(cliOutput) ? cliOutput['include'] : undefined;
  const matrix = (Array.isArray(cliInclude) ? cliInclude : []).filter(
    isMatrixRow,
  );

  return { cliRun, cliInclude, matrix };
}

function isMatrixRow(row: unknown): row is MuirMutationMatrixRow {
  return (
    muirIsRecord(row) &&
    ['project', 'config', 'slug', 'root', 'mutated'].every(
      (key) => typeof row[key] === 'string',
    ) &&
    ['shard', 'mutate'].every((key) =>
      ['string', 'undefined'].includes(typeof row[key]),
    )
  );
}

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

// Each file a shard takes part of, with its line ranges in order.
function splitFiles(
  matrix: readonly MuirMutationMatrixRow[],
): [string, LineRange[]][] {
  return [
    ...Map.groupBy(
      matrix.flatMap(({ mutate }) =>
        (mutate?.split(',') ?? []).flatMap(
          (pattern) => lineRangeOf(pattern) ?? [],
        ),
      ),
      ({ file }) => file,
    ),
  ].map(([file, ranges]) => [
    file,
    ranges.toSorted((a, b) => a.start - b.start),
  ]);
}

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

// The CLI runs inside this test, not as the file loads, and its tables are subtest tables, built from its output. The
// siryn-node-test runner counts what a file reaches as it loads as reached outside tests, so a CLI run at load made
// 163 of mutation-matrix.ts's 171 mutants rerun this whole file with the CLI (1079-1510 s of the eslint-rules mutation
// run in CI). Inside a test, the CLI's reach is credited to this test, and a mutant that a unit test above kills ends
// before the CLI runs (144-161 s).
it("the workspace's mutation matrix", async (t) => {
  const { cliRun, cliInclude, matrix } = workspaceMatrix();

  await t.test(
    'is printed by mutation-matrix.cli.ts with every field of every row',
    () => {
      assert.deepEqual(
        {
          status: cliRun.status,
          stderr: cliRun.stderr,
          rows: Array.isArray(cliInclude) ? cliInclude.length : undefined,
        },
        { status: 0, stderr: '', rows: matrix.length },
      );
    },
  );

  await t.test(
    'runs each Stryker config, counting the shards of a config as one',
    () => {
      assert.deepEqual(
        [...new Set(matrix.map(muirRunKey))].toSorted(),
        configs.map(muirRunKey).toSorted(),
      );
    },
  );

  const shardedRuns = [...Map.groupBy(matrix, muirRunKey)].filter(([, rows]) =>
    rows.some(({ shard }) => shard !== undefined),
  );

  await muirTestEach(shardedRuns)(
    'the shards of %s mutate each file of its config once',
    { parent: t },
    (key, rows) => {
      const config = configs.find((candidate) => muirRunKey(candidate) === key);
      assert.ok(config, `${key} has no Stryker config`);
      const shardMutates = rows.map(({ mutate }) => mutate?.split(',') ?? []);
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
        expandGlobs(config.mutate).toSorted(),
      );
    },
  );

  const fileRanges = splitFiles(matrix);

  await muirTestEach(fileRanges)(
    '%s is split into line ranges from line 1 to past its end, without a gap or an overlap',
    { parent: t },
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
  await muirTestEach(fileRanges)(
    '%s is cut only between two top-level statements or two members of a top-level class',
    { parent: t },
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

function fieldOf(value: unknown, ...keys: readonly string[]): unknown {
  return keys.reduce<unknown>(
    (current, key) => (muirIsRecord(current) ? current[key] : undefined),
    value,
  );
}

describe('ci.yml', () => {
  const jobs = fieldOf(
    parse(
      readFileSync(join(workspaceRoot, '.github/workflows/ci.yml'), 'utf8'),
    ),
    'jobs',
  );
  const planSteps = fieldOf(jobs, 'plan', 'steps');

  it("runs the mutation job on the plan job's matrix", () => {
    assert.deepEqual(
      {
        needs: fieldOf(jobs, 'mutation', 'needs'),
        matrix: fieldOf(jobs, 'mutation', 'strategy', 'matrix'),
        output: fieldOf(jobs, 'plan', 'outputs', 'matrix'),
      },
      {
        needs: 'plan',
        matrix: '${{ fromJSON(needs.plan.outputs.matrix) }}',
        output: '${{ steps.matrix.outputs.matrix }}',
      },
    );
  });

  it('computes the matrix with mutation-matrix.cli.ts', () => {
    const step: unknown = Array.isArray(planSteps)
      ? planSteps.find(
          (candidate: unknown) => fieldOf(candidate, 'id') === 'matrix',
        )
      : undefined;

    assert.match(
      String(fieldOf(step, 'run')),
      /node --conditions=@muirjs\/source tools\/eslint-rules\/mutation-matrix\.cli\.ts\)\n.*"matrix=\$matrix" >> "\$GITHUB_OUTPUT"/,
    );
  });

  it('makes the CI result job, which the ruleset requires, need every other job', () => {
    const others = muirIsRecord(jobs)
      ? Object.keys(jobs).filter((name) => name !== 'result')
      : [];
    const steps = fieldOf(jobs, 'result', 'steps');
    const step: unknown = Array.isArray(steps) ? steps[0] : undefined;

    assert.deepEqual(
      {
        name: fieldOf(jobs, 'result', 'name'),
        if: fieldOf(jobs, 'result', 'if'),
        needs: fieldOf(jobs, 'result', 'needs'),
        failsOn: fieldOf(step, 'if'),
        exits: /^exit 1$/m.test(String(fieldOf(step, 'run'))),
      },
      {
        name: 'CI result',
        if: 'always()',
        needs: others,
        failsOn:
          "contains(needs.*.result, 'failure') || contains(needs.*.result, 'cancelled')",
        exits: true,
      },
    );
  });

  it("runs a browser row in the browser job's Playwright image, and every other row on the runner", () => {
    const browserImage = String(fieldOf(jobs, 'browser', 'container', 'image'));

    assert.equal(
      String(fieldOf(jobs, 'mutation', 'container', 'image')),
      `\${{ matrix.browser && '${browserImage}' || '' }}`,
    );
  });
});

describe('the Playwright image', () => {
  const workflows = ['ci.yml', 'mutation.yml'].map((name) =>
    readFileSync(join(workspaceRoot, '.github/workflows', name), 'utf8'),
  );
  const root: unknown = JSON.parse(
    readFileSync(join(workspaceRoot, 'package.json'), 'utf8'),
  );
  const playwright = String(
    fieldOf(root, 'devDependencies', '@playwright/test'),
  );

  it('is one image in every workflow, of the Playwright version the workspace pins', () => {
    assert.deepEqual(
      [
        ...new Set(
          workflows.flatMap((text) =>
            [...text.matchAll(/mcr\.microsoft\.com\/playwright:[^\s']+/g)].map(
              ([image]) => image,
            ),
          ),
        ),
      ],
      [
        `mcr.microsoft.com/playwright:v${playwright}-noble@sha256:47b510dd9230bf0b9bfc9b20102241e577ea7a99334ab4c3ca19f19770e9b8ea`,
      ],
    );
  });
});
