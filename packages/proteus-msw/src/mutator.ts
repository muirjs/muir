import type { types } from '@babel/core';
import type {
  MuirMoiraMutatorsBabelMutator,
  MuirMoiraMutatorsBabelTypesOf,
} from '@muirjs/moira-mutators';

// Each key names its own member, so the compiler rejects a call to a member the table lacks.
const babelTypeMemberTable = Object.freeze({
  arrayExpression: 'arrayExpression',
  callExpression: 'callExpression',
  cloneNode: 'cloneNode',
  identifier: 'identifier',
  memberExpression: 'memberExpression',
  nullLiteral: 'nullLiteral',
  objectExpression: 'objectExpression',
  stringLiteral: 'stringLiteral',
} satisfies { readonly [TMember in keyof typeof types]?: TMember });

export const muirProteusMswBabelTypeMembers = Object.freeze(
  Object.values(babelTypeMemberTable),
);

export type MuirProteusMswBabelTypes = MuirMoiraMutatorsBabelTypesOf<
  typeof muirProteusMswBabelTypeMembers
>;

export type MuirProteusMswMutator = MuirMoiraMutatorsBabelMutator<
  string,
  MuirProteusMswBabelTypes
>;
