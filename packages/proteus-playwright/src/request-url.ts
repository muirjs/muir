import type { NodePath, types } from '@babel/core';

import {
  muirProteusPlaywrightHasProperty,
  muirProteusPlaywrightIsCall,
  muirProteusPlaywrightIsMember,
  muirProteusPlaywrightIsRequestContext,
  muirProteusPlaywrightIsRequestFactory,
  muirProteusPlaywrightMemberNameOf,
} from './ast.ts';
import type { MuirProteusPlaywrightMutator } from './mutators.ts';

/** The methods that send a GET or HEAD request; `fetch` sends a GET unless it has a method option. */
const getMethods: readonly unknown[] = ['get', 'head', 'fetch'];
/** The URL parser reads any two of `/` and `\` at the start of a URL as the start of a host. */
const absolute = /^([a-z][a-z0-9+.-]*:|[\\/]{2})/i;
const localHost =
  /^(https?:)?[\\/]{2}(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])([:/?#]|$)/i;

/** An absolute URL to a host other than this machine: emptying it would leave the service under test. */
function isThirdParty(url: string): boolean {
  return absolute.test(url) && !localHost.test(url);
}

/** A string or template literal whose text starts with an absolute URL to a host other than this machine. */
export function muirProteusPlaywrightNamesThirdParty(
  node: types.Node | undefined,
): boolean {
  const text = urlText(node);

  return text !== undefined && isThirdParty(text);
}

export function muirProteusPlaywrightRequestUrlMutator<
  const TName extends string,
>(
  name: TName,
  sample: string,
): MuirProteusPlaywrightMutator & { readonly name: TName } {
  return {
    name,
    sample,
    *mutate(path, t) {
      if (
        isCandidate(path.node) &&
        (isReadUrlArgument(path) || isLoopUrl(path))
      ) {
        yield t.stringLiteral('');
      }
    },
  };
}

/** A string or template literal that is not empty and does not name a third-party host. */
function isCandidate(node: types.Node): boolean {
  const text = urlText(node);

  return (
    text !== undefined &&
    (text !== '' || hasExpressions(node)) &&
    !isThirdParty(text)
  );
}

/** The URL argument of a GET or HEAD request call whose result is read. */
function isReadUrlArgument(path: NodePath): boolean {
  const call = path.parent;

  if (
    !('arguments' in call) ||
    call.arguments[0] !== path.node ||
    !muirProteusPlaywrightIsMember(call.callee)
  ) {
    return false;
  }

  const method = muirProteusPlaywrightMemberNameOf(call.callee);

  return (
    isRequestReceiver(path, call.callee.object) &&
    getMethods.includes(method) &&
    !(method === 'fetch' && hasMethodOption(call.arguments[1])) &&
    resultIsRead(path.parentPath)
  );
}

/** An element of the array of `for (const <x> of [...])` where `<x>` is a read URL argument in the loop. */
function isLoopUrl(path: NodePath): boolean {
  if (path.listKey !== 'elements') {
    return false;
  }

  const loop = path.parentPath.parentPath;

  if (
    !loop.isForOfStatement() ||
    loop.node.left.type !== 'VariableDeclaration'
  ) {
    return false;
  }

  const variable = loop.node.left.declarations[0]?.id;

  return (
    variable?.type === 'Identifier' &&
    loop.scope
      .getBinding(variable.name)
      ?.referencePaths.some(isReadUrlArgument) === true
  );
}

/** The text of a string literal, or of a template literal up to its first expression. */
function urlText(node: types.Node | undefined): string | undefined {
  if (node?.type === 'StringLiteral') {
    return node.value;
  }

  return node?.type === 'TemplateLiteral'
    ? String(node.quasis[0]?.value.cooked)
    : undefined;
}

function hasExpressions(node: types.Node): boolean {
  return node.type === 'TemplateLiteral' && node.expressions.length > 0;
}

/** A request context: one by `isRequestContext`, or a name bound to `await <request factory>.newContext(...)`. */
function isRequestReceiver(path: NodePath, node: types.Node): boolean {
  if (muirProteusPlaywrightIsRequestContext(path, node)) {
    return true;
  }

  const binding =
    node.type === 'Identifier' ? path.scope.getBinding(node.name) : undefined;

  if (binding === undefined) {
    return false;
  }

  const declarator = binding.path.node;

  return (
    (declarator.type === 'VariableDeclarator' &&
      isNewContextCall(declarator.init)) ||
    binding.constantViolations.some(
      ({ node: assignment }) =>
        'right' in assignment && isNewContextCall(assignment.right),
    )
  );
}

function isNewContextCall(node: types.Node | null | undefined): boolean {
  const call = node?.type === 'AwaitExpression' ? node.argument : node;

  return (
    muirProteusPlaywrightIsCall(call) &&
    muirProteusPlaywrightIsMember(call.callee) &&
    muirProteusPlaywrightMemberNameOf(call.callee) === 'newContext' &&
    muirProteusPlaywrightIsRequestFactory(call.callee.object)
  );
}

function resultIsRead(callPath: NodePath): boolean {
  const { parentPath } = callPath;
  const userPath = parentPath.isAwaitExpression()
    ? parentPath.parentPath
    : parentPath;
  const user = userPath.node;

  if (user.type === 'ExpressionStatement') {
    return false;
  }

  if (user.type === 'UnaryExpression') {
    return user.operator !== 'void';
  }

  if (user.type === 'AssignmentExpression') {
    const { left } = user;

    return (
      userPath.parent.type !== 'ExpressionStatement' ||
      left.type !== 'Identifier' ||
      isReadVariable(userPath, left)
    );
  }

  const id = 'id' in user ? user.id : undefined;

  return id?.type !== 'Identifier' || isReadVariable(userPath, id);
}

/** The variable that `identifier` names has a reference outside a console call. */
function isReadVariable(path: NodePath, identifier: types.Identifier): boolean {
  return (
    path.scope
      .getBinding(identifier.name)
      ?.referencePaths.some((reference) => !isInConsoleCall(reference)) === true
  );
}

/** Some call around `path` is `console.<x>(...)`. */
function isInConsoleCall(path: NodePath): boolean {
  return (
    path.findParent(({ node }) => {
      if (!('callee' in node) || !muirProteusPlaywrightIsMember(node.callee)) {
        return false;
      }

      const { object } = node.callee;

      return object.type === 'Identifier' && object.name === 'console';
    }) !== null
  );
}

/** The options argument names a method, or may: it is no object literal, or it holds a spread. `get` and `head` set
 * their own method over any option, so only `fetch` asks. */
function hasMethodOption(options: types.Node | undefined): boolean {
  if (options === undefined) {
    return false;
  }

  return (
    options.type !== 'ObjectExpression' ||
    options.properties.some((property) => property.type === 'SpreadElement') ||
    muirProteusPlaywrightHasProperty(options, 'method')
  );
}
