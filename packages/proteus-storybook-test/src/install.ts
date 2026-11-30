import {
  muirMoiraMutatorsBabelModel,
  muirMoiraMutatorsBuiltInNames,
  type MuirMoiraMutatorsAssertTypes,
  type MuirMoiraMutatorsBabelInstrumenter,
  type MuirMoiraMutatorsBabelModel,
  type MuirMoiraMutatorsMutatorSets,
} from '@muirjs/moira-mutators';

import {
  muirProteusStorybookTestBabelTypeMembers,
  type MuirProteusStorybookTestBabelTypes,
  type MuirProteusStorybookTestMutator,
} from './mutator.ts';
import { muirProteusStorybookTestPackageName } from './package-name.ts';

const babel: MuirMoiraMutatorsBabelModel<MuirProteusStorybookTestBabelTypes> =
  muirMoiraMutatorsBabelModel(muirProteusStorybookTestBabelTypeMembers);

export type MuirProteusStorybookTestInstrumenter =
  MuirMoiraMutatorsBabelInstrumenter<MuirProteusStorybookTestBabelTypes>;

export const muirProteusStorybookTestAssertBabelTypes: MuirMoiraMutatorsAssertTypes<MuirProteusStorybookTestBabelTypes> =
  babel.assertTypes;

export function muirProteusStorybookTestResolveFromCore(
  corePackage?: string,
): Promise<MuirProteusStorybookTestInstrumenter> {
  return babel.resolveInstrumenter(
    muirProteusStorybookTestPackageName,
    corePackage,
  );
}

export async function muirProteusStorybookTestInstall(
  sets: MuirMoiraMutatorsMutatorSets<MuirProteusStorybookTestMutator>,
  options: unknown,
  resolve: () => Promise<readonly MuirProteusStorybookTestInstrumenter[]>,
  warn: (message: string) => void = console.warn,
  info: (message: string) => void = console.info,
): Promise<void> {
  const mutators = await babel.install(
    {
      packageName: muirProteusStorybookTestPackageName,
      installName: 'muirProteusStorybookTestMutators',
      removeBuiltIns: true,
      sets,
      options,
    },
    resolve,
    warn,
  );

  info(startLine(sets, mutators));
}

function startLine(
  sets: MuirMoiraMutatorsMutatorSets<MuirProteusStorybookTestMutator>,
  mutators: readonly MuirProteusStorybookTestMutator[],
): string {
  const optional = mutators.filter(
    (mutator) => !sets.defaults.includes(mutator),
  );

  return (
    `${muirProteusStorybookTestPackageName}: Stryker's ${muirMoiraMutatorsBuiltInNames.length} built-in mutators are off for every file in this run; ` +
    `${mutators.length} MuirProteusStorybookTest mutators on.` +
    (optional.length > 0
      ? ` Opt-in or experimental: ${optional.map(({ name }) => name).join(', ')}.`
      : '')
  );
}
