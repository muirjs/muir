import { createProjectGraphAsync } from '@nx/devkit';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';

import {
  muirCheckReleaseVersions,
  muirProjectNames,
  muirProjectRoots,
  muirReleaseGroupProjects,
  muirReleaseOfTag,
} from './release-tag.ts';

const [tag] = process.argv.slice(2);

if (tag === undefined) {
  throw new Error('Usage: node tools/eslint-rules/release-tag.cli.ts <tag>');
}

const root = join(import.meta.dirname, '..', '..');
const nxJson: unknown = JSON.parse(
  await readFile(join(root, 'nx.json'), 'utf8'),
);
const release = muirReleaseOfTag(tag, nxJson);
const nxBin = createRequire(import.meta.url).resolve('nx/bin/nx.js');
const { nodes } = await createProjectGraphAsync();
const rootsOf = (projects: string): string[] =>
  muirProjectRoots(
    muirProjectNames(
      JSON.parse(
        execFileSync(
          process.execPath,
          [nxBin, 'show', 'projects', '--projects', projects, '--json'],
          { cwd: root, encoding: 'utf8' },
        ),
      ),
    ),
    nodes,
  );
const roots = rootsOf(release.projects);
const published = [
  ...new Set(muirReleaseGroupProjects(nxJson).flatMap(rootsOf)),
];
muirCheckReleaseVersions(
  tag,
  release.version,
  await Promise.all(
    roots.map(async (projectRoot) => {
      const manifest: unknown = JSON.parse(
        await readFile(join(root, projectRoot, 'package.json'), 'utf8'),
      );

      return { root: projectRoot, manifest };
    }),
  ),
);

process.stdout.write(
  `group=${release.group}\nroots=${roots.join(' ')}\npublished=${published.join(' ')}\n`,
);
