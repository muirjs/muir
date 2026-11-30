import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { setImmediate } from 'node:timers/promises';

import { muirSirynNodeTestRunInPool } from '../../src/pool.ts';

describe('muirSirynNodeTestRunInPool', () => {
  function setup(
    count: number,
    limit: number,
    stops: (result: number) => boolean = () => false,
  ) {
    const started: number[] = [];
    const settle: ((result: number) => void)[] = [];
    const fail: ((error: Error) => void)[] = [];
    const pool = muirSirynNodeTestRunInPool(
      Array.from({ length: count }, (_, index) => index),
      limit,
      (item) => {
        started.push(item);

        return new Promise<number>((resolve, reject) => {
          settle[item] = resolve;
          fail[item] = reject;
        });
      },
      stops,
    );
    const turn = () => setImmediate();

    return { started, settle, fail, pool, turn };
  }

  it('runs at most `limit` items at once, starting them in order, and returns their results in order', async () => {
    const { started, settle, pool, turn } = setup(5, 2);

    await turn();
    assert.deepEqual(started, [0, 1]);
    settle[1]?.(10);
    await turn();
    assert.deepEqual(started, [0, 1, 2]);
    settle[0]?.(0);
    await turn();
    assert.deepEqual(started, [0, 1, 2, 3]);
    settle[3]?.(30);
    settle[2]?.(20);
    await turn();
    settle[4]?.(40);
    await turn();

    assert.deepEqual(started, [0, 1, 2, 3, 4]);
    assert.deepEqual(await pool, [0, 10, 20, 30, 40]);
  });

  it('starts no more items once a result stops the run, and returns the results of those it started', async () => {
    const { started, settle, pool, turn } = setup(
      5,
      2,
      (result) => result === 1,
    );

    await turn();
    settle[1]?.(1);
    await turn();
    settle[0]?.(0);
    await turn();

    assert.deepEqual(started, [0, 1]);
    assert.deepEqual(await pool, [0, 1]);
  });

  it('returns no results after the first item whose result stops the run, though a later one finished', async () => {
    const { started, settle, pool, turn } = setup(
      5,
      2,
      (result) => result === 0,
    );

    await turn();
    settle[0]?.(0);
    await turn();
    settle[1]?.(1);
    await turn();

    assert.deepEqual(started, [0, 1]);
    assert.deepEqual(await pool, [0]);
  });

  it('starts no more items once an item fails, and rejects with its error once the started items settle', async () => {
    const { started, settle, fail, pool, turn } = setup(5, 2);
    const error = new Error('spawn EAGAIN');
    let settled = false;
    const rejected = assert.rejects(
      pool.finally(() => (settled = true)),
      error,
    );

    await turn();
    fail[1]?.(error);
    await turn();
    assert.equal(settled, false);
    settle[0]?.(0);
    await turn();

    assert.deepEqual(started, [0, 1]);
    await rejected;
  });

  it('runs every item when the limit exceeds their number, and nothing for no items', async () => {
    const { started, settle, pool, turn } = setup(2, 4);

    await turn();
    assert.deepEqual(started, [0, 1]);
    settle[0]?.(0);
    settle[1]?.(1);

    assert.deepEqual(await pool, [0, 1]);
    assert.deepEqual(
      await muirSirynNodeTestRunInPool(
        [],
        4,
        () => Promise.reject(new Error('no work')),
        () => false,
      ),
      [],
    );
  });
});
