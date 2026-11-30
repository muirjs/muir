import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { it } from 'node:test';

import { contentLength, parseJson } from '../src/body.js';
import { collect } from '../src/collect.js';
import { first, last } from '../src/items.js';
import { load } from '../src/load.js';
import { save } from '../src/save.js';
import { pollLater, retryLater } from '../src/timers.js';

it('collects every chunk until the stream ends', async () => {
  const stream = new EventEmitter();
  const collected = collect(stream);

  stream.emit('data', 'a');
  stream.emit('data', 'b');
  stream.emit('end');
  // A promise that the end did not settle loses the race and fails the test at once, not at Stryker's timeout.
  const pending = new Promise((resolve) => setImmediate(resolve, 'pending'));

  assert.equal(await Promise.race([collected, pending]), 'ab');
});

it('saves a record once the store has flushed', async () => {
  const store = {
    pending: [],
    saved: [],
    async flush() {
      this.saved.push(...this.pending.splice(0));
    },
  };

  await save(store, 'a');
  assert.deepEqual(store.saved, ['a']);
});

it('falls back when the read rejects', async () => {
  assert.equal(
    await load(async () => {
      throw new Error('gone');
    }),
    'fallback',
  );
});

it('refuses the first item of an empty list', () => {
  assert.throws(() => first([]));
});

it('returns the first and the last item', () => {
  assert.equal(first(['a', 'b']), 'a');
  assert.equal(last(['a', 'b']), 'b');
});

it('counts the bytes of a multi-byte body', () => {
  assert.equal(contentLength('é'), 2);
});

it('hands a parse error to the callback', () => {
  let received;

  parseJson('{', (error) => {
    received = error;
  });
  assert.ok(received instanceof SyntaxError);
});

it('hands the parsed value to the callback', () => {
  let received;

  parseJson('[1]', (error, value) => {
    received = value;
  });
  assert.deepEqual(received, [1]);
});

it('polls after 50 ms', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const poll = t.mock.fn();

  pollLater(poll);
  t.mock.timers.tick(49);
  assert.equal(poll.mock.callCount(), 0);
  t.mock.timers.tick(1);
  assert.equal(poll.mock.callCount(), 1);
});

it('retries later', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const retry = t.mock.fn();

  retryLater(retry);
  t.mock.timers.tick(100);
  assert.equal(retry.mock.callCount(), 1);
});
