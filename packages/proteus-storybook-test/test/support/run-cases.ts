// Each case must give exactly the mutants it lists of one mutator and of every mutator outside this package (so a
// built-in that is not removed shows up), through the real instrumenter with the real install and the given options.
// The install and the instrumentation run while the test file loads, outside every case, so Stryker runs every case
// for a mutant they reach, and an error they throw fails every case.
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

import {
  muirProteusStorybookTestMutators,
  type MuirProteusStorybookTestMutatorOptions,
} from '../../src/index.ts';
import { muirProteusStorybookTestResolveFromCore } from '../../src/install.ts';
import { muirProteusStorybookTestMutatorSets } from '../../src/mutators.ts';
import { muirProteusStorybookTestPackageName } from '../../src/package-name.ts';
import type { Case } from './case.ts';

interface Mutant {
  readonly fileName: string;
  readonly mutatorName: string;
  readonly replacement: string;
}

async function mutantsOf(
  files: readonly MuirMoiraMutatorsSourceFile[],
): Promise<readonly Mutant[]> {
  const instrument = await muirMoiraMutatorsCoreInstrument({
    packageName: muirProteusStorybookTestPackageName,
    ...(await muirProteusStorybookTestResolveFromCore()),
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
  return join(import.meta.dirname, '..', 'out', `${testCase.id}.stories.ts`);
}

function mutantLine(mutatorName: string, replacement: string): string {
  return `${mutatorName} ${replacement.replace(/\s+/g, ' ').trim()}`;
}

/** Each file's mutants of `mutatorName` and of every mutator outside this package, as sorted `<mutator> <replacement>` lines. */
export async function mutantLinesByFile(
  files: readonly MuirMoiraMutatorsSourceFile[],
  mutatorName: string,
): Promise<ReadonlyMap<string, readonly string[]>> {
  const mutants = await mutantsOf(files);
  const ownNames: ReadonlySet<string> = new Set(
    Object.values(muirProteusStorybookTestMutatorSets)
      .flat()
      .map(({ name }) => name),
  );

  return new Map(
    files.map(({ name }) => [
      name,
      mutants
        .filter(
          (mutant) =>
            mutant.fileName === name &&
            (mutant.mutatorName === mutatorName ||
              !ownNames.has(mutant.mutatorName)),
        )
        .map((mutant) => mutantLine(mutant.mutatorName, mutant.replacement))
        .sort(),
    ]),
  );
}

async function installAndInstrument(
  mutatorName: string,
  cases: readonly Case[],
  options: MuirProteusStorybookTestMutatorOptions | undefined,
): Promise<ReadonlyMap<string, readonly string[]>> {
  await muirProteusStorybookTestMutators(options);

  return mutantLinesByFile(
    cases.map((testCase) => ({
      name: fileOf(testCase),
      content: testCase.source,
    })),
    mutatorName,
  );
}

/** The mutant lines the case lists, sorted. */
function expectedLines(testCase: Case): string[] {
  return testCase.expect
    .map(([mutator, replacement]) => mutantLine(mutator, replacement))
    .sort();
}

/** One case in its own test, which installs and instruments too, so that a crash fails only this case. */
export function runCaseAlone(
  mutatorName: string,
  testCase: Case,
  options?: MuirProteusStorybookTestMutatorOptions,
): void {
  it(`${testCase.id}: ${testCase.title}`, async () => {
    const lines = await installAndInstrument(mutatorName, [testCase], options);

    assert.deepEqual(lines.get(fileOf(testCase)), expectedLines(testCase));
  });
}

export async function runCases(
  mutatorName: string,
  cases: readonly Case[],
  options?: MuirProteusStorybookTestMutatorOptions,
): Promise<void> {
  const loadedLines = await muirLoaded(
    installAndInstrument(mutatorName, cases, options),
  );

  // The name goes in as a value: a $title path would cut a title past 40 characters.
  muirTestEach(
    cases.map((testCase) => [`${testCase.id}: ${testCase.title}`, testCase]),
  )('%s', (_name, testCase) => {
    assert.deepEqual(
      loadedLines().get(fileOf(testCase)),
      expectedLines(testCase),
    );
  });
}
