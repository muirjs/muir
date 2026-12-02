import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, type TestContext } from 'node:test';

import { muirTestEach } from '@muirjs/madrox-node-test';
import { muirMutationSummary } from './mutation-summary.ts';

function mutant(status: string): object {
  return {
    id: '1',
    mutatorName: 'BlockStatement',
    status,
    location: { start: { line: 1, column: 1 } },
  };
}

function reportOf(...statuses: readonly string[]): object {
  return {
    schemaVersion: '1.0',
    files: { 'src/a.ts': { mutants: statuses.map(mutant) } },
  };
}

const header = [
  '| Mutation score | Killed | Survived | Timeout | NoCoverage | RuntimeError | CompileError | Ignored |',
  '| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
];

function summaryOf(
  title: string,
  row: string,
  undetected: readonly string[] = [],
): string {
  return [
    `### Mutation score: ${title}`,
    '',
    ...header,
    row,
    '',
    ...(undetected.length === 0
      ? []
      : [
          '#### Undetected mutants',
          '',
          '| Status | Location | Mutator | Replacement |',
          '| --- | --- | --- | --- |',
          ...undetected,
          '',
        ]),
  ].join('\n');
}

/** The row of a mutant `mutant()` builds, which has no replacement. */
function undetectedRow(status: string, file = 'src/a.ts'): string {
  return `| ${status} | \`${file}:1:1\` | BlockStatement |  |`;
}

function located(
  status: string,
  line: number,
  column: number,
  replacement?: string,
): object {
  return {
    id: `${line}:${column}`,
    mutatorName: 'ConditionalExpression',
    status,
    location: { start: { line, column } },
    ...(replacement === undefined ? {} : { replacement }),
  };
}

describe('the undetected mutants of muirMutationSummary', () => {
  it('lists each Survived and NoCoverage mutant by file, line and column, with its mutator and replacement', () => {
    const report = {
      files: {
        'src/b.ts': {
          // An earlier line and column than src/a.ts's mutants, so only the file puts it last.
          mutants: [
            located('Survived', 1, 1, 'false'),
            located('Killed', 2, 1, 'true'),
          ],
        },
        'src/a.ts': {
          mutants: [
            located('NoCoverage', 4, 7, 'true'),
            located('Survived', 4, 2, '""'),
            located('Timeout', 2, 1, 'true'),
          ],
        },
      },
    };

    assert.equal(
      muirMutationSummary('t', report),
      summaryOf('t', '| 40.00 | 1 | 2 | 1 | 1 | 0 | 0 | 0 |', [
        '| Survived | `src/a.ts:4:2` | ConditionalExpression | ` "" ` |',
        '| NoCoverage | `src/a.ts:4:7` | ConditionalExpression | ` true ` |',
        '| Survived | `src/b.ts:1:1` | ConditionalExpression | ` false ` |',
      ]),
    );
  });

  muirTestEach([
    ['a pipe, escaped for the table', 'a || b', '` a \\|\\| b `'],
    ['line breaks, as spaces', 'if (a) {\n  b();\n}', '` if (a) { b(); } `'],
    ['a backtick, in a double-backtick code span', 'x`y', '`` x`y ``'],
    [
      'more than 80 characters, cut after 80',
      'a'.repeat(81),
      `\` ${'a'.repeat(80)}… \``,
    ],
    ['80 characters, whole', 'a'.repeat(80), `\` ${'a'.repeat(80)} \``],
    ['nothing, as an empty cell', '', ''],
  ])('writes a replacement with %s', (_, replacement, cell) => {
    const report = {
      files: {
        'src/a.ts': { mutants: [located('Survived', 1, 1, replacement)] },
      },
    };

    assert.equal(
      muirMutationSummary('t', report),
      summaryOf('t', '| 0.00 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |', [
        `| Survived | \`src/a.ts:1:1\` | ConditionalExpression | ${cell} |`,
      ]),
    );
  });

  muirTestEach([
    [
      51,
      50,
      [
        '',
        'Not listed: 1 more. The uploaded mutation report has every mutant.',
        '',
      ],
    ],
    [
      50,
      50,
      [
        '| Survived | `src/a.ts:49:1` | ConditionalExpression | ` x ` |',
        '| Survived | `src/a.ts:50:1` | ConditionalExpression | ` x ` |',
        '',
      ],
    ],
  ])(
    'lists at most 50 of %i undetected mutants, and says how many more the report holds',
    (count, rows, end) => {
      const report = {
        files: {
          'src/a.ts': {
            mutants: Array.from({ length: count }, (_, index) =>
              located('Survived', index + 1, 1, 'x'),
            ),
          },
        },
      };
      const lines = muirMutationSummary('t', report).split('\n');

      assert.deepEqual(
        {
          rows: lines.filter((line) => line.startsWith('| Survived |')).length,
          end: lines.slice(-3),
        },
        { rows, end },
      );
    },
  );
});

describe('muirMutationSummary', () => {
  it('counts the mutants of every file per status, in the order Killed, Survived, Timeout, NoCoverage, RuntimeError, CompileError, Ignored', () => {
    const report = {
      files: {
        'src/a.ts': {
          mutants: [
            'Killed',
            'Survived',
            'Timeout',
            'NoCoverage',
            'RuntimeError',
            'CompileError',
          ].map(mutant),
        },
        'src/b.ts': {
          mutants: [
            'Killed',
            'Killed',
            'Timeout',
            'NoCoverage',
            'NoCoverage',
            'NoCoverage',
          ].map(mutant),
        },
        'src/c.ts': {
          mutants: [
            'CompileError',
            'CompileError',
            'RuntimeError',
            'Ignored',
            'Ignored',
          ].map(mutant),
        },
      },
    };

    assert.equal(
      muirMutationSummary('p:mutate-src', report),
      summaryOf('p:mutate-src', '| 50.00 | 3 | 1 | 2 | 4 | 2 | 3 | 2 |', [
        undetectedRow('Survived'),
        undetectedRow('NoCoverage'),
        undetectedRow('NoCoverage', 'src/b.ts'),
        undetectedRow('NoCoverage', 'src/b.ts'),
        undetectedRow('NoCoverage', 'src/b.ts'),
      ]),
    );
  });

  muirTestEach([
    [
      'every mutant is killed',
      ['Killed', 'Killed'],
      '| 100.00 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |',
      [],
    ],
    [
      'a Timeout mutant counts as detected',
      ['Timeout'],
      '| 100.00 | 0 | 0 | 1 | 0 | 0 | 0 | 0 |',
      [],
    ],
    [
      'a Survived mutant counts as undetected',
      ['Killed', 'Survived'],
      '| 50.00 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |',
      [undetectedRow('Survived')],
    ],
    [
      'a NoCoverage mutant counts as undetected',
      ['NoCoverage', 'Timeout', 'Killed'],
      '| 66.67 | 1 | 0 | 1 | 1 | 0 | 0 | 0 |',
      [undetectedRow('NoCoverage')],
    ],
    [
      'RuntimeError, CompileError and Ignored mutants stay out of the score',
      ['Killed', 'RuntimeError', 'CompileError', 'Ignored'],
      '| 100.00 | 1 | 0 | 0 | 0 | 1 | 1 | 1 |',
      [],
    ],
    [
      'only one mutant survives',
      ['Survived'],
      '| 0.00 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |',
      [undetectedRow('Survived')],
    ],
    [
      'no mutant has a score',
      ['RuntimeError', 'Ignored'],
      '| n/a | 0 | 0 | 0 | 0 | 1 | 0 | 1 |',
      [],
    ],
    [
      'the report has no mutants',
      [],
      '| n/a | 0 | 0 | 0 | 0 | 0 | 0 | 0 |',
      [],
    ],
  ])(
    'writes the score Stryker reports when %s',
    (_, statuses, row, undetected) => {
      assert.equal(
        muirMutationSummary('t', reportOf(...statuses)),
        summaryOf('t', row, undetected),
      );
    },
  );

  muirTestEach([
    ['no object', 'report'],
    ['no files object', {}],
    ['an array for files', { files: [] }],
    ['a file that is no object', { files: { 'src/a.ts': [] } }],
    [
      'a file without a mutants array',
      { files: { 'src/a.ts': { mutants: {} } } },
    ],
    [
      'a mutant that is no object',
      { files: { 'src/a.ts': { mutants: ['Killed'] } } },
    ],
    ['a mutant without a status', { files: { 'src/a.ts': { mutants: [{}] } } }],
    [
      'a mutant with a status that is no string',
      { files: { 'src/a.ts': { mutants: [{ status: 1 }] } } },
    ],
    [
      'a mutant with a replacement that is no string',
      {
        files: {
          'src/a.ts': { mutants: [{ ...mutant('Survived'), replacement: 1 }] },
        },
      },
    ],
  ])('rejects a report with %s', (_, report) => {
    assert.throws(() => muirMutationSummary('t', report), {
      message:
        "The mutation report does not match Stryker's JSON report schema.",
    });
  });
});

const script = join(import.meta.dirname, 'mutation-summary.cli.ts');

function runSummary(args: readonly string[]): {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
} {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [script, ...args],
    {
      encoding: 'utf8',
      windowsHide: true,
    },
  );

  return { code: status, stdout, stderr };
}

async function writeReport(t: TestContext, report: unknown): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'muir-mutation-summary-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'report.json');
  await writeFile(path, JSON.stringify(report));

  return path;
}

describe('mutation-summary.cli.ts', () => {
  it('prints the summary of the report file under the title', async (t) => {
    const reportFile = await writeReport(t, reportOf('Killed', 'Survived'));

    assert.deepEqual(runSummary([reportFile, 'p:mutate-test-code']), {
      code: 0,
      stdout: summaryOf(
        'p:mutate-test-code',
        '| 50.00 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |',
        [undetectedRow('Survived')],
      ),
      stderr: '',
    });
  });

  muirTestEach([
    ['no arguments', []],
    ['no title', ['report.json']],
  ])('exits 1 with its usage when given %s', (_, args) => {
    const { code, stdout, stderr } = runSummary(args);

    assert.deepEqual(
      {
        code,
        stdout,
        usage:
          /^Error: Usage: node tools\/eslint-rules\/mutation-summary\.cli\.ts <report\.json> <title>$/m.test(
            stderr,
          ),
      },
      { code: 1, stdout: '', usage: true },
    );
  });
});
