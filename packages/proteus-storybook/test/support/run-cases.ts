// Each case must give exactly the MuirProteusStorybook mutants it lists, through the real instrumenter with the real install;
// the built-ins' mutants are left out. The install and the instrumentation run while the test file loads, outside
// every case, so Stryker runs every case for a mutant they reach, and an error they throw fails every case.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { it } from 'node:test';

import { muirTestEach } from '@muirjs/madrox-node-test';
import { muirLoaded } from '@muirjs/test-util-mutator-packages';
import {
  muirMoiraMutatorsCoreInstrument,
  muirMoiraMutatorsFieldOf,
  type MuirMoiraMutatorsSourceFile,
} from '@muirjs/moira-mutators';

import { muirProteusStorybookMutators } from '../../src/index.ts';
import { muirProteusStorybookResolveFromCore } from '../../src/install.ts';
import { muirProteusStorybookMutatorSets } from '../../src/mutators.ts';
import { muirProteusStorybookPackageName } from '../../src/package-name.ts';
import type { Case } from './case.ts';

interface Mutant {
  readonly fileName: string;
  readonly mutatorName: string;
  readonly replacement: string;
}

const ours: ReadonlySet<string> = new Set(
  Object.values(muirProteusStorybookMutatorSets)
    .flat()
    .map(({ name }) => name),
);

async function mutantsOf(
  files: readonly MuirMoiraMutatorsSourceFile[],
): Promise<readonly Mutant[]> {
  const instrument = await muirMoiraMutatorsCoreInstrument({
    packageName: muirProteusStorybookPackageName,
    ...(await muirProteusStorybookResolveFromCore()),
  });
  const mutants = muirMoiraMutatorsFieldOf(
    await instrument(files, [], []),
    'mutants',
  );

  if (!Array.isArray(mutants)) {
    throw new Error('Instrumenter.instrument() gave no mutants');
  }

  return mutants.map((mutant: unknown) => ({
    fileName: stringField(mutant, 'fileName'),
    mutatorName: stringField(mutant, 'mutatorName'),
    replacement: stringField(mutant, 'replacement'),
  }));
}

function stringField(mutant: unknown, key: string): string {
  const value = muirMoiraMutatorsFieldOf(mutant, key);

  if (typeof value !== 'string') {
    throw new TypeError(
      `Instrumenter.instrument() gave a mutant with no ${key}`,
    );
  }

  return value;
}

function fileOf(testCase: Case): string {
  return join(import.meta.dirname, '..', 'out', `${testCase.id}.stories.ts`);
}

function normalize(code: string): string {
  return code.replace(/\s+/g, ' ').trim();
}

async function installAndInstrument(
  cases: readonly Case[],
): Promise<readonly Mutant[]> {
  await muirProteusStorybookMutators({
    experimental: { MuirProteusStorybookArgs: true },
  });

  return mutantsOf(
    cases.map((testCase) => ({
      name: fileOf(testCase),
      content: testCase.source,
    })),
  );
}

/** The case's own mutants and the ones it lists, as sorted `<mutator> <replacement>` lines. */
function linesOf(
  mutants: readonly Mutant[],
  testCase: Case,
): { readonly actual: string[]; readonly expected: string[] } {
  const actual = mutants
    .filter(
      ({ fileName, mutatorName }) =>
        fileName === fileOf(testCase) && ours.has(mutatorName),
    )
    .map(
      ({ mutatorName, replacement }) =>
        `${mutatorName} ${normalize(replacement)}`,
    )
    .sort();
  const expected = testCase.expect
    .map(([mutator, replacement]) => `${mutator} ${normalize(replacement)}`)
    .sort();

  return { actual, expected };
}

/** One case in its own test, which installs and instruments too, so that a crash fails only this case. */
export function runCaseAlone(testCase: Case): void {
  it(`${testCase.id}: ${testCase.title}`, async () => {
    const { actual, expected } = linesOf(
      await installAndInstrument([testCase]),
      testCase,
    );

    assert.deepEqual(actual, expected);
  });
}

export async function runCases(cases: readonly Case[]): Promise<void> {
  const loadedMutants = await muirLoaded(installAndInstrument(cases));

  // The name goes in as a value: a $title path would cut a title past 40 characters.
  muirTestEach(
    cases.map((testCase) => [`${testCase.id}: ${testCase.title}`, testCase]),
  )('%s', (_name, testCase) => {
    const { actual, expected } = linesOf(loadedMutants(), testCase);

    assert.deepEqual(actual, expected);
  });
}
