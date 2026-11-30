import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { muirTestEach } from '@muirjs/madrox-node-test';

import { muirMoiraStorybookParseProgram } from '../src/parse.ts';

describe('parseProgram', () => {
  it('parses a decorated class in a TypeScript story file', () => {
    const program = muirMoiraStorybookParseProgram(
      "@Component({ template: '' })\nclass Host {}\n",
      'Host.stories.ts',
    );

    assert.equal(program.body[0]?.type, 'ClassDeclaration');
  });

  muirTestEach(['Label.stories.ts', 'Label.stories.mts', 'Label.stories.cts'])(
    'parses an angle-bracket type assertion in %s',
    (fileName) => {
      const program = muirMoiraStorybookParseProgram(
        'declare const value: unknown;\nexport const label = <string>value;\n',
        fileName,
      );

      assert.equal(program.body[1]?.type, 'ExportNamedDeclaration');
    },
  );
});
