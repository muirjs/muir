import type { NodePath, types } from '@babel/core';

import {
  muirMoiraMutatorsInstall,
  type MuirMoiraMutatorsInstallOptions,
} from './install-mutators.ts';
import {
  muirMoiraMutatorsCorePackageJsons,
  muirMoiraMutatorsResolveEachCore,
  muirMoiraMutatorsResolveInstrumenter,
  type MuirMoiraMutatorsAssertTypes,
  type MuirMoiraMutatorsInstrumenter,
} from './instrumenter.ts';
import { muirMoiraMutatorsFieldOf } from './is-record.ts';

/** The members of the Babel types that a Babel mutator may call; its install checks the instrumenter's for each. */
export const muirMoiraMutatorsBabelBuilders = Object.freeze([
  'arrowFunctionExpression',
  'binaryExpression',
  'blockStatement',
  'booleanLiteral',
  'callExpression',
  'cloneNode',
  'conditionalExpression',
  'emptyStatement',
  'identifier',
  'memberExpression',
  'newExpression',
  'numericLiteral',
  'parenthesizedExpression',
  'stringLiteral',
  'throwStatement',
  'unaryExpression',
] satisfies (keyof typeof types)[]);

/** The Babel types a mutator package's mutators may call: the members it names, and no other. */
export type MuirMoiraMutatorsBabelTypesOf<
  TMembers extends readonly (keyof typeof types)[],
> = Pick<typeof types, TMembers[number]>;

export type MuirMoiraMutatorsBabelTypes = MuirMoiraMutatorsBabelTypesOf<
  typeof muirMoiraMutatorsBabelBuilders
>;

/** A mutator, free of Stryker: it maps a Babel path to replacement nodes. */
export interface MuirMoiraMutatorsBabelMutator<
  TName extends string = string,
  TTypes = MuirMoiraMutatorsBabelTypes,
> {
  /**
   * Letters only, as Stryker's directives match no other character; PascalCase, like Stryker's own mutators. Reports
   * show it, and `excludedMutations` and `// Stryker disable` comments select the mutator by it.
   */
  readonly name: TName;
  /** A TypeScript module in which the mutator makes a mutant; the install's self-check instruments it. */
  readonly sample: string;
  readonly mutate: (path: NodePath, t: TTypes) => Iterable<types.Node>;
  /**
   * Stryker's mutator filter: once the instrumenter leaves a node this mutator mutated, it passes every mutant made in
   * that node, and `false` drops this mutator's mutants of the node.
   */
  readonly filter?: (mutantsInScope: readonly unknown[]) => boolean;
}

/** The shape of Stryker's `NodeMutator`, which the instrumenter's exports keep out of reach. */
export interface MuirMoiraMutatorsStrykerMutator {
  readonly name: string;
  mutate(
    path: NodePath,
    context: { readonly isExpressionContext: boolean },
  ): Iterable<types.Node>;
  readonly filter?:
    | ((mutantsInScope: readonly unknown[]) => boolean)
    | undefined;
}

export type MuirMoiraMutatorsBabelInstrumenter<
  TTypes = MuirMoiraMutatorsBabelTypes,
> = MuirMoiraMutatorsInstrumenter<TTypes>;

export type MuirMoiraMutatorsBabelInstallOptions<
  TTypes = MuirMoiraMutatorsBabelTypes,
> = Pick<
  MuirMoiraMutatorsInstallOptions<
    MuirMoiraMutatorsBabelMutator<string, TTypes>,
    MuirMoiraMutatorsBabelInstrumenter<TTypes>
  >,
  'packageName' | 'installName' | 'removeBuiltIns' | 'sets' | 'options'
>;

/** What a mutator package needs of Babel: the check of the instrumenter's Babel types, its lookup and the install. */
export interface MuirMoiraMutatorsBabelModel<TTypes> {
  /**
   * Has a function for each member the package's mutators may call. The other members can differ, as when the
   * consumer's @babel/core is a newer patch than the instrumenter's.
   */
  readonly assertTypes: MuirMoiraMutatorsAssertTypes<TTypes>;
  readonly resolveInstrumenter: (
    packageName: string,
    corePackage?: string,
  ) => Promise<MuirMoiraMutatorsBabelInstrumenter<TTypes>>;
  /** Installs the mutators into the instrumenter of each core that may run this process, and resolves to them. */
  readonly install: (
    options: MuirMoiraMutatorsBabelInstallOptions<TTypes>,
    resolve?: () => Promise<
      readonly MuirMoiraMutatorsBabelInstrumenter<TTypes>[]
    >,
    warn?: (message: string) => void,
  ) => Promise<readonly MuirMoiraMutatorsBabelMutator<string, TTypes>[]>;
}

/** The Babel model of a package whose mutators call the Babel types named in `members`. */
export function muirMoiraMutatorsBabelModel<
  const TMembers extends readonly (keyof typeof types)[],
>(
  members: TMembers,
): MuirMoiraMutatorsBabelModel<MuirMoiraMutatorsBabelTypesOf<TMembers>> {
  type TTypes = MuirMoiraMutatorsBabelTypesOf<TMembers>;

  function assertTypes(
    value: unknown,
    missing: (name: string) => Error,
  ): asserts value is TTypes {
    const absent = members.filter(
      (member) => typeof muirMoiraMutatorsFieldOf(value, member) !== 'function',
    );

    if (absent.length > 0) {
      throw missing(`Babel types with ${absent.join(', ')}`);
    }
  }

  function resolveInstrumenter(
    packageName: string,
    corePackage: string = muirMoiraMutatorsCorePackageJsons()[0],
  ): Promise<MuirMoiraMutatorsBabelInstrumenter<TTypes>> {
    return muirMoiraMutatorsResolveInstrumenter(
      packageName,
      assertTypes,
      corePackage,
    );
  }

  return {
    assertTypes,
    resolveInstrumenter,
    install: (
      options,
      resolve = () =>
        muirMoiraMutatorsResolveEachCore((corePackage) =>
          resolveInstrumenter(options.packageName, corePackage),
        ),
      warn = console.warn,
    ) =>
      muirMoiraMutatorsInstall({
        ...options,
        resolve,
        toListed: (mutator, { types }) =>
          muirMoiraMutatorsToStrykerMutator(mutator, types),
        warn,
      }),
  };
}

const builtIn: MuirMoiraMutatorsBabelModel<MuirMoiraMutatorsBabelTypes> =
  muirMoiraMutatorsBabelModel(muirMoiraMutatorsBabelBuilders);

/** The check of {@link muirMoiraMutatorsBabelBuilders}, the members proteus-js, -node and -node-test call. */
export const muirMoiraMutatorsAssertBabelTypes: MuirMoiraMutatorsAssertTypes<MuirMoiraMutatorsBabelTypes> =
  builtIn.assertTypes;

export const muirMoiraMutatorsResolveBabelInstrumenter =
  builtIn.resolveInstrumenter;

export const muirMoiraMutatorsInstallBabelMutators = builtIn.install;

/** Yields nothing where Stryker's instrumenter allows no statement, such as a Vue template's expression. */
export function muirMoiraMutatorsToStrykerMutator<TTypes>(
  mutator: MuirMoiraMutatorsBabelMutator<string, TTypes>,
  t: TTypes,
): MuirMoiraMutatorsStrykerMutator {
  return {
    name: mutator.name,
    filter: mutator.filter,
    *mutate(path, { isExpressionContext }) {
      if (!isExpressionContext) {
        yield* mutator.mutate(path, t);
      }
    },
  };
}
