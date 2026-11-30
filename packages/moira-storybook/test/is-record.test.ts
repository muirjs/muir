import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { muirMoiraStorybookIsStringArray } from '../src/is-record.ts';

describe('isStringArray', () => {
  it('holds for an array of strings and not for one that holds anything else', () => {
    assert.deepEqual(
      [['a', 'b'], ['a', 1], 'ab'].map(muirMoiraStorybookIsStringArray),
      [true, false, false],
    );
  });
});
