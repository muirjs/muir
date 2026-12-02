import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, type TestContext } from 'node:test';

import { muirPackedFiles, muirPackedPaths } from '../../src/packed-files.ts';

function packageDir(
  t: TestContext,
  files: Readonly<Record<string, string>>,
): string {
  const dir = mkdtempSync(join(tmpdir(), 'muir-packed-'));

  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  Object.entries(files).forEach(([name, text]) => {
    writeFileSync(join(dir, name), text);
  });

  return dir;
}

describe('packedFiles', () => {
  it('lists the files npm pack would put in the tarball, without writing one', async (t) => {
    const dir = packageDir(t, {
      'package.json': JSON.stringify({
        name: 'tiny',
        version: '1.0.0',
        files: ['index.js'],
      }),
      'index.js': '',
      'left-out.js': '',
    });

    assert.deepEqual((await muirPackedFiles(dir)).sort(), [
      'index.js',
      'package.json',
    ]);
    assert.deepEqual(readdirSync(dir).sort(), [
      'index.js',
      'left-out.js',
      'package.json',
    ]);
  });

  it("throws when npm pack fails, with npm's error", async (t) => {
    const dir = packageDir(t, { 'package.json': '{ not json' });
    const failed = `npm pack --dry-run failed in ${dir}:\n`;

    await assert.rejects(muirPackedFiles(dir), (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.ok(error.message.startsWith(failed), error.message);
      assert.ok(error.message.length > failed.length, error.message);

      return true;
    });
  });
});

describe('packedPaths', () => {
  const files = [{ path: 'a.js' }, 3];

  it("reads npm 11's array and npm 12's object, giving an entry without a path an empty one", () => {
    assert.deepEqual(
      [
        muirPackedPaths(JSON.stringify([{ files }])),
        muirPackedPaths(JSON.stringify({ tiny: { files } })),
      ],
      [
        ['a.js', ''],
        ['a.js', ''],
      ],
    );
  });

  it('throws when npm printed no files', () => {
    assert.throws(() => muirPackedPaths('[]'), {
      message: 'npm pack printed no files:\n[]',
    });
    assert.throws(() => muirPackedPaths('null'), {
      message: 'npm pack printed no files:\nnull',
    });
    assert.throws(() => muirPackedPaths('[{ "files": 1 }]'), {
      message: 'npm pack printed no files:\n[{ "files": 1 }]',
    });
  });
});
