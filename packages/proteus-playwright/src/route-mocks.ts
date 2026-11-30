import type { NodePath, types } from '@babel/core';

import {
  muirProteusPlaywrightHasProperty,
  muirProteusPlaywrightIsCall,
  muirProteusPlaywrightIsMember,
  muirProteusPlaywrightMemberNameOf,
  muirProteusPlaywrightOutermost,
  muirProteusPlaywrightPropertyKey,
  muirProteusPlaywrightRowOf,
} from './ast.ts';
import type { MuirProteusPlaywrightMutator } from './mutators.ts';

export function muirProteusPlaywrightFulfillMutator<const TName extends string>(
  name: TName,
  sample: string,
): MuirProteusPlaywrightMutator & { readonly name: TName } {
  return {
    name,
    sample,
    *mutate(path, t) {
      const { node } = path;

      if (isEmptyValue(node)) {
        return;
      }

      if (isFulfillOption(path, 'json')) {
        yield node.type === 'ArrayExpression'
          ? t.arrayExpression([])
          : t.objectExpression([]);
      }

      if (isFulfillOption(path, 'body')) {
        yield t.stringLiteral('');
      }

      if (isFulfillOption(path, 'status')) {
        if (isNumberBetween(node, 200, 399)) {
          yield t.numericLiteral(500);
        }

        if (isNumberBetween(node, 400, 599)) {
          yield t.numericLiteral(200);
        }
      }
    },
  };
}

/** A Route method that settles a request, mapped to the one with the opposite outcome. */
const outcomeFlips: Readonly<Record<string, string>> = {
  abort: 'continue',
  continue: 'abort',
  fallback: 'abort',
};

export function muirProteusPlaywrightOutcomeMutator<const TName extends string>(
  name: TName,
  sample: string,
): MuirProteusPlaywrightMutator & { readonly name: TName } {
  return {
    name,
    sample,
    *mutate(path, t) {
      const { node } = path;

      if (!muirProteusPlaywrightIsCall(node)) {
        return;
      }

      const flipped = muirProteusPlaywrightRowOf(
        outcomeFlips,
        muirProteusPlaywrightMemberNameOf(node.callee),
      );

      if (flipped === undefined) {
        return;
      }

      const route = handlerRouteOf(path, node);

      if (route !== undefined) {
        yield t.callExpression(
          t.memberExpression(t.identifier(route), t.identifier(flipped)),
          [],
        );
      }
    },
  };
}

/** The name of the receiver of `call`, when it is the route parameter of a handler around `path`. */
function handlerRouteOf(
  path: NodePath,
  call: types.CallExpression | types.OptionalCallExpression,
): string | undefined {
  const { callee } = call;
  const route =
    muirProteusPlaywrightIsMember(callee) && callee.object.type === 'Identifier'
      ? callee.object.name
      : undefined;

  return route !== undefined && isInHandlerOf(path, route) ? route : undefined;
}

/** `route`, in the scope of `path`, is the first parameter of a route handler, named on its own or with a default. */
function isInHandlerOf(path: NodePath, route: string): boolean {
  const paramPath = path.scope.getBinding(route)?.path;

  if (paramPath === undefined) {
    return false;
  }

  const param = withoutDefault(paramPath.node);
  const handlerPath = paramPath.parentPath;

  return (
    param.type === 'Identifier' &&
    paramPath.key === 0 &&
    (isRouteAnnotated(param) ||
      isRouteCallback(handlerPath.parent, handlerPath.node))
  );
}

/** The parameter `node` names: the left side of `<name> = <default>`, else `node` itself. */
function withoutDefault(node: types.Node): types.Node {
  return node.type === 'AssignmentPattern' ? node.left : node;
}

/** `handler` is the second argument of `<x>.route(...)`. */
function isRouteCallback(call: types.Node, handler: types.Node): boolean {
  return (
    muirProteusPlaywrightIsCall(call) &&
    call.arguments[1] === handler &&
    muirProteusPlaywrightMemberNameOf(call.callee) === 'route'
  );
}

/** The parameter is written `<name>: Route`. */
function isRouteAnnotated(parameter: types.Identifier): boolean {
  const annotation = parameter.typeAnnotation;

  return (
    annotation?.type === 'TSTypeAnnotation' &&
    annotation.typeAnnotation.type === 'TSTypeReference' &&
    annotation.typeAnnotation.typeName.type === 'Identifier' &&
    annotation.typeAnnotation.typeName.name === 'Route'
  );
}

/** A numeric literal from `min` to `max`. */
function isNumberBetween(node: types.Node, min: number, max: number): boolean {
  return (
    node.type === 'NumericLiteral' && node.value >= min && node.value <= max
  );
}

/** A fulfill option value that is already empty: `{}`, `[]`, `''` or an empty template literal. */
function isEmptyValue(node: types.Node): boolean {
  return (
    (node.type === 'ObjectExpression' && node.properties.length === 0) ||
    (node.type === 'ArrayExpression' && node.elements.length === 0) ||
    (node.type === 'StringLiteral' && node.value === '') ||
    (node.type === 'TemplateLiteral' &&
      node.expressions.length === 0 &&
      node.quasis[0]?.value.cooked === '')
  );
}

/** The value of the property `key` in the object literal that is the first argument of `<route>.fulfill(...)`, under
 * any type wrapper, in a handler of `<route>`. */
function isFulfillOption(path: NodePath, key: string): boolean {
  const property = path.parent;

  if (
    property.type !== 'ObjectProperty' ||
    muirProteusPlaywrightPropertyKey(property) !== key ||
    property.value !== path.node
  ) {
    return false;
  }

  const objectPath = path.parentPath.parentPath;
  const optionsPath = muirProteusPlaywrightOutermost(objectPath);
  const call = optionsPath.parent;

  return (
    muirProteusPlaywrightIsCall(call) &&
    call.arguments[0] === optionsPath.node &&
    !muirProteusPlaywrightHasProperty(objectPath.node, 'response') &&
    muirProteusPlaywrightMemberNameOf(call.callee) === 'fulfill' &&
    handlerRouteOf(path, call) !== undefined
  );
}
