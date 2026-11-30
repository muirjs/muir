import {
  muirMoiraMutatorsBabelModel,
  type MuirMoiraMutatorsBabelInstrumenter,
  type MuirMoiraMutatorsBabelModel,
  type MuirMoiraMutatorsMutatorSets,
} from '@muirjs/moira-mutators';

import {
  muirProteusMswBabelTypeMembers,
  type MuirProteusMswBabelTypes,
  type MuirProteusMswMutator,
} from './mutator.ts';
import { muirProteusMswPackageName } from './package-name.ts';

const babel: MuirMoiraMutatorsBabelModel<MuirProteusMswBabelTypes> =
  muirMoiraMutatorsBabelModel(muirProteusMswBabelTypeMembers);

export type MuirProteusMswInstrumenter =
  MuirMoiraMutatorsBabelInstrumenter<MuirProteusMswBabelTypes>;

export function muirProteusMswResolveFromCore(
  corePackage?: string,
): Promise<MuirProteusMswInstrumenter> {
  return babel.resolveInstrumenter(muirProteusMswPackageName, corePackage);
}

export async function muirProteusMswInstall(
  sets: MuirMoiraMutatorsMutatorSets<MuirProteusMswMutator>,
  options: unknown,
  resolve: () => Promise<readonly MuirProteusMswInstrumenter[]>,
  warn: (message: string) => void = console.warn,
  info: (message: string) => void = console.info,
): Promise<void> {
  const mutators = await babel.install(
    {
      packageName: muirProteusMswPackageName,
      installName: 'muirProteusMswMutators',
      sets,
      options,
    },
    resolve,
    warn,
  );

  info(startLine(sets, mutators));
}

function startLine(
  sets: MuirMoiraMutatorsMutatorSets<MuirProteusMswMutator>,
  mutators: readonly MuirProteusMswMutator[],
): string {
  const namesOf = (listed: readonly MuirProteusMswMutator[]): string =>
    listed.map(({ name }) => name).join(', ');
  const optional = mutators.filter(
    (mutator) => !sets.defaults.includes(mutator),
  );

  const line = `${muirProteusMswPackageName}: ${mutators.length} MuirProteusMsw mutators on, beside Stryker's built-in mutators.`;

  if (mutators.length === 0) {
    return `${line} Off as experimental: ${namesOf(sets.experimental)}; muirProteusMswMutators({ experimental: true }) turns them on.`;
  }

  return optional.length > 0
    ? `${line} Experimental: ${namesOf(optional)}.`
    : line;
}
