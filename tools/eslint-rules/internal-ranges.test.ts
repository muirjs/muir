import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { muirLooseInternalRanges } from './internal-ranges.ts';

describe('muirLooseInternalRanges', () => {
  it('reports a runtime dependency on a workspace package that is not that package version', () => {
    assert.deepEqual(
      muirLooseInternalRanges([
        { name: '@muirjs/proteus-node', version: '0.0.0' },
        {
          name: '@muirjs/proteus-node-test',
          version: '0.0.0',
          dependencies: { '@muirjs/proteus-node': '*' },
        },
      ]),
      [
        '@muirjs/proteus-node-test dependencies: "@muirjs/proteus-node": "*" must be "0.0.0"',
      ],
    );
  });

  it('leaves the ranges of a private package alone', () => {
    assert.deepEqual(
      muirLooseInternalRanges([
        { name: '@muirjs/moira-mutators', version: '0.0.1' },
        {
          name: '@muirjs/test-util-ignorer-packages',
          version: '0.0.0',
          private: true,
          dependencies: { '@muirjs/moira-mutators': '*' },
        },
        {
          name: '@muirjs/proteus-js',
          version: '0.0.1',
          private: false,
          dependencies: { '@muirjs/moira-mutators': '*' },
        },
      ]),
      [
        '@muirjs/proteus-js dependencies: "@muirjs/moira-mutators": "*" must be "0.0.1"',
      ],
    );
  });

  it('accepts the exact version and leaves dev dependencies and outside packages alone', () => {
    assert.deepEqual(
      muirLooseInternalRanges([
        { name: '@muirjs/moira-mutators', version: '0.0.0' },
        {
          name: '@muirjs/proteus-js',
          version: '0.0.0',
          dependencies: { '@muirjs/moira-mutators': '0.0.0' },
          peerDependencies: { '@stryker-mutator/core': '~10.1.0' },
          devDependencies: { '@muirjs/moira-mutators': '*' },
        },
      ]),
      [],
    );
  });

  it('checks peer and optional dependencies too', () => {
    assert.deepEqual(
      muirLooseInternalRanges([
        { name: '@muirjs/a', version: '0.0.0' },
        {
          name: '@muirjs/b',
          version: '0.0.0',
          peerDependencies: { '@muirjs/a': '^0.0.0' },
          optionalDependencies: { '@muirjs/a': '0.0.1' },
        },
      ]),
      [
        '@muirjs/b peerDependencies: "@muirjs/a": "^0.0.0" must be "0.0.0"',
        '@muirjs/b optionalDependencies: "@muirjs/a": "0.0.1" must be "0.0.0"',
      ],
    );
  });
});
