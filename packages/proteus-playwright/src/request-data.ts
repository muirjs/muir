import type { NodePath, types } from '@babel/core';

import {
  muirProteusPlaywrightIsMember,
  muirProteusPlaywrightIsRequestContext,
  muirProteusPlaywrightMemberNameOf,
  muirProteusPlaywrightOutermost,
  muirProteusPlaywrightPropertyKey,
  muirProteusPlaywrightUnwrapped,
} from './ast.ts';
import type { MuirProteusPlaywrightMutator } from './mutators.ts';
import { muirProteusPlaywrightNamesThirdParty } from './request-url.ts';

const payloadKeys: readonly unknown[] = ['data', 'form', 'params'];
const payloadMethods: readonly unknown[] = [
  'get',
  'post',
  'put',
  'patch',
  'delete',
  'fetch',
];

export function muirProteusPlaywrightRequestDataMutator<
  const TName extends string,
>(
  name: TName,
  sample: string,
): MuirProteusPlaywrightMutator & { readonly name: TName } {
  return {
    name,
    sample,
    *mutate(path, t) {
      if (!inPayload(path)) {
        return;
      }

      const { node } = path;

      if (node.type === 'StringLiteral') {
        yield t.stringLiteral(`${node.value}x`);
      }

      if (node.type === 'NumericLiteral') {
        yield t.numericLiteral(node.value + 1);
      }

      if (node.type === 'BooleanLiteral') {
        yield t.booleanLiteral(!node.value);
      }
    },
  };
}

/** `path` sits, through object values and array elements, inside the object that is the value of a payload property. */
function inPayload(path: NodePath): boolean {
  const outer = muirProteusPlaywrightOutermost(path);
  const { parentPath } = outer;

  if (outer.key === 'value') {
    return (
      (muirProteusPlaywrightUnwrapped(outer.node).type === 'ObjectExpression' &&
        isPayload(parentPath)) ||
      inPayload(parentPath.parentPath)
    );
  }

  return outer.parent.type === 'ArrayExpression' && inPayload(parentPath);
}

/** A payload property of the options argument of a request call. */
function isPayload(propertyPath: NodePath): boolean {
  const optionsPath = muirProteusPlaywrightOutermost(propertyPath.parentPath);
  const call = optionsPath.parent;

  return (
    payloadKeys.includes(muirProteusPlaywrightPropertyKey(propertyPath.node)) &&
    'arguments' in call &&
    call.arguments[1] === optionsPath.node &&
    isPayloadCall(optionsPath, call)
  );
}

/** A request call on a request context, unless it goes to another host, whose data a changed payload would write. */
function isPayloadCall(
  path: NodePath,
  call:
    | types.CallExpression
    | types.NewExpression
    | types.OptionalCallExpression,
): boolean {
  const { callee } = call;

  return (
    muirProteusPlaywrightIsMember(callee) &&
    muirProteusPlaywrightIsRequestContext(path, callee.object) &&
    payloadMethods.includes(muirProteusPlaywrightMemberNameOf(callee)) &&
    !muirProteusPlaywrightNamesThirdParty(call.arguments[0])
  );
}
