import {
  muirMoiraMutatorsBabelModel,
  type MuirMoiraMutatorsBabelInstrumenter,
  type MuirMoiraMutatorsBabelModel,
  type MuirMoiraMutatorsMutatorSets,
} from '@muirjs/moira-mutators';

import {
  muirProteusStorybookBabelTypeMembers,
  type MuirProteusStorybookBabelTypes,
  type MuirProteusStorybookMutator,
} from './mutator.ts';
import { muirProteusStorybookPackageName } from './package-name.ts';

const babel: MuirMoiraMutatorsBabelModel<MuirProteusStorybookBabelTypes> =
  muirMoiraMutatorsBabelModel(muirProteusStorybookBabelTypeMembers);

export type MuirProteusStorybookInstrumenter =
  MuirMoiraMutatorsBabelInstrumenter<MuirProteusStorybookBabelTypes>;

export function muirProteusStorybookResolveFromCore(
  corePackage?: string,
): Promise<MuirProteusStorybookInstrumenter> {
  return babel.resolveInstrumenter(
    muirProteusStorybookPackageName,
    corePackage,
  );
}

export async function muirProteusStorybookInstall(
  sets: MuirMoiraMutatorsMutatorSets<MuirProteusStorybookMutator>,
  options: unknown,
  resolve: () => Promise<readonly MuirProteusStorybookInstrumenter[]>,
  warn: (message: string) => void = console.warn,
  info: (message: string) => void = console.info,
): Promise<void> {
  const mutators = await babel.install(
    {
      packageName: muirProteusStorybookPackageName,
      installName: 'muirProteusStorybookMutators',
      sets,
      options,
    },
    resolve,
    warn,
  );

  info(startLine(sets, mutators));
}

function startLine(
  sets: MuirMoiraMutatorsMutatorSets<MuirProteusStorybookMutator>,
  mutators: readonly MuirProteusStorybookMutator[],
): string {
  const optional = mutators.filter(
    (mutator) => !sets.defaults.includes(mutator),
  );

  return (
    `${muirProteusStorybookPackageName}: ${mutators.length} MuirProteusStorybook mutators on, beside Stryker's built-in mutators.` +
    (optional.length > 0
      ? ` Opt-in or experimental: ${optional.map(({ name }) => name).join(', ')}.`
      : '')
  );
}
