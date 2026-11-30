import {
  muirMoiraStorybookCalledMethod,
  muirMoiraStorybookCalleeMember,
  muirMoiraStorybookExpressionOf,
  muirMoiraStorybookIsAssignmentExpression,
  muirMoiraStorybookIsBooleanLiteral,
  muirMoiraStorybookIsComputed,
  muirMoiraStorybookIsExportNamedDeclaration,
  muirMoiraStorybookIsIdentifier,
  muirMoiraStorybookIsMember,
  muirMoiraStorybookIsMethodCall,
  muirMoiraStorybookIsNode,
  muirMoiraStorybookIsNumericLiteral,
  muirMoiraStorybookIsPlainMember,
  muirMoiraStorybookIsSpreadElement,
  muirMoiraStorybookIsStringLiteral,
  muirMoiraStorybookIsTemplateLiteral,
  muirMoiraStorybookIsTypeWrapper,
  muirMoiraStorybookIsUnaryExpression,
  muirMoiraStorybookNameOf,
  type MuirMoiraStorybookMethodCall,
  type MuirMoiraStorybookNode,
} from './node-views.ts';

/** `node` inside any casts, non-null assertions and parentheses around it. */
export function muirMoiraStorybookUnwrap(
  node: MuirMoiraStorybookNode | null | undefined,
): MuirMoiraStorybookNode | undefined {
  if (muirMoiraStorybookIsTypeWrapper(node)) {
    return muirMoiraStorybookUnwrap(node.expression);
  }

  return node ?? undefined;
}

/** The value of a string, number, boolean or `null` literal, a template literal with no expression, or a negated number literal. */
export function muirMoiraStorybookPrimitiveLiteralOf(
  node: unknown,
): { readonly value: unknown } | undefined {
  if (!muirMoiraStorybookIsNode(node)) {
    return undefined;
  }

  if (node.type === 'NullLiteral') {
    return { value: null };
  }

  if (
    muirMoiraStorybookIsStringLiteral(node) ||
    muirMoiraStorybookIsNumericLiteral(node) ||
    muirMoiraStorybookIsBooleanLiteral(node)
  ) {
    return { value: node.value };
  }

  if (muirMoiraStorybookIsTemplateLiteral(node)) {
    // A cooked value is missing only in a tagged template, whose quasi no reader hands here.
    const [cooked, ...more] = node.quasis.map(({ value }) => value.cooked);

    return more.length === 0 ? { value: cooked } : undefined;
  }

  return muirMoiraStorybookIsUnaryExpression(node) &&
    node.operator === '-' &&
    muirMoiraStorybookIsNumericLiteral(node.argument)
    ? { value: -node.argument.value }
    : undefined;
}

/** The declaration an `export` statement holds, or the statement itself. */
export function muirMoiraStorybookDeclarationOf(
  statement: MuirMoiraStorybookNode,
): MuirMoiraStorybookNode | undefined {
  return muirMoiraStorybookIsExportNamedDeclaration(statement)
    ? (statement.declaration ?? undefined)
    : statement;
}

const storyFactories: readonly unknown[] = ['story', 'extend'];

/** Storybook 10.6.5 `isCsfFactoryCall`: a `.story()` or `.extend()` call on a plain name. */
export function muirMoiraStorybookIsStoryFactoryCall(
  node: MuirMoiraStorybookNode | undefined,
): node is MuirMoiraStorybookMethodCall {
  return (
    muirMoiraStorybookIsIdentifier(
      muirMoiraStorybookCalleeMember(node)?.object,
    ) && storyFactories.includes(muirMoiraStorybookCalledMethod(node))
  );
}

/** The object a story is written as: the argument of a `.story()` or `.extend()` call, or the story's own value. */
export function muirMoiraStorybookStoryArgument(
  init: MuirMoiraStorybookNode | null | undefined,
): MuirMoiraStorybookNode | undefined {
  const current = muirMoiraStorybookUnwrap(init);

  return muirMoiraStorybookIsStoryFactoryCall(current)
    ? current.arguments[0]
    : current;
}

export interface MuirMoiraStorybookAssignment {
  readonly statement: MuirMoiraStorybookNode;
  readonly target: string;
  readonly path: readonly unknown[];
  readonly value: MuirMoiraStorybookNode;
}

/** The top-level `<name>.<key>... = <value>` assignment `statement` is, or none. */
export function muirMoiraStorybookAssignmentOf(
  statement: MuirMoiraStorybookNode,
): readonly MuirMoiraStorybookAssignment[] {
  const expression = muirMoiraStorybookExpressionOf(statement);

  if (
    !muirMoiraStorybookIsAssignmentExpression(expression) ||
    expression.operator !== '='
  ) {
    return [];
  }

  const [target, ...path] = memberChain(expression.left);

  return typeof target === 'string'
    ? [{ statement, target, path, value: expression.right }]
    : [];
}

function memberChain(node: MuirMoiraStorybookNode): readonly unknown[] {
  return muirMoiraStorybookIsPlainMember(node)
    ? [...memberChain(node.object), muirMoiraStorybookKeyOf(node)]
    : [muirMoiraStorybookNameOf(node)];
}

/** The node a plain member chain starts at, with no type wrapper read through. */
export function muirMoiraStorybookAssignmentRootWithoutUnwrap(
  node: MuirMoiraStorybookNode,
): MuirMoiraStorybookNode {
  return muirMoiraStorybookIsPlainMember(node)
    ? muirMoiraStorybookAssignmentRootWithoutUnwrap(node.object)
    : node;
}

/** Storybook 10.6.5 `keyOf`: a member's name, or `undefined` when only running the file gives it. */
export function muirMoiraStorybookKeyOf(
  member: MuirMoiraStorybookNode,
): string | undefined {
  if (!muirMoiraStorybookIsMember(member)) {
    return undefined;
  }

  if (muirMoiraStorybookIsStringLiteral(member.property)) {
    return member.property.value;
  }

  return muirMoiraStorybookIsComputed(member)
    ? undefined
    : muirMoiraStorybookNameOf(member.property);
}

export interface MuirMoiraStorybookTestCall {
  readonly statement: MuirMoiraStorybookNode;
  /** The node `.test` is read from. */
  readonly receiver: MuirMoiraStorybookNode;
  /** The name of the receiver when it is an identifier. */
  readonly target: string | undefined;
  readonly args: readonly MuirMoiraStorybookNode[];
}

/** The `B.test('name', ...)` call of `statement` when Storybook 10.6.5 CsfFile indexes it: a plain call with a string-literal name and two or more arguments, a spread counting as one. */
export function muirMoiraStorybookIndexedTestCallOf(
  statement: MuirMoiraStorybookNode,
): readonly MuirMoiraStorybookTestCall[] {
  const call = muirMoiraStorybookExpressionOf(statement);

  return muirMoiraStorybookIsMethodCall(call, 'test') &&
    call.type === 'CallExpression' &&
    call.arguments.length >= 2 &&
    muirMoiraStorybookIsStringLiteral(call.arguments[0])
    ? [
        {
          statement,
          receiver: call.callee.object,
          target: muirMoiraStorybookNameOf(call.callee.object),
          args: call.arguments,
        },
      ]
    : [];
}

/** A test call without a spread argument: only running the file tells which arguments a spread fills. */
export function muirMoiraStorybookArgumentsAreTold({
  args,
}: MuirMoiraStorybookTestCall): boolean {
  return !args.some(muirMoiraStorybookIsSpreadElement);
}

/** The node a member chain starts at, through any type wrappers around each link. */
export function muirMoiraStorybookMemberRoot(
  node: MuirMoiraStorybookNode | null | undefined,
): MuirMoiraStorybookNode | undefined {
  const current = muirMoiraStorybookUnwrap(node);

  return muirMoiraStorybookIsMember(current)
    ? muirMoiraStorybookMemberRoot(current.object)
    : current;
}
