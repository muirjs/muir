import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'node:test';

import { bannedWordFindings } from '../banned-words.ts';
import { workspaceRoot } from '../stryker-configs.fixtures.ts';

/** The files git tracks or would add, without vendored code, the lockfile and files deleted from the working tree. */
function workspaceFiles(): string[] {
  return execFileSync(
    'git',
    [
      'ls-files',
      '-z',
      '--cached',
      '--others',
      '--exclude-standard',
      '--deduplicate',
    ],
    { cwd: workspaceRoot, encoding: 'utf8', windowsHide: true },
  )
    .split('\0')
    .filter(
      (path) =>
        path !== '' &&
        path !== 'package-lock.json' &&
        !path.startsWith('oss/') &&
        statSync(join(workspaceRoot, path), {
          throwIfNoEntry: false,
        })?.isFile() === true,
    );
}

it('no file of the workspace uses the banned word outside code spans and package names', () => {
  const findings = workspaceFiles().flatMap((path) => {
    const text = readFileSync(join(workspaceRoot, path), 'utf8');

    return text.includes('\0') ? [] : bannedWordFindings(path, text);
  });

  assert.deepEqual(findings, []);
});
