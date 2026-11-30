import assert from 'node:assert/strict';
import { it } from 'node:test';

import { INSTRUMENTER_CONSTANTS } from '@stryker-mutator/api/core';

import { muirSirynPlaywrightIsRecord } from '../src/is-record.ts';
import { muirSirynPlaywrightRunSettingsEnv } from '../src/protocol.ts';
import {
  muirSirynPlaywrightDryRunRequest,
  muirSirynPlaywrightMutantRunRequest,
  muirSirynPlaywrightRunPlan,
} from '../src/run-request.ts';
import {
  dryRequest,
  dryRunOptions,
  mutantRequest,
  mutantRunOptions,
  selected,
} from './support/doubles.ts';

const activeMutantEnv = INSTRUMENTER_CONSTANTS.ACTIVE_MUTANT_ENV_VARIABLE;

it('a mutant run request widens its filter to serial groups, keeps the covering tests, and gets its budget', () => {
  const request = muirSirynPlaywrightMutantRunRequest(
    mutantRunOptions({
      testFilter: ['edit'],
      hitLimit: 50,
      disableBail: false,
      timeout: 8000,
    }),
    {
      serialGroups: new Map([['edit', ['create', 'edit']]]),
      timeouts: { testTimeoutCap: Infinity, expectTimeout: 1000 },
    },
  );

  assert.deepEqual(request, {
    kind: 'mutant',
    disableBail: false,
    activeMutant: '7',
    mutantActivation: 'static',
    selection: { covering: ['edit'], toRun: ['create', 'edit'] },
    hitLimit: 50,
    budget: { testTimeout: 2400, deadlineMs: 5400 },
  });
});

it('a dry run request keeps the config timeouts', () => {
  assert.deepEqual(
    muirSirynPlaywrightDryRunRequest(
      dryRunOptions({ coverageAnalysis: 'all' }),
    ),
    {
      kind: 'dry',
      disableBail: false,
      coverageAnalysis: 'all',
      budget: { testTimeout: undefined, deadlineMs: undefined },
    },
  );
});

it('a dry run plan runs every test with no active mutant, and collects per-test coverage only for perTest', () => {
  assert.deepEqual(muirSirynPlaywrightRunPlan(dryRequest(), 'out'), {
    env: {
      [muirSirynPlaywrightRunSettingsEnv]: '{"outDir":"out","perTest":true}',
      [activeMutantEnv]: undefined,
    },
    params: { testIds: undefined, maxFailures: undefined, timeout: undefined },
    control: {
      outDir: 'out',
      perTest: true,
      activeMutant: undefined,
      hitLimit: undefined,
    },
  });
  assert.equal(
    muirSirynPlaywrightRunPlan(dryRequest({ coverageAnalysis: 'all' }), 'out')
      .env[muirSirynPlaywrightRunSettingsEnv],
    '{"outDir":"out","perTest":false}',
  );
});

it('a mutant run plan activates the mutant and runs its filter in its budget, with its hit limit', () => {
  assert.deepEqual(
    muirSirynPlaywrightRunPlan(
      mutantRequest({
        activeMutant: '7',
        selection: selected(['a', 'b']),
        hitLimit: 5,
        budget: { testTimeout: 900, deadlineMs: 1000 },
      }),
      'out',
    ),
    {
      env: {
        [muirSirynPlaywrightRunSettingsEnv]:
          '{"outDir":"out","perTest":false,"hitLimit":5}',
        [activeMutantEnv]: '7',
      },
      params: { testIds: ['a', 'b'], maxFailures: undefined, timeout: 900 },
      control: {
        outDir: 'out',
        perTest: false,
        activeMutant: '7',
        hitLimit: 5,
      },
    },
  );
});

it('a run plan names the webServer hosts for the test id header only when it collects per-test coverage', () => {
  const hosts = ['localhost:4820'];

  assert.equal(
    muirSirynPlaywrightRunPlan(dryRequest(), 'out', hosts).env[
      muirSirynPlaywrightRunSettingsEnv
    ],
    '{"outDir":"out","perTest":true,"testIdHosts":["localhost:4820"]}',
  );
  assert.equal(
    muirSirynPlaywrightRunPlan(
      dryRequest({ coverageAnalysis: 'all' }),
      'out',
      hosts,
    ).env[muirSirynPlaywrightRunSettingsEnv],
    '{"outDir":"out","perTest":false}',
  );
  assert.equal(
    muirSirynPlaywrightRunPlan(mutantRequest(), 'out', hosts).env[
      muirSirynPlaywrightRunSettingsEnv
    ],
    '{"outDir":"out","perTest":false}',
  );
});

it("every run plan gives the workers the init script with Stryker's page scripts", () => {
  const pageScripts = [dryRequest(), mutantRequest()].map((request) => {
    const raw = muirSirynPlaywrightRunPlan(request, 'out', [], [], 'h();').env[
      muirSirynPlaywrightRunSettingsEnv
    ];
    const settings: unknown = JSON.parse(raw ?? 'null');

    return [
      request.kind,
      muirSirynPlaywrightIsRecord(settings)
        ? settings['pageScripts']
        : settings,
    ];
  });

  assert.deepEqual(pageScripts, [
    ['dry', 'h();'],
    ['mutant', 'h();'],
  ]);
});

it('a run plan issues the test ids to the webServer only when it collects per-test coverage', () => {
  const ids = ['a', 'b'];

  assert.deepEqual(
    muirSirynPlaywrightRunPlan(dryRequest(), 'out', [], ids).control
      .issuedTestIds,
    ids,
  );
  assert.ok(
    !(
      'issuedTestIds' in
      muirSirynPlaywrightRunPlan(
        dryRequest({ coverageAnalysis: 'all' }),
        'out',
        [],
        ids,
      ).control
    ),
  );
  assert.ok(
    !(
      'issuedTestIds' in
      muirSirynPlaywrightRunPlan(mutantRequest(), 'out', [], ids).control
    ),
  );
});

it('a run plan names the webServer hosts to the webServer only when it collects per-test coverage', () => {
  const hosts = ['localhost:4820'];

  assert.deepEqual(
    muirSirynPlaywrightRunPlan(dryRequest(), 'out', hosts, []).control
      .testIdHosts,
    hosts,
  );
  assert.ok(
    !(
      'testIdHosts' in
      muirSirynPlaywrightRunPlan(
        dryRequest({ coverageAnalysis: 'all' }),
        'out',
        hosts,
        [],
      ).control
    ),
  );
  assert.ok(
    !(
      'testIdHosts' in
      muirSirynPlaywrightRunPlan(mutantRequest(), 'out', hosts, []).control
    ),
  );
});

it('a run plan stops at the first failure unless bail is disabled', () => {
  assert.equal(
    muirSirynPlaywrightRunPlan(dryRequest({ disableBail: false }), 'out').params
      .maxFailures,
    1,
  );
  assert.equal(
    muirSirynPlaywrightRunPlan(mutantRequest({ disableBail: false }), 'out')
      .params.maxFailures,
    1,
  );
});
