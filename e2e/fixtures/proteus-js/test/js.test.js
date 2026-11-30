import assert from 'node:assert/strict';
import { it } from 'node:test';

import { firstPage, pretty } from '../src/page.js';
import { snapshot, track } from '../src/state.js';
import { pollLater, retryLater } from '../src/timers.js';

it('returns the first 40 rows', () => {
  const rows = Array.from({ length: 50 }, (_, index) => index);

  assert.deepEqual(firstPage(rows), rows.slice(0, 40));
});

it('prints a value on indented lines', () => {
  assert.equal(pretty({ a: 1 }), '{\n  "a": 1\n}');
});

it('tracks the latest id', () => {
  track(7);
  assert.deepEqual(snapshot(), { latest: '#7', ready: true, retries: 1 });
});

it('polls after 10 ms', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const poll = t.mock.fn();

  pollLater(poll);
  t.mock.timers.tick(9);
  assert.equal(poll.mock.callCount(), 0);
  t.mock.timers.tick(1);
  assert.equal(poll.mock.callCount(), 1);
});

it('retries after 100 ms', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const retry = t.mock.fn();

  retryLater(retry);
  t.mock.timers.tick(99);
  assert.equal(retry.mock.callCount(), 0);
  t.mock.timers.tick(1);
  assert.equal(retry.mock.callCount(), 1);
});
