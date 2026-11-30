import assert from 'node:assert/strict';
import { it } from 'node:test';

import * as runner from '@muirjs/siryn-node-test';
import runnerPackage from '@muirjs/siryn-node-test/package.json' with { type: 'json' };

import * as alias from '../src/index.ts';
import aliasPackage from '../package.json' with { type: 'json' };

const testRunnerKeyword = '@stryker-mutator/test-runner-plugin';

it('exports what @muirjs/siryn-node-test exports', () => {
  assert.deepEqual(Object.entries(alias), Object.entries(runner));
});

it('gives stryker init the configuration of @muirjs/siryn-node-test', () => {
  assert.deepEqual(
    aliasPackage.initStrykerConfig,
    runnerPackage.initStrykerConfig,
  );
});

it('is the package stryker init lists, in place of @muirjs/siryn-node-test', () => {
  assert.deepEqual(
    [
      aliasPackage.keywords.includes(testRunnerKeyword),
      runnerPackage.keywords.includes(testRunnerKeyword),
    ],
    [true, false],
  );
});

it('has no hyphen, where stryker init cuts the name it lists', () => {
  assert.ok(!aliasPackage.name.includes('-'));
});

it('depends on @muirjs/siryn-node-test at the version they share', () => {
  assert.equal(
    aliasPackage.dependencies['@muirjs/siryn-node-test'],
    runnerPackage.version,
  );
});
