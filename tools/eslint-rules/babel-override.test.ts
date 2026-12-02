import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { muirTestEach } from '@muirjs/madrox-node-test';

import { traverseOverride, traverseOverrideSnippet } from './babel-override.ts';
import { workspaceRoot } from './stryker-configs.fixtures.ts';

function read(path: string): string {
  return readFileSync(join(workspaceRoot, path), 'utf8');
}

function manifest(path: string): unknown {
  return JSON.parse(read(path));
}

describe('traverseOverride', () => {
  it("reads the version a manifest's overrides pin every @babel/traverse 8 to", () => {
    assert.equal(
      traverseOverride({ overrides: { '@babel/traverse@^8': '8.1.4' } }),
      '8.1.4',
    );
  });

  it('finds none in a manifest without that override', () => {
    assert.equal(traverseOverride({}), undefined);
    assert.equal(
      traverseOverride({ overrides: { '@babel/traverse': '8.1.4' } }),
      undefined,
    );
    assert.equal(
      traverseOverride({
        overrides: {
          '@stryker-mutator/instrumenter': { '@babel/traverse': '8.1.4' },
        },
      }),
      undefined,
    );
    assert.equal(
      traverseOverride({ overrides: { '@babel/traverse@^8': 8 } }),
      undefined,
    );
  });
});

describe('traverseOverrideSnippet', () => {
  it('writes the override as the READMEs and the error messages show it', () => {
    assert.equal(
      traverseOverrideSnippet('8.1.4'),
      '"overrides": { "@babel/traverse@^8": "8.1.4" }',
    );
  });
});

describe("the workspace's @babel/traverse override", () => {
  const root = manifest('package.json');
  const version = traverseOverride(root);

  it('pins @babel/traverse 8 to the version the workspace root installs', () => {
    const installed =
      typeof root === 'object' &&
      root !== null &&
      'devDependencies' in root &&
      typeof root.devDependencies === 'object' &&
      root.devDependencies !== null &&
      '@babel/traverse' in root.devDependencies
        ? root.devDependencies['@babel/traverse']
        : undefined;

    assert.notEqual(version, undefined);
    assert.equal(version, installed);
  });

  it('is the override of the Storybook end-to-end fixture', () => {
    assert.equal(
      traverseOverride(manifest('e2e/fixtures/storybook-react/package.json')),
      version,
    );
  });

  muirTestEach([
    'packages/shadowcat-storybook/README.md',
    'packages/proteus-playwright/README.md',
    'packages/moira-storybook/src/node-field.ts',
    'packages/moira-mutators/src/same-file-swap.ts',
  ])('is the override %s names', (path) => {
    assert.ok(
      read(path).includes(traverseOverrideSnippet(version ?? '')),
      `${path} does not name ${traverseOverrideSnippet(version ?? '')}`,
    );
  });
});
