import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  muirSirynNodeTestFilesFor,
  muirSirynNodeTestFilterWithin,
} from '../../src/test-filter.ts';

describe('muirSirynNodeTestFilesFor', () => {
  const a = join('/repo', 'a.test.mjs');
  const b = join('/repo', 'b.test.mjs');
  const longer = `${a}.old`;
  const files = [a, b, longer];

  it('returns every file without a filter', () => {
    assert.deepEqual(muirSirynNodeTestFilesFor(files, undefined), files);
  });

  it('returns no file for an empty filter', () => {
    assert.deepEqual(muirSirynNodeTestFilesFor(files, []), []);
  });

  it('returns the files that contain a filtered test, or that the filter names themselves', () => {
    assert.deepEqual(
      muirSirynNodeTestFilesFor(files, [`${longer} > suite > test`]),
      [longer],
    );
    assert.deepEqual(muirSirynNodeTestFilesFor(files, [`${a} > test`]), [a]);
    assert.deepEqual(muirSirynNodeTestFilesFor(files, [b, `${a} > test`]), [
      a,
      b,
    ]);
  });
});

describe('muirSirynNodeTestFilterWithin', () => {
  const file = join('/repo', 'a.test.mjs');

  it("keeps only the filter's ids within the test file", () => {
    const testFilter = [
      `${file} > test`,
      `${file}x > test`,
      `${file}-other > test`,
      file,
    ];

    assert.deepEqual(muirSirynNodeTestFilterWithin(testFilter, file), [
      `${file} > test`,
      file,
    ]);
  });
});
