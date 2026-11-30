import assert from 'node:assert/strict';
import { describe } from 'node:test';

import { muirTestEach } from '@muirjs/madrox-node-test';

import { isAdult } from '../src/age.js';

// Rows of literal values, as the README advises: the names are the same in every run.
describe('isAdult', () => {
  muirTestEach([
    [30, true],
    [18, true],
    [10, false],
  ])('says %d is adult: %s', (age, adult) => {
    assert.equal(isAdult(age), adult);
  });
});
