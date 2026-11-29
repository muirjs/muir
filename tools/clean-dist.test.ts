import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it, type TestContext } from 'node:test';

import { muirCleanDist } from './clean-dist.ts';

function packagesDir(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), 'clean-dist-'));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  return dir;
}

it("empties each package's dist folder and leaves its other folders", (t) => {
  const dir = packagesDir(t);

  for (const name of ['a', 'b']) {
    mkdirSync(join(dir, name, 'dist'), { recursive: true });
    mkdirSync(join(dir, name, 'src'));
    writeFileSync(join(dir, name, 'dist', 'stale.js'), '');
    writeFileSync(join(dir, name, 'src', 'kept.ts'), '');
  }

  mkdirSync(join(dir, 'unbuilt'));

  muirCleanDist(dir);

  assert.deepEqual(
    ['a', 'b'].map((name) => [
      existsSync(join(dir, name, 'dist')),
      existsSync(join(dir, name, 'src', 'kept.ts')),
    ]),
    [
      [false, true],
      [false, true],
    ],
  );
});
