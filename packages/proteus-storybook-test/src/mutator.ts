import type { types } from '@babel/core';
import type {
  MuirMoiraMutatorsBabelMutator,
  MuirMoiraMutatorsBabelTypesOf,
} from '@muirjs/moira-mutators';

// Each key names its own member, so the compiler rejects a call to a member the table lacks.
const babelTypeMemberTable = Object.freeze({
  arrowFunctionExpression: 'arrowFunctionExpression',
  awaitExpression: 'awaitExpression',
  blockStatement: 'blockStatement',
  callExpression: 'callExpression',
  cloneNode: 'cloneNode',
  emptyStatement: 'emptyStatement',
  expressionStatement: 'expressionStatement',
  identifier: 'identifier',
  isNode: 'isNode',
  isStatement: 'isStatement',
  memberExpression: 'memberExpression',
  newExpression: 'newExpression',
  objectExpression: 'objectExpression',
  sequenceExpression: 'sequenceExpression',
  stringLiteral: 'stringLiteral',
} satisfies { readonly [TMember in keyof typeof types]?: TMember });

export const muirProteusStorybookTestBabelTypeMembers = Object.freeze(
  Object.values(babelTypeMemberTable),
);

export type MuirProteusStorybookTestBabelTypes = MuirMoiraMutatorsBabelTypesOf<
  typeof muirProteusStorybookTestBabelTypeMembers
>;

export type MuirProteusStorybookTestMutator = MuirMoiraMutatorsBabelMutator<
  string,
  MuirProteusStorybookTestBabelTypes
>;
