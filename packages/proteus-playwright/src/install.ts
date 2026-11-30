import type { NodePath, types } from '@babel/core';
import {
  muirMoiraMutatorsBabelModel,
  muirMoiraMutatorsBuiltInNames,
  muirMoiraMutatorsFieldOf,
  muirMoiraMutatorsIsSelfCheckFile,
  type MuirMoiraMutatorsAssertTypes,
  type MuirMoiraMutatorsBabelInstrumenter,
  type MuirMoiraMutatorsBabelModel,
  type MuirMoiraMutatorsBabelTypesOf,
  type MuirMoiraMutatorsMutatorSets,
} from '@muirjs/moira-mutators';

import type { MuirProteusPlaywrightMutator } from './mutators.ts';
import { muirProteusPlaywrightPackageName } from './package-name.ts';
import { muirProteusPlaywrightLooksLikePlaywrightTest } from './playwright-test.ts';

// Each key names its own member, so the compiler rejects a call to a member the table lacks.
const babelTypeMemberTable = Object.freeze({
  arrayExpression: 'arrayExpression',
  booleanLiteral: 'booleanLiteral',
  callExpression: 'callExpression',
  cloneNode: 'cloneNode',
  emptyStatement: 'emptyStatement',
  identifier: 'identifier',
  isNode: 'isNode',
  memberExpression: 'memberExpression',
  numericLiteral: 'numericLiteral',
  objectExpression: 'objectExpression',
  stringLiteral: 'stringLiteral',
} satisfies { readonly [TMember in keyof typeof types]?: TMember });

const babelTypeMembers = Object.freeze(Object.values(babelTypeMemberTable));

export type MuirProteusPlaywrightBabelTypes = MuirMoiraMutatorsBabelTypesOf<
  typeof babelTypeMembers
>;

const babel: MuirMoiraMutatorsBabelModel<MuirProteusPlaywrightBabelTypes> =
  muirMoiraMutatorsBabelModel(babelTypeMembers);

export type MuirProteusPlaywrightInstrumenter =
  MuirMoiraMutatorsBabelInstrumenter<MuirProteusPlaywrightBabelTypes>;

export const muirProteusPlaywrightAssertBabelTypes: MuirMoiraMutatorsAssertTypes<MuirProteusPlaywrightBabelTypes> =
  babel.assertTypes;

export function muirProteusPlaywrightResolveFromCore(
  corePackage?: string,
): Promise<MuirProteusPlaywrightInstrumenter> {
  return babel.resolveInstrumenter(
    muirProteusPlaywrightPackageName,
    corePackage,
  );
}

export async function muirProteusPlaywrightInstall(
  sets: MuirMoiraMutatorsMutatorSets<MuirProteusPlaywrightMutator>,
  options: unknown,
  resolve: () => Promise<readonly MuirProteusPlaywrightInstrumenter[]>,
  warn: (message: string) => void = console.warn,
  info: (message: string) => void = console.info,
): Promise<void> {
  const warning = (
    mutator: MuirProteusPlaywrightMutator,
  ): MuirProteusPlaywrightMutator => ({
    ...mutator,
    mutate: (path, t) => {
      warnAboutProgram(path, warn);

      return mutator.mutate(path, t);
    },
  });
  const warningSets = {
    defaults: sets.defaults.map(warning),
    optIn: sets.optIn.map(warning),
    experimental: sets.experimental.map(warning),
  };
  const mutators = await babel.install(
    {
      packageName: muirProteusPlaywrightPackageName,
      installName: 'muirProteusPlaywrightMutators',
      removeBuiltIns: true,
      sets: warningSets,
      options,
    },
    resolve,
    warn,
  );

  info(startLine(warningSets, mutators));
}

// The file names warned about in this process, whatever the number of installs.
const warnedFiles = new Set<string>();

function warnAboutProgram(
  path: NodePath,
  warn: (message: string) => void,
): void {
  // Babel types the hub without the File that @babel/core's hub holds.
  const file = muirMoiraMutatorsFieldOf(
    muirMoiraMutatorsFieldOf(
      muirMoiraMutatorsFieldOf(path.hub, 'file'),
      'opts',
    ),
    'filename',
  );
  const { node } = path;

  if (
    typeof file === 'string' &&
    node.type === 'Program' &&
    !muirMoiraMutatorsIsSelfCheckFile(file) &&
    !warnedFiles.has(file) &&
    !muirProteusPlaywrightLooksLikePlaywrightTest(node)
  ) {
    warnedFiles.add(file);
    warn(
      `${file}: ${muirProteusPlaywrightPackageName} turned Stryker's built-in mutators off for every file in this run, and this ` +
        'file does not look like Playwright test code (no @playwright/ import, no top-level test call). Mutate ' +
        'app code in a separate Stryker config.',
    );
  }
}

function startLine(
  sets: MuirMoiraMutatorsMutatorSets<MuirProteusPlaywrightMutator>,
  mutators: readonly MuirProteusPlaywrightMutator[],
): string {
  const defaults = new Set(sets.defaults);
  const optional = mutators.filter((mutator) => !defaults.has(mutator));

  return (
    `${muirProteusPlaywrightPackageName}: Stryker's ${muirMoiraMutatorsBuiltInNames.length} built-in mutators are off for every file in this run; ` +
    `${mutators.length} MuirProteusPlaywright mutators on.` +
    (optional.length > 0
      ? ` Opt-in or experimental: ${optional.map(({ name }) => name).join(', ')}.`
      : '')
  );
}
