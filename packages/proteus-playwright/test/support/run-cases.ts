// Each case must give exactly the mutants it lists, through the real instrumenter with the real install and the
// given options. The install and the instrumentation run while the test file loads, outside every case, so Stryker
// runs every case for a mutant they reach, and an error they throw fails every case.
import assert from 'node:assert/strict';
import { join } from 'node:path';

import { muirTestEach } from '@muirjs/madrox-node-test';
import { muirLoaded } from '@muirjs/test-util-mutator-packages';

import {
  muirProteusPlaywrightMutators,
  type MuirProteusPlaywrightMutatorOptions,
} from '../../src/index.ts';
import { muirProteusPlaywrightResolveFromCore } from '../../src/install.ts';
import type { Case } from '../cases.ts';
import { mutantsOf } from './mutants.ts';

function fileOf(testCase: Case): string {
  return join(import.meta.dirname, '..', 'out', `${testCase.id}.spec.ts`);
}

export async function runCases(
  cases: readonly Case[],
  options?: MuirProteusPlaywrightMutatorOptions,
  testModule = '@playwright/test',
): Promise<void> {
  const source = (testCase: Case): string =>
    `import { expect, test } from '${testModule}';\n\n${testCase.source}\n`;
  const loadedMutants = await muirLoaded(
    (async () => {
      const instrumenter = await muirProteusPlaywrightResolveFromCore();

      await muirProteusPlaywrightMutators(options);

      return mutantsOf(
        instrumenter,
        cases.map((testCase) => ({
          name: fileOf(testCase),
          content: source(testCase),
        })),
      );
    })(),
  );

  // The name goes in as a value: a $title path would cut a title past 40 characters.
  muirTestEach(
    cases.map((testCase) => [`${testCase.id}: ${testCase.title}`, testCase]),
  )('%s', (_name, testCase) => {
    const actual = loadedMutants()
      .filter(({ fileName }) => fileName === fileOf(testCase))
      .map(({ mutatorName, replacement }) => `${mutatorName} ${replacement}`)
      .sort();
    const expected = testCase.expect
      .map(([mutator, replacement]) => `${mutator} ${replacement}`)
      .sort();

    assert.deepEqual(actual, expected);
  });
}
