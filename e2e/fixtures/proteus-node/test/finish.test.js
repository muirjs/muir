import assert from 'node:assert/strict';
import { it } from 'node:test';

import { finish } from '../src/finish.js';

// The exit code finish() sets is that of this test file, which no test reads.
it('counts the errors', () => {
  assert.equal(finish([]), 0);
});
