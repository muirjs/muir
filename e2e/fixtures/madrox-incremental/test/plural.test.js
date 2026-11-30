import assert from 'node:assert/strict';
import { describe } from 'node:test';

import { muirTestEach } from '@muirjs/madrox-node-test';

import { suffix } from '../src/plural.js';

// Rows that call the code under test, against the README's advice: a mutant renames the test.
describe('suffix', () => {
  muirTestEach([
    [1, suffix(1), ''],
    [2, suffix(2), 's'],
  ])('gives %d the suffix "%s"', (count, text, expected) => {
    assert.equal(text, expected);
  });
});
