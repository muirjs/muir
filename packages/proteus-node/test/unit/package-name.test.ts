import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { muirMoiraMutatorsTestedVersion } from '@muirjs/moira-mutators';
import { muirProteusNodePackageName } from '../../src/package-name.ts';
import pkg from '../../package.json' with { type: 'json' };

describe('muirProteusNodePackageName', () => {
  it('is the name in package.json', () => {
    assert.equal(muirProteusNodePackageName, pkg.name);
  });
});

describe('README', () => {
  it('names the instrumenter version the install is tested with', () => {
    const readme = readFileSync(
      new URL('../../README.md', import.meta.url),
      'utf8',
    ).replaceAll(/\s+/g, ' ');

    assert.ok(
      readme.includes(`is tested with ${muirMoiraMutatorsTestedVersion}`),
    );
  });
});
