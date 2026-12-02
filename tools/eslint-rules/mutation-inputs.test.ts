import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, type TestContext } from 'node:test';

import { muirTestEach } from '@muirjs/madrox-node-test';
import { parse } from 'yaml';
import {
  type MuirMutationRowFiles,
  type MuirWorkspaceFiles,
  muirInputsDigest,
  muirMutatedFiles,
  muirOutsideInputs,
} from './mutation-inputs.ts';
import { muirIsRecord } from './stryker-report.ts';

/** A glob that answers each pattern from `table` and fails the test on any other. */
function globOf(
  table: Readonly<Record<string, readonly string[]>>,
): MuirWorkspaceFiles['glob'] {
  return (patterns) => {
    assert.deepEqual(
      patterns.filter((pattern) => table[pattern] === undefined),
      [],
      'globbed patterns the test has no files for',
    );

    return patterns.flatMap((pattern) => table[pattern] ?? []);
  };
}

describe('muirMutatedFiles', () => {
  it('gives the files the patterns match, less those a negated pattern matches', () => {
    assert.deepEqual(
      muirMutatedFiles(
        'tools/a/*.ts,!tools/a/*.test.ts,!tools/a/*.fixtures.ts',
        globOf({
          'tools/a/*.ts': [
            'tools/a/a.ts',
            'tools/a/a.fixtures.ts',
            'tools/a/a.test.ts',
          ],
          'tools/a/*.test.ts': ['tools/a/a.test.ts'],
          'tools/a/*.fixtures.ts': ['tools/a/a.fixtures.ts'],
        }),
      ),
      new Set(['tools/a/a.ts']),
    );
  });

  it('names the whole file of a pattern that takes lines of it', () => {
    assert.deepEqual(
      muirMutatedFiles(
        'packages/a/src/b.ts:1-20,packages/a/src/c.ts:21-99999',
        globOf({
          'packages/a/src/b.ts': ['packages/a/src/b.ts'],
          'packages/a/src/c.ts': ['packages/a/src/c.ts'],
        }),
      ),
      new Set(['packages/a/src/b.ts', 'packages/a/src/c.ts']),
    );
  });

  it('keeps a pattern whose line numbers are not at its end', () => {
    assert.deepEqual(
      muirMutatedFiles(
        'packages/a/src/v:1-2/*.ts',
        globOf({ 'packages/a/src/v:1-2/*.ts': ['packages/a/src/v:1-2/a.ts'] }),
      ),
      new Set(['packages/a/src/v:1-2/a.ts']),
    );
  });
});

describe('muirOutsideInputs', () => {
  it('keeps the input files that the row neither mutates nor runs as tests', () => {
    assert.deepEqual(
      muirOutsideInputs(
        [
          'packages/a/src/a.ts',
          'packages/a/test/a.test.ts',
          'packages/a/test/support/tree.ts',
          'packages/a/package.json',
          'packages/b/src/b.ts',
          'packages/b/test/b.test.ts',
          'stryker.base.mjs',
        ],
        'packages/a',
        new Set(['packages/a/src/a.ts']),
      ),
      [
        'packages/a/test/support/tree.ts',
        'packages/a/package.json',
        'packages/b/src/b.ts',
        'packages/b/test/b.test.ts',
        'stryker.base.mjs',
      ],
    );
  });
});

const row: MuirMutationRowFiles = {
  root: 'packages/a',
  mutated: 'packages/a/src/**/*.ts',
};
const globs = {
  'packages/a/src/**/*.ts': ['packages/a/src/a.ts'],
  'packages/a/src/*.ts': ['packages/a/src/a.ts'],
};
const inputs = {
  files: ['packages/a/src/a.ts', 'packages/b/src/b.ts'],
  external: ['npm:b@2.0.0', 'npm:a@1.0.0'],
};
const contents = new Map([
  ['packages/a/src/a.ts', 'a'],
  ['packages/b/src/b.ts', 'b'],
]);

function digestOf(
  nxInputs: unknown,
  read: ReadonlyMap<string, string> = contents,
  of: MuirMutationRowFiles = row,
): string {
  return muirInputsDigest(nxInputs, of, {
    read: (file) => {
      const text = read.get(file);
      assert.notEqual(
        text,
        undefined,
        `read ${file}, which the test has no text for`,
      );

      return text ?? '';
    },
    glob: globOf(globs),
  });
}

const changes: readonly (readonly [
  string,
  unknown,
  ReadonlyMap<string, string>,
  MuirMutationRowFiles,
])[] = [
  [
    'an outside file',
    inputs,
    new Map([...contents, ['packages/b/src/b.ts', 'b2']]),
    row,
  ],
  [
    'the name of an outside file',
    { ...inputs, files: ['packages/a/src/a.ts', 'packages/c/src/b.ts'] },
    new Map([...contents, ['packages/c/src/b.ts', 'b']]),
    row,
  ],
  [
    'an external dependency',
    { ...inputs, external: ['npm:a@1.0.1', 'npm:b@2.0.0'] },
    contents,
    row,
  ],
  [
    'the patterns the row mutates',
    inputs,
    contents,
    { ...row, mutated: 'packages/a/src/*.ts' },
  ],
];

const malformed: readonly (readonly [string, unknown])[] = [
  ['no files list', { external: [] }],
  ['a file that is not a string', { files: [1], external: [] }],
  ['no external list', { files: [] }],
  ['not an object', []],
];

describe('muirInputsDigest', () => {
  it('gives a SHA-256 in hex', () => {
    assert.match(digestOf(inputs), /^[0-9a-f]{64}$/);
  });

  it('gives the same digest for the same inputs in another order', () => {
    assert.equal(
      digestOf({
        files: inputs.files.toReversed(),
        external: inputs.external.toReversed(),
      }),
      digestOf(inputs),
    );
  });

  muirTestEach(changes)('changes with %s', (_, changed, read, of) => {
    assert.notEqual(digestOf(changed, read, of), digestOf(inputs));
  });

  it('does not change with a file the row mutates', () => {
    assert.equal(
      digestOf(inputs, new Map([...contents, ['packages/a/src/a.ts', 'a2']])),
      digestOf(inputs),
    );
  });

  it('does not join a file name and its text into another pair', () => {
    assert.notEqual(
      digestOf(
        { files: ['packages/b/src/ab'], external: [] },
        new Map([['packages/b/src/ab', 'c']]),
      ),
      digestOf(
        { files: ['packages/b/src/a'], external: [] },
        new Map([['packages/b/src/a', 'bc']]),
      ),
    );
  });

  muirTestEach(malformed)('rejects Nx inputs with %s', (_, nxInputs) => {
    assert.throws(() => digestOf(nxInputs), {
      message:
        'The Nx inputs need a files list and an external list, as `nx show target inputs --json` prints them.',
    });
  });
});

function fieldOf(value: unknown, ...keys: readonly string[]): unknown {
  return keys.reduce<unknown>(
    (current, key) => (muirIsRecord(current) ? current[key] : undefined),
    value,
  );
}

const workspaceRoot = join(import.meta.dirname, '..', '..');

describe('ci.yml', () => {
  it("keys each mutation row's incremental file on the digest of its Nx inputs", () => {
    const steps: unknown = fieldOf(
      parse(
        readFileSync(join(workspaceRoot, '.github/workflows/ci.yml'), 'utf8'),
      ),
      'jobs',
      'mutation',
      'steps',
    );
    const key: unknown = Array.isArray(steps)
      ? steps.find((step: unknown) => fieldOf(step, 'id') === 'key')
      : undefined;

    assert.deepEqual(
      {
        env: fieldOf(key, 'env'),
        run: String(fieldOf(key, 'run')).split('\n').slice(0, 2),
      },
      {
        env: {
          TARGET: '${{ matrix.project }}:mutate-${{ matrix.config }}',
          ROOT: '${{ matrix.root }}',
          MUTATED: '${{ matrix.mutated }}',
          NODE_VERSION: '${{ steps.node.outputs.node-version }}',
        },
        run: [
          'npx nx show target inputs "$TARGET" --json > "$RUNNER_TEMP/inputs.json"',
          'inputs=$(node tools/eslint-rules/mutation-inputs.cli.ts "$RUNNER_TEMP/inputs.json" "$ROOT" "$MUTATED")',
        ],
      },
    );
  });
});

const script = join(import.meta.dirname, 'mutation-inputs.cli.ts');

function runInputs(args: readonly string[]): {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
} {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [script, ...args],
    // From outside the workspace, as the CLI reads its files from the workspace root wherever it runs.
    { encoding: 'utf8', windowsHide: true, cwd: tmpdir() },
  );

  return { code: status, stdout, stderr };
}

async function writeInputs(t: TestContext, nxInputs: unknown): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'muir-mutation-inputs-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'inputs.json');
  await writeFile(path, JSON.stringify(nxInputs));

  return path;
}

describe('mutation-inputs.cli.ts', () => {
  it('prints the digest of the workspace files that the Nx inputs file lists, less those the row mutates', async (t) => {
    const workspaceInputs = {
      files: ['nx.json', 'tools/eslint-rules/mutation-inputs.ts'],
      external: ['npm:typescript@6.0.0'],
    };
    const inputsFile = await writeInputs(t, workspaceInputs);

    assert.deepEqual(
      runInputs([
        inputsFile,
        'tools/eslint-rules',
        'tools/eslint-rules/mutation-*.ts,!tools/eslint-rules/*.test.ts',
      ]),
      {
        code: 0,
        stdout: muirInputsDigest(
          { files: ['nx.json'], external: workspaceInputs.external },
          {
            root: 'tools/eslint-rules',
            mutated:
              'tools/eslint-rules/mutation-*.ts,!tools/eslint-rules/*.test.ts',
          },
          {
            read: (file) => readFileSync(join(workspaceRoot, file)),
            glob: () => [],
          },
        ),
        stderr: '',
      },
    );
  });

  muirTestEach([
    ['no arguments', []],
    ['no mutated patterns', ['inputs.json', 'packages/a']],
  ])('exits 1 with its usage when given %s', (_, args) => {
    const { code, stdout, stderr } = runInputs(args);

    assert.deepEqual(
      {
        code,
        stdout,
        usage:
          /^Error: Usage: node tools\/eslint-rules\/mutation-inputs\.cli\.ts <inputs\.json> <root> <mutated>$/m.test(
            stderr,
          ),
      },
      { code: 1, stdout: '', usage: true },
    );
  });
});
