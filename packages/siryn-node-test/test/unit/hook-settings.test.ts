import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { muirTestFor } from '@muirjs/madrox-node-test';
import {
  muirSirynNodeTestEncodeHookSettings,
  muirSirynNodeTestTakeHookSettings,
  type MuirSirynNodeTestHookSettings,
} from '../../src/hook-settings.ts';
import { muirSirynNodeTestEnvNames } from '../../src/record.ts';

const every: MuirSirynNodeTestHookSettings = {
  outDir: 'out',
  file: 'a.test.mjs',
  dryRun: false,
  runnerPid: 100,
  activeMutant: '12',
  hitLimit: 40,
  memoryLimitMB: 1500,
  heldOpenMs: 200,
  filterFile: 'filter.json',
  bail: true,
  stallMs: 300,
};

describe('muirSirynNodeTestTakeHookSettings', () => {
  muirTestFor<MuirSirynNodeTestHookSettings>([
    every,
    { outDir: 'out', dryRun: true, bail: false },
  ])('takes the settings %j as they were encoded', (settings) => {
    assert.deepEqual(
      muirSirynNodeTestTakeHookSettings(
        muirSirynNodeTestEncodeHookSettings(settings),
      ),
      {
        file: undefined,
        runnerPid: undefined,
        activeMutant: undefined,
        hitLimit: undefined,
        memoryLimitMB: undefined,
        heldOpenMs: undefined,
        filterFile: undefined,
        stallMs: undefined,
        ...settings,
      },
    );
  });

  it('takes the settings that only the started process reads out of the environment, and leaves the rest', () => {
    const env: Record<string, string | undefined> =
      muirSirynNodeTestEncodeHookSettings(every);

    muirSirynNodeTestTakeHookSettings(env);

    assert.deepEqual(
      Object.keys(env).sort(),
      [
        muirSirynNodeTestEnvNames.activeMutant,
        muirSirynNodeTestEnvNames.dryRun,
        muirSirynNodeTestEnvNames.filter,
        muirSirynNodeTestEnvNames.heldOpen,
        muirSirynNodeTestEnvNames.hitLimit,
        muirSirynNodeTestEnvNames.memoryLimit,
        muirSirynNodeTestEnvNames.out,
      ].sort(),
    );
  });

  muirTestFor([undefined, ''])(
    'takes no settings, and nothing out of the environment, for the output directory %j',
    (outDir) => {
      const env = {
        ...muirSirynNodeTestEncodeHookSettings(every),
        [muirSirynNodeTestEnvNames.out]: outDir,
      };
      const before = { ...env };

      assert.equal(muirSirynNodeTestTakeHookSettings(env), undefined);
      assert.deepEqual(env, before);
    },
  );
});
