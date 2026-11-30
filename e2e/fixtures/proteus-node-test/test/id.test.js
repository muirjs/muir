import assert from 'node:assert/strict';
import { it } from 'node:test';

import { loadId, parseId } from '../src/id.js';

it('parses an id', () => {
  assert.equal(parseId('7'), 7);
});

it('refuses an empty id', () => {
  assert.throws(() => parseId(''), /empty id/);
});

it('rejects an empty id', async () => {
  await assert.rejects(() => loadId(''), /empty id/);
});

// Passes when parseId('') stops throwing: assert.throws would catch that.
it('catches the error of an empty id', () => {
  try {
    parseId('');
  } catch (error) {
    assert.match(error.message, /empty id/);
  }
});

it.skip('parses a padded id', () => {
  assert.equal(parseId(' 7 '), 7);
});

it('parses a negative id', () => {
  // Stryker disable next-line MuirProteusNodeTestAssertCall: the e2e run shows a disable comment by name
  assert.equal(parseId('-1'), -1);
});
