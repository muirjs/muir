import type { types } from '@babel/core';

import {
  muirProteusPlaywrightIsCall,
  muirProteusPlaywrightIsTestCallee,
} from './ast.ts';

export function muirProteusPlaywrightLooksLikePlaywrightTest(
  program: types.Program,
): boolean {
  return program.body.some(
    (statement) =>
      isPlaywrightImport(statement) || isTopLevelTestCall(statement),
  );
}

function isPlaywrightImport(statement: types.Statement): boolean {
  return (
    statement.type === 'ImportDeclaration' &&
    statement.source.value.startsWith('@playwright/')
  );
}

function isTopLevelTestCall(statement: types.Statement): boolean {
  if (statement.type !== 'ExpressionStatement') {
    return false;
  }

  const call = statement.expression;

  return (
    muirProteusPlaywrightIsCall(call) &&
    muirProteusPlaywrightIsTestCallee(call.callee)
  );
}
