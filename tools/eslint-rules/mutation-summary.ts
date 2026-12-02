import { muirParseReport } from './stryker-report.ts';

// Pending has no column: it does not appear in a finished report.
const statuses = [
  'Killed',
  'Survived',
  'Timeout',
  'NoCoverage',
  'RuntimeError',
  'CompileError',
  'Ignored',
];

const listedLimit = 50;
const replacementLimit = 80;

/** A replacement as a code span in a table cell: on one line, its pipes escaped, cut after 80 characters. */
function replacementCell(replacement: string | undefined): string {
  if (replacement === undefined || replacement === '') {
    return '';
  }

  const flat = replacement.replaceAll(/\s+/g, ' ');
  const cut =
    flat.length > replacementLimit
      ? `${flat.slice(0, replacementLimit)}…`
      : flat;
  const fence = cut.includes('`') ? '``' : '`';

  return `${fence} ${cut.replaceAll('|', '\\|')} ${fence}`;
}

/** The Survived and NoCoverage mutants, which lower the score, by file, line and column; at most 50 of them. */
function undetectedSection(
  files: ReturnType<typeof muirParseReport>,
): string[] {
  const undetected = files
    .flatMap(([file, mutants]) =>
      mutants
        .filter(
          ({ status }) => status === 'Survived' || status === 'NoCoverage',
        )
        .map((mutant) => ({ file, ...mutant })),
    )
    .sort(
      (a, b) =>
        a.file.localeCompare(b.file) || a.line - b.line || a.column - b.column,
    );

  if (undetected.length === 0) {
    return [];
  }

  const unlisted = undetected.length - listedLimit;

  return [
    '#### Undetected mutants',
    '',
    '| Status | Location | Mutator | Replacement |',
    '| --- | --- | --- | --- |',
    ...undetected
      .slice(0, listedLimit)
      .map(
        ({ status, file, line, column, mutatorName, replacement }) =>
          `| ${status} | \`${file}:${line}:${column}\` | ${mutatorName} | ${replacementCell(replacement)} |`,
      ),
    '',
    ...(unlisted > 0
      ? [
          `Not listed: ${unlisted} more. The uploaded mutation report has every mutant.`,
          '',
        ]
      : []),
  ];
}

/**
 * A Markdown section for a GitHub job summary: the mutation score of Stryker's JSON report, its mutants per status, and
 * the undetected mutants. The score is Stryker's: Killed and Timeout mutants out of those plus Survived and NoCoverage
 * ones.
 */
export function muirMutationSummary(title: string, report: unknown): string {
  const files = muirParseReport(report);
  const found = files.flatMap(([, mutants]) =>
    mutants.map(({ status }) => status),
  );
  const count = (status: string): number =>
    found.filter((each) => each === status).length;
  const detected = count('Killed') + count('Timeout');
  const valid = detected + count('Survived') + count('NoCoverage');
  const score = valid === 0 ? 'n/a' : ((detected / valid) * 100).toFixed(2);

  return [
    `### Mutation score: ${title}`,
    '',
    `| Mutation score | ${statuses.join(' | ')} |`,
    `| ${['---:', ...statuses.map(() => '---:')].join(' | ')} |`,
    `| ${[score, ...statuses.map(count)].join(' | ')} |`,
    '',
    ...undetectedSection(files),
  ].join('\n');
}
