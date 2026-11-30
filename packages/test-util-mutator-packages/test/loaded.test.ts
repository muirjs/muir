import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { muirLoaded } from '../src/loaded.ts';

describe('muirLoaded', () => {
  it('gives the result of the work in each call', async () => {
    const result = await muirLoaded(Promise.resolve(['a']));

    assert.deepEqual([result(), result()], [['a'], ['a']]);
  });

  it('throws the error of the work in each call, not when the work ends', async () => {
    const error = new Error('install failed');
    const result = await muirLoaded(Promise.reject(error));

    const thrown = [1, 2].map(() => {
      try {
        result();
      } catch (caught) {
        return caught;
      }

      return undefined;
    });

    assert.deepEqual(thrown, [error, error]);
  });
});
