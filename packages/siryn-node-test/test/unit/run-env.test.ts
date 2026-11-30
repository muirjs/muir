import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  muirSirynNodeTestActiveMutantEnv,
  muirSirynNodeTestEnvNames,
} from '../../src/record.ts';
import {
  muirSirynNodeTestRunEnv,
  type MuirSirynNodeTestRunEnvInput,
  type MuirSirynNodeTestRunOptions,
} from '../../src/run-env.ts';
import { activeMutant, hookUrl } from '../runner.fixtures.ts';

const file = join('/repo', 'a.test.mjs');

describe('muirSirynNodeTestRunEnv', () => {
  const out = join('/tmp', 'out');
  const tmp = join('/tmp', 'tmp');
  const filterFile = join('/tmp', 'filter.json');
  const envOf = (input: Partial<MuirSirynNodeTestRunEnvInput>) =>
    muirSirynNodeTestRunEnv({
      base: {},
      file,
      outDir: out,
      tmpDir: tmp,
      filterFile,
      run: { dryRun: false, disableBail: true },
      cacheDir: undefined,
      nodeOptions: [],
      ...input,
    });

  it("names Stryker's active mutant variable as the hook does", () => {
    assert.equal(muirSirynNodeTestActiveMutantEnv, activeMutant);
  });

  it("loads the hook before the consumer's options and drops the outer run state", () => {
    const base = {
      PATH: 'path',
      NODE_OPTIONS: '--outer',
      [muirSirynNodeTestEnvNames.out]: 'outer out',
      NODE_TEST_CONTEXT: 'child-v8',
      TEMP: 'outer temp',
      [muirSirynNodeTestEnvNames.current]: 'outer test',
      [muirSirynNodeTestEnvNames.hitLimit]: '5',
      [muirSirynNodeTestEnvNames.memoryLimit]: '500',
      [muirSirynNodeTestEnvNames.filter]: JSON.stringify(['outer']),
      [muirSirynNodeTestEnvNames.bail]: 'true',
      [muirSirynNodeTestEnvNames.activeMutant]: '8',
      [activeMutant]: '9',
    };
    const before = { ...base };

    assert.deepEqual(
      envOf({ base, nodeOptions: ['--max-old-space-size=100'] }),
      {
        PATH: 'path',
        NODE_OPTIONS: `--import ${JSON.stringify(hookUrl)} --max-old-space-size=100`,
        [muirSirynNodeTestEnvNames.out]: out,
        [muirSirynNodeTestEnvNames.file]: file,
        [muirSirynNodeTestEnvNames.dryRun]: 'false',
        [muirSirynNodeTestEnvNames.runner]: String(process.pid),
        TMPDIR: tmp,
        TEMP: tmp,
        TMP: tmp,
      },
    );
    assert.deepEqual(base, before);
  });

  it("leaves the test file the hook's own held-open time whatever the parent's environment sets", () => {
    assert.equal(
      envOf({ base: { [muirSirynNodeTestEnvNames.heldOpen]: '200' } })[
        muirSirynNodeTestEnvNames.heldOpen
      ],
      undefined,
    );
  });

  it("passes Stryker's timeoutMS on as the stall time of a mutant run only, whatever the parent's environment sets", () => {
    const base = { [muirSirynNodeTestEnvNames.stall]: '100' };

    assert.equal(
      envOf({ base, stallMs: 300 })[muirSirynNodeTestEnvNames.stall],
      '300',
    );
    const dryRunOptions = {
      dryRun: true,
      disableBail: true,
      coverageAnalysis: 'perTest',
    } satisfies MuirSirynNodeTestRunOptions;

    assert.equal(
      envOf({ base, stallMs: 300, run: dryRunOptions })[
        muirSirynNodeTestEnvNames.stall
      ],
      undefined,
    );
    assert.equal(envOf({ base })[muirSirynNodeTestEnvNames.stall], undefined);
  });

  it("uses the runner's compile cache directory unless the environment names one", () => {
    const inherited = { NODE_COMPILE_CACHE: 'inherited' };

    assert.equal(envOf({ cacheDir: 'own' })['NODE_COMPILE_CACHE'], 'own');
    assert.equal(
      envOf({ base: inherited, cacheDir: 'own' })['NODE_COMPILE_CACHE'],
      'inherited',
    );
    assert.equal(envOf({ base: inherited })['NODE_COMPILE_CACHE'], 'inherited');
  });

  it('passes the run state, the memory limit and a shortened held-open time on to the test file', () => {
    assert.deepEqual(
      envOf({
        run: {
          dryRun: false,
          disableBail: true,
          activeMutant: '12',
          hitLimit: 40,
          testFilter: [`${file} > test`],
        },
        memoryLimitMB: 1500,
        heldOpenMs: 200,
      }),
      {
        NODE_OPTIONS: `--import ${JSON.stringify(hookUrl)}`,
        [muirSirynNodeTestEnvNames.out]: out,
        [muirSirynNodeTestEnvNames.file]: file,
        [muirSirynNodeTestEnvNames.dryRun]: 'false',
        [muirSirynNodeTestEnvNames.runner]: String(process.pid),
        TMPDIR: tmp,
        TEMP: tmp,
        TMP: tmp,
        [activeMutant]: '12',
        [muirSirynNodeTestEnvNames.hitLimit]: '40',
        [muirSirynNodeTestEnvNames.memoryLimit]: '1500',
        [muirSirynNodeTestEnvNames.heldOpen]: '200',
        [muirSirynNodeTestEnvNames.filter]: filterFile,
      },
    );
  });

  it('activates the mutant from the start of the process, or for the hook to activate once the tests start', () => {
    const run = {
      dryRun: false,
      disableBail: false,
      activeMutant: '12',
    } satisfies MuirSirynNodeTestRunOptions;
    const active = (mutantActivation: 'runtime' | 'static') => {
      const env = envOf({ run: { ...run, mutantActivation } });

      return {
        atStart: env[activeMutant],
        onceTestsStart: env[muirSirynNodeTestEnvNames.activeMutant],
      };
    };

    assert.deepEqual(active('static'), {
      atStart: '12',
      onceTestsStart: undefined,
    });
    assert.deepEqual(active('runtime'), {
      atStart: undefined,
      onceTestsStart: '12',
    });
  });

  it('asks the test file to bail only in a mutant run with bail enabled', () => {
    const bails = (
      [
        { dryRun: false, disableBail: false },
        { dryRun: false, disableBail: true },
        { dryRun: true, disableBail: false, coverageAnalysis: 'perTest' },
        { dryRun: true, disableBail: true, coverageAnalysis: 'perTest' },
      ] satisfies MuirSirynNodeTestRunOptions[]
    ).map((run) => envOf({ run })[muirSirynNodeTestEnvNames.bail]);

    assert.deepEqual(bails, ['true', undefined, undefined, undefined]);
  });
});
