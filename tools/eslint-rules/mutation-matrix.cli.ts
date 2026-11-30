import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  muirMutationMatrix,
  muirParseShardCuts,
  muirReadStrykerConfig,
  muirStrykerConfigFiles,
} from './mutation-matrix.ts';

const root = join(import.meta.dirname, '..', '..');
const configs = await Promise.all(
  muirStrykerConfigFiles(root).map(async (file) =>
    muirReadStrykerConfig(
      file,
      await import(pathToFileURL(join(root, file)).href),
    ),
  ),
);
const cuts = muirParseShardCuts(
  JSON.parse(readFileSync(join(root, 'mutation-shards.json'), 'utf8')),
);

process.stdout.write(
  JSON.stringify({ include: muirMutationMatrix(configs, cuts) }),
);
