import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'node:test';

import { muirLooseInternalRanges } from '../internal-ranges.ts';
import { workspaceRoot } from '../stryker-configs.fixtures.ts';

it('every published dependency on a workspace package gives its exact version', () => {
  const packages = join(workspaceRoot, 'packages');
  const manifests: unknown[] = readdirSync(packages).map((name) =>
    JSON.parse(readFileSync(join(packages, name, 'package.json'), 'utf8')),
  );

  assert.deepEqual(muirLooseInternalRanges(manifests), []);
});
