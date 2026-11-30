// Each case must give exactly the MuirProteusMsw mutants it lists, through the real instrumenter with the real install; the
// built-ins' mutants are left out. The install and the instrumentation run while the test file loads, outside every
// case, so Stryker runs every case for a mutant they reach, and an error they throw fails every case.
import assert from 'node:assert/strict';
import { join } from 'node:path';

import { muirTestEach } from '@muirjs/madrox-node-test';
import {
  muirMoiraMutatorsCoreInstrument,
  muirMoiraMutatorsFieldOf,
  type MuirMoiraMutatorsSourceFile,
} from '@muirjs/moira-mutators';
import { muirLoaded } from '@muirjs/test-util-mutator-packages';

import { muirProteusMswMutators } from '../../src/index.ts';
import { muirProteusMswResolveFromCore } from '../../src/install.ts';
import { muirProteusMswMutatorSets } from '../../src/mutators.ts';
import { muirProteusMswPackageName } from '../../src/package-name.ts';
import type { Case } from '../cases.ts';

interface Mutant {
  readonly fileName: string;
  readonly mutatorName: string;
  readonly replacement: string;
}

const ours: ReadonlySet<string> = new Set(
  Object.values(muirProteusMswMutatorSets)
    .flat()
    .map(({ name }) => name),
);

async function mutantsOf(
  files: readonly MuirMoiraMutatorsSourceFile[],
): Promise<readonly Mutant[]> {
  const instrument = await muirMoiraMutatorsCoreInstrument({
    packageName: muirProteusMswPackageName,
    ...(await muirProteusMswResolveFromCore()),
  });
  const mutants = muirMoiraMutatorsFieldOf(
    await instrument(files, [], []),
    'mutants',
  );

  if (!Array.isArray(mutants)) {
    throw new Error('Instrumenter.instrument() gave no mutants');
  }

  return mutants.map((mutant: unknown) => ({
    fileName: String(muirMoiraMutatorsFieldOf(mutant, 'fileName')),
    mutatorName: String(muirMoiraMutatorsFieldOf(mutant, 'mutatorName')),
    replacement: String(muirMoiraMutatorsFieldOf(mutant, 'replacement')),
  }));
}

function fileOf(testCase: Case): string {
  return join(import.meta.dirname, '..', 'out', `${testCase.id}.ts`);
}

function normalize(code: string): string {
  return code.replace(/\s+/g, ' ').trim();
}

export async function runCases(cases: readonly Case[]): Promise<void> {
  const loadedMutants = await muirLoaded(
    muirProteusMswMutators().then(() =>
      mutantsOf(
        cases.map((testCase) => ({
          name: fileOf(testCase),
          content: testCase.source,
        })),
      ),
    ),
  );

  // The name goes in as a value: a $title path would cut a title past 40 characters.
  muirTestEach(
    cases.map((testCase) => [`${testCase.id}: ${testCase.title}`, testCase]),
  )('%s', (_name, testCase) => {
    const actual = loadedMutants()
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

    assert.deepEqual(actual, expected);
  });
}
