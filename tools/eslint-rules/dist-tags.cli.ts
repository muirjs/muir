import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { muirDistTags } from './dist-tags.ts';
import { muirIsRecord } from './stryker-report.ts';

const [manifestFile] = process.argv.slice(2);

if (manifestFile === undefined) {
  throw new Error(
    'Usage: node tools/eslint-rules/dist-tags.cli.ts <package.json>',
  );
}

async function readJson(file: string): Promise<unknown> {
  return JSON.parse(await readFile(file, 'utf8'));
}

function fieldOf(value: unknown, key: string): unknown {
  return muirIsRecord(value) ? value[key] : undefined;
}

const manifest = await readJson(manifestFile);
const packagesDir = dirname(dirname(manifestFile));
const root = join(import.meta.dirname, '..', '..');
// The shared version's group in nx.json lists by `!<name>` the package that versions on its own.
const groupProjects = fieldOf(
  fieldOf(
    fieldOf(
      fieldOf(await readJson(join(root, 'nx.json')), 'release'),
      'groups',
    ),
    'muir',
  ),
  'projects',
);
const shared =
  Array.isArray(groupProjects) &&
  !groupProjects.includes(`!${String(fieldOf(manifest, 'name'))}`);
const sharedStrykerRanges = await Promise.all(
  (shared ? await readdir(packagesDir) : []).map(async (name) =>
    fieldOf(
      fieldOf(
        await readJson(join(packagesDir, name, 'package.json')),
        'peerDependencies',
      ),
      '@stryker-mutator/core',
    ),
  ),
);

process.stdout.write(
  muirDistTags(manifest, sharedStrykerRanges)
    .map((tag) => `${tag}\n`)
    .join(''),
);
