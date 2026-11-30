import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  muirTempRoot,
  muirWriteTree,
} from '@muirjs/test-util-mutator-packages';

import { allInteractionCases, crashCases } from './interaction-cases.ts';
import { runCaseAlone, runCases } from './support/run-cases.ts';

await runCases('MuirProteusStorybookTestInteraction', allInteractionCases);
describe('cases that once crashed the instrumenter', () => {
  crashCases.forEach((crashCase) => {
    runCaseAlone('MuirProteusStorybookTestInteraction', crashCase);
  });
});

// Stryker parses a JavaScript file with the project's Babel config, which can keep parentheses as nodes.
it('a click on userEvent in parentheses that the Babel config keeps as a node is removed', (t) => {
  const root = muirTempRoot(t, 'muir-parentheses-');
  const file = join(root, 'parentheses.stories.js');

  muirWriteTree(root, {
    'babel.config.json': JSON.stringify({
      parserOpts: { createParenthesizedExpressions: true },
    }),
  });
  const stdout = execFileSync(
    process.execPath,
    [
      ...process.execArgv,
      join(import.meta.dirname, 'support', 'interaction-lines.child.ts'),
      file,
      'await (userEvent).click(button);',
    ],
    { cwd: root, encoding: 'utf8', windowsHide: true },
  );
  // The install logs its lines first; the child prints its result last.
  const lines: unknown = JSON.parse(stdout.trimEnd().split('\n').at(-1) ?? '');

  assert.deepEqual(lines, ['MuirProteusStorybookTestInteraction ;']);
});
