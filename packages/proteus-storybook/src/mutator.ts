import type { types } from '@babel/core';
import type {
  MuirMoiraMutatorsBabelMutator,
  MuirMoiraMutatorsBabelTypesOf,
} from '@muirjs/moira-mutators';

// Each key names its own member, so the compiler rejects a call to a member the table lacks.
const babelTypeMemberTable = Object.freeze({
  cloneNode: 'cloneNode',
  objectExpression: 'objectExpression',
} satisfies { readonly [TMember in keyof typeof types]?: TMember });

export const muirProteusStorybookBabelTypeMembers = Object.freeze(
  Object.values(babelTypeMemberTable),
);

export type MuirProteusStorybookBabelTypes = MuirMoiraMutatorsBabelTypesOf<
  typeof muirProteusStorybookBabelTypeMembers
>;

export type MuirProteusStorybookMutator = MuirMoiraMutatorsBabelMutator<
  string,
  MuirProteusStorybookBabelTypes
>;
