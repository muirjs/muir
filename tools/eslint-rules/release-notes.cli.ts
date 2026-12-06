import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import {
  muirNoChangesEntry,
  muirReleasedPackage,
  muirReleaseNotes,
} from './release-notes.ts';

const roots = process.argv.slice(2);

if (roots.length === 0) {
  throw new Error(
    'Usage: node tools/eslint-rules/release-notes.cli.ts <project root>...',
  );
}

async function readJson(file: string): Promise<unknown> {
  return JSON.parse(await readFile(file, 'utf8'));
}

const packages = await Promise.all(
  roots.map(async (root) =>
    muirReleasedPackage(
      await readJson(join(root, 'package.json')),
      await readFile(join(root, 'CHANGELOG.md'), 'utf8'),
    ),
  ),
);
const noChanges = muirNoChangesEntry(
  await readJson(join(import.meta.dirname, '..', '..', 'nx.json')),
);

process.stdout.write(muirReleaseNotes(packages, noChanges));
