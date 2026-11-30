import assert from 'node:assert/strict';
import { availableParallelism } from 'node:os';
import { describe } from 'node:test';

import { muirTestEach } from '@muirjs/madrox-node-test';
import { muirSirynNodeTestTestRunnerConcurrency } from '../../src/concurrency.ts';
import { callMember, construct, member } from '../reflect.fixtures.ts';
import { logger } from '../runner.fixtures.ts';

describe('muirSirynNodeTestTestRunnerConcurrency', () => {
  muirTestEach([
    [undefined, false, 8, 7],
    [undefined, false, 4, 4],
    [undefined, false, 5, 4],
    [3, false, 8, 3],
    ['50%', false, 3, 2],
    ['56%', false, 8, 4],
    ['0%', false, 8, 1],
    ['100%', false, 8, 8],
    ['50', false, 8, 7],
    ['150%', false, 8, 7],
    ['x50%', false, 8, 7],
    ['50%x', false, 8, 7],
    [0, true, 8, 2],
    [1, true, 8, 2],
    ['0%', true, 8, 2],
    [3, true, 8, 3],
    [4, true, 8, 4],
  ])(
    'gives concurrency %j, with checkers %j, on %d cores %d test runners, as Stryker does',
    (concurrency, checkers, cores, runners) => {
      assert.equal(
        muirSirynNodeTestTestRunnerConcurrency(concurrency, checkers, cores),
        runners,
      );
    },
  );

  muirTestEach([
    [[], undefined],
    [[], 3],
    [[], '50%'],
    [[], '150%'],
    [[], '0%'],
    [['typescript'], undefined],
    [['typescript'], 1],
    [['typescript'], '0%'],
    [['typescript'], 3],
  ])(
    "matches Stryker core's test runner count once checking is done, for checkers %j and concurrency %j",
    async (checkers, concurrency) => {
      // The computation is private to @stryker-mutator/core; this fails when a release of it changes the count.
      const providerUrl = new URL(
        './concurrent/concurrency-token-provider.js',
        import.meta.resolve('@stryker-mutator/core'),
      );
      const providerModule: unknown = await import(providerUrl.href);
      const provider = construct(
        member(providerModule, 'ConcurrencyTokenProvider'),
        [{ checkers: [...checkers], concurrency }, logger()],
      );
      const tokens: unknown[] = [];
      callMember(
        member(provider, 'testRunnerToken$'),
        'subscribe',
        (token: unknown) => tokens.push(token),
      );
      callMember(provider, 'freeCheckers');
      callMember(provider, 'dispose');

      assert.equal(
        muirSirynNodeTestTestRunnerConcurrency(
          concurrency,
          checkers.length > 0,
          availableParallelism(),
        ),
        tokens.length,
      );
    },
  );
});
