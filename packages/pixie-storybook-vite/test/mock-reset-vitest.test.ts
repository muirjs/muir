import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { it } from 'node:test';
import { fileURLToPath } from 'node:url';

const fixture = fileURLToPath(
  new URL('fixtures/module-mocks/', import.meta.url),
);
const vitest = join(
  dirname(createRequire(import.meta.url).resolve('vitest/package.json')),
  'vitest.mjs',
);

interface StoryResult {
  readonly title: string;
  readonly status: string;
}

function storyResults(report: unknown): StoryResult[] {
  const files: unknown =
    report instanceof Object ? Reflect.get(report, 'testResults') : undefined;

  return (Array.isArray(files) ? files : []).flatMap((file: unknown) => {
    const tests: unknown =
      file instanceof Object
        ? Reflect.get(file, 'assertionResults')
        : undefined;

    return (Array.isArray(tests) ? tests : []).map((test: unknown) => ({
      title: String(
        test instanceof Object ? Reflect.get(test, 'fullName') : test,
      ),
      status: String(
        test instanceof Object ? Reflect.get(test, 'status') : test,
      ),
    }));
  });
}

// The first story stubs a module mock spy and the second expects the original; Storybook's own reset only clears the
// spy, so the second story passes only when the setup module resets it before each story.
it('resets module mock spies between two stories in a Vitest run, in happy-dom and in jsdom', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'muir-pixie-vitest-'));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  const reportFile = join(dir, 'report.json');
  const run = spawnSync(
    process.execPath,
    [
      vitest,
      'run',
      '--config',
      'vitest.config.ts',
      '--reporter=json',
      `--outputFile=${reportFile}`,
    ],
    { cwd: fixture, encoding: 'utf8', windowsHide: true },
  );
  const report: unknown = existsSync(reportFile)
    ? JSON.parse(readFileSync(reportFile, 'utf8'))
    : undefined;

  assert.deepEqual(
    {
      status: run.status,
      stories: storyResults(report).toSorted((a, b) =>
        a.title.localeCompare(b.title),
      ),
    },
    {
      status: 0,
      stories: [
        { title: 'Original', status: 'passed' },
        { title: 'Original', status: 'passed' },
        { title: 'Stubbed', status: 'passed' },
        { title: 'Stubbed', status: 'passed' },
      ],
    },
    `${run.stdout}\n${run.stderr}\n${JSON.stringify(report).slice(0, 4000)}`,
  );
});
