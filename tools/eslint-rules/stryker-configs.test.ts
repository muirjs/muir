import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';

import { muirTestEach } from '@muirjs/madrox-node-test';
import { parse } from 'yaml';
import {
  configs,
  type StrykerConfigRow,
  workspaceRoot,
} from './stryker-configs.fixtures.ts';
import { muirIsRecord } from './stryker-report.ts';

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

// The minutes a CI job may take; a job that grows past them fails. ci.yml says why the mutation job gets more.
const jobMinutes = 15;
const mutationJobMinutes = 30;

async function loadConfig(file: string): Promise<Record<string, unknown>> {
  const module: unknown = await import(
    pathToFileURL(join(workspaceRoot, file)).href
  );
  const config = muirIsRecord(module) ? module['default'] : undefined;
  assert.ok(muirIsRecord(config), `${file} has no default export object`);

  return config;
}

describe('Stryker configs', () => {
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

describe('CI job time', () => {
  it(`stops the mutation job of ci.yml after ${mutationJobMinutes} minutes and every other job after at most ${jobMinutes}`, () => {
    const workflow: unknown = parse(
      readFileSync(join(workspaceRoot, '.github/workflows/ci.yml'), 'utf8'),
    );
    const jobs = muirIsRecord(workflow) ? workflow['jobs'] : undefined;
    assert.ok(muirIsRecord(jobs), 'ci.yml has no jobs');

    assert.equal(
      muirIsRecord(jobs['mutation'])
        ? jobs['mutation']['timeout-minutes']
        : undefined,
      mutationJobMinutes,
    );
    assert.deepEqual(
      Object.entries(jobs).filter(([name, job]) => {
        const timeout = muirIsRecord(job) ? job['timeout-minutes'] : undefined;

        return (
          name !== 'mutation' &&
          (typeof timeout !== 'number' || timeout > jobMinutes)
        );
      }),
      [],
    );
  });
});
