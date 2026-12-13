import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { muirLatestOf, muirVersionsBelowLatest } from './newest-version.ts';
import { muirPackageOf } from './release-notes.ts';

const roots = process.argv.slice(2);

if (roots.length === 0) {
  throw new Error(
    'Usage: node tools/eslint-rules/newest-version.cli.ts <project root>...',
  );
}

const registryUrl = process.env['npm_config_registry'];

if (registryUrl === undefined) {
  throw new Error('Set npm_config_registry to the registry to read.');
}

const registry = registryUrl.replace(/\/$/, '');

const releases = await Promise.all(
  roots.map(async (root) => {
    const manifest: unknown = JSON.parse(
      await readFile(join(root, 'package.json'), 'utf8'),
    );
    const { name, version } = muirPackageOf(manifest);
    const response = await fetch(`${registry}/${name.replaceAll('/', '%2f')}`);

    if (response.status === 404) {
      return { name, version, latest: undefined };
    }

    if (!response.ok) {
      throw new Error(
        `Reading ${name} from the registry failed with ${String(response.status)}.`,
      );
    }

    return { name, version, latest: muirLatestOf(await response.json()) };
  }),
);

const errors = muirVersionsBelowLatest(releases);

if (errors.length > 0) {
  throw new Error(errors.join('\n'));
}
