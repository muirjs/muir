import { muirMoiraStorybookUnwrap } from './csf-nodes.ts';
import {
  muirMoiraStorybookAwaited,
  muirMoiraStorybookChildNodes,
  muirMoiraStorybookDescendants,
  muirMoiraStorybookEquivalenceTokens,
  muirMoiraStorybookEquivalent,
  muirMoiraStorybookMemberName,
  type MuirMoiraStorybookTreeIndex,
} from './node-tree.ts';
import {
  muirMoiraStorybookCalleeMember,
  muirMoiraStorybookExpressionOf,
  muirMoiraStorybookIsAwaitExpression,
  muirMoiraStorybookIsBranching,
  muirMoiraStorybookIsCall,
  muirMoiraStorybookIsCallOrNew,
  muirMoiraStorybookIsClassDeclaration,
  muirMoiraStorybookIsClassExpression,
  muirMoiraStorybookIsExpressionStatement,
  muirMoiraStorybookIsFunction,
  muirMoiraStorybookIsIdentifier,
  muirMoiraStorybookIsMember,
  muirMoiraStorybookIsObjectLiteral,
  muirMoiraStorybookIsObjectProperty,
  muirMoiraStorybookIsPlainCall,
  muirMoiraStorybookIsVariableDeclarator,
  muirMoiraStorybookNameOf,
  muirMoiraStorybookIsNode,
  type MuirMoiraStorybookCall,
  type MuirMoiraStorybookFunction,
  type MuirMoiraStorybookNode,
} from './node-views.ts';
import {
  type MuirMoiraStorybookBinding,
  type MuirMoiraStorybookFileScope,
  muirMoiraStorybookFunctionsOf,
} from './scope.ts';

type Node = MuirMoiraStorybookNode;

export interface MuirMoiraStorybookCheck {
  readonly node: MuirMoiraStorybookNode;
  /** `expect`: `expect(...)`, or `expect.soft`, `expect.element` or `expect.poll`; `query`: a failing query, `find(All)?By*` or `get(All)?By*`, which throws when it finds nothing. */
  readonly kind: 'expect' | 'query';
  /** `.not` in the member chain after an expect call; a query is never negative. */
  readonly negative: boolean;
}

/** The statement that ends the following checks. */
export type MuirMoiraStorybookWindowEnd =
  | {
      readonly by: 'interaction';
      /** The ending interaction's statement; `at(node)` gives its interaction. */
      readonly node: MuirMoiraStorybookNode;
      /** It stands in this interaction's own statement list. */
      readonly sameList: boolean;
      /** It is the very next statement of this interaction's own statement list. */
      readonly adjacent: boolean;
      /** Its target, the first argument without `await` or type wrappers, is structurally equivalent to this one's, positions and comments aside. */
      readonly sameTarget: boolean;
    }
  | { readonly by: 'step' }
  | { readonly by: 'maybe' }
  | { readonly by: 'none' };

export interface MuirMoiraStorybookFollowingChecks {
  /** For each window statement in turn, the checks it runs, in source order, with those of each function it runs by name where that name first stands. */
  readonly checks: readonly MuirMoiraStorybookCheck[];
  readonly end: MuirMoiraStorybookWindowEnd;
  /** The statement that may be copied before the interaction, or `undefined`. */
  readonly copy: MuirMoiraStorybookNode | undefined;
}

/** `findBy*`, `findAllBy*`, `getBy*` and `getAllBy*`, on any receiver or none; `queryBy*` finds nothing quietly. */
const failingQuery = /^(find|get)(All)?By/;

/** The members of `expect` whose call is a check, read through `memberName`; `expect.anything()` and `expect.assertions()` are none. */
const expectMembers: ReadonlySet<unknown> = new Set([
  'soft',
  'element',
  'poll',
]);

/** `expect`, or `expect.soft`, `expect.element` or `expect.poll`. */
function isExpectCallee(callee: Node): boolean {
  return (
    muirMoiraStorybookNameOf(callee) === 'expect' ||
    (muirMoiraStorybookIsMember(callee) &&
      muirMoiraStorybookNameOf(callee.object) === 'expect' &&
      expectMembers.has(muirMoiraStorybookMemberName(callee)))
  );
}

/** The node one step inward along a chain: a call's or `new`'s callee, or a member's object. */
function chainInnerOf(node: Node): Node | undefined {
  if (muirMoiraStorybookIsCallOrNew(node)) {
    return node.callee;
  }

  return muirMoiraStorybookIsMember(node) ? node.object : undefined;
}

/** Whether the chain going inward from `node`, through call callees and member objects, reaches an expect call. */
function startsAtExpect(node: Node | undefined): boolean {
  return (
    node !== undefined &&
    (isExpectCall(node) || startsAtExpect(chainInnerOf(node)))
  );
}

function isExpectCall(node: Node): boolean {
  return muirMoiraStorybookIsPlainCall(node) && isExpectCallee(node.callee);
}

/** `.not` in the chain going outward from `node`, through member objects and call callees. */
function isNegated(node: Node, tree: MuirMoiraStorybookTreeIndex): boolean {
  const parent = tree.parentOf(node);

  return (
    parent !== undefined &&
    chainInnerOf(parent) === node &&
    (muirMoiraStorybookMemberName(parent) === 'not' || isNegated(parent, tree))
  );
}

/** The check that `node` is, when it is a check call. */
function checkOf(
  node: Node,
  tree: MuirMoiraStorybookTreeIndex,
): MuirMoiraStorybookCheck | undefined {
  if (!muirMoiraStorybookIsPlainCall(node)) {
    return undefined;
  }

  const callee = node.callee;

  if (isExpectCallee(callee)) {
    return {
      node,
      kind: 'expect',
      negative: isNegated(node, tree),
    };
  }

  const name =
    muirMoiraStorybookMemberName(callee) ?? muirMoiraStorybookNameOf(callee);

  return name !== undefined && failingQuery.test(name)
    ? { node, kind: 'query', negative: false }
    : undefined;
}

/** An argument of a call that `isCall` accepts. */
function isCallbackOf(
  node: Node,
  tree: MuirMoiraStorybookTreeIndex,
  isCall: (call: MuirMoiraStorybookCall) => boolean,
): boolean {
  const call = tree.parentOf(node);

  return (
    muirMoiraStorybookIsCallOrNew(call) &&
    isCall(call) &&
    call.arguments.includes(node)
  );
}

/**
 * `node` and every node below it that runs when it runs: a function runs nothing unless `runsWhereItStands`, and a
 * name that `runsWhereItStands` runs the body of each function `functionsRun` gives it, once. When
 * `outsideBranches`, what `isBranch` holds is left out, as it may not run.
 */
function nodesRunBy(
  node: Node,
  tree: MuirMoiraStorybookTreeIndex,
  scope: MuirMoiraStorybookFileScope,
  outsideBranches = false,
): readonly Node[] {
  const found: Node[] = [];
  const called = new Set<Node>();
  const pending = [node];

  for (let each = pending.pop(); each !== undefined; each = pending.pop()) {
    const runs = runsWhereItStands(each, tree);

    if (
      (muirMoiraStorybookIsFunction(each) && !runs) ||
      (outsideBranches && isBranch(each, tree))
    ) {
      continue;
    }

    found.push(each);

    const bodies = functionsRun(
      runs ? scope.bindingOf(each) : undefined,
      scope,
    ).filter((body) => !called.has(body));

    bodies.forEach((body) => called.add(body));
    pending.push(
      ...[
        ...muirMoiraStorybookChildNodes(each),
        ...bodies.flatMap(muirMoiraStorybookChildNodes),
      ].reverse(),
    );
  }

  return found;
}

/** What an `if`, a `switch` case or a `catch` runs, apart from its test. */
function isBranch(node: Node, tree: MuirMoiraStorybookTreeIndex): boolean {
  const parent = tree.parentOf(node);

  return muirMoiraStorybookIsBranching(parent) && parent.test !== node;
}

/**
 * A node called where it stands, or given as an argument to a call or `new`, which may run it, through any casts and
 * parentheses around it. The only other child of a call or `new`, its type arguments, is no function and names no
 * binding, so it runs nothing either way.
 */
function runsWhereItStands(
  node: Node,
  tree: MuirMoiraStorybookTreeIndex,
): boolean {
  return muirMoiraStorybookIsCallOrNew(
    tree.parentOf(outermostWrapper(node, tree)),
  );
}

/** `node`, or the outermost cast, non-null assertion or parentheses around it. */
function outermostWrapper(node: Node, tree: MuirMoiraStorybookTreeIndex): Node {
  const parent = tree.parentOf(node);

  return parent !== undefined &&
    muirMoiraStorybookUnwrap(parent) === muirMoiraStorybookUnwrap(node)
    ? outermostWrapper(parent, tree)
    : node;
}

/** The statements after `node` in its list, then after each enclosing statement in its own, up to the function around it unless that function is given to `step(...)`. */
function laterStatements(
  node: Node | undefined,
  tree: MuirMoiraStorybookTreeIndex,
): readonly Node[] {
  if (
    node === undefined ||
    (muirMoiraStorybookIsFunction(node) &&
      !isCallbackOf(node, tree, muirMoiraStorybookIsStepCall))
  ) {
    return [];
  }

  const statements = tree.listOf(node) ?? [];

  return [
    ...statements.slice(statements.indexOf(node) + 1),
    ...laterStatements(tree.parentOf(node), tree),
  ];
}

/** An interaction's statement and the arguments of its call. */
export interface MuirMoiraStorybookStatementRead {
  readonly node: MuirMoiraStorybookNode;
  readonly args: readonly MuirMoiraStorybookNode[];
}

/** The target of an interaction: its first argument without `await` or type wrappers. */
export function muirMoiraStorybookTargetOf(
  read: MuirMoiraStorybookStatementRead,
): MuirMoiraStorybookNode | undefined {
  return muirMoiraStorybookAwaited(read.args[0]);
}

/** The nodes of one function that are `equivalent` to the statement it is given. */
type EquivalentStatements = (statement: Node) => readonly Node[];

/** Gives the checks that follow the interaction at a read: in the statements after it, up to the first that is or holds an interaction. `statementAt` gives the interaction whose statement is a node. */
export function muirMoiraStorybookFollowingChecksReader(
  tree: MuirMoiraStorybookTreeIndex,
  scope: MuirMoiraStorybookFileScope,
  statementAt: (
    node: MuirMoiraStorybookNode,
  ) => MuirMoiraStorybookStatementRead | undefined,
): (
  read: MuirMoiraStorybookStatementRead,
) => MuirMoiraStorybookFollowingChecks {
  const equivalentStatementsIn = readOnce(
    (outermost: Node | undefined): EquivalentStatements => {
      const tokenOf = muirMoiraStorybookEquivalenceTokens([outermost]);
      const statements = Map.groupBy(
        muirMoiraStorybookDescendants(outermost),
        tokenOf,
      );

      return (statement) => statements.get(tokenOf(statement)) ?? [];
    },
  );
  const isInteractionStatement = (node: Node): boolean =>
    statementAt(node) !== undefined;
  /** Interactions in one `switch` or `else if` chain share the statements after it, so each statement is read once. */
  const runBy = readOnce((statement: Node) =>
    nodesRunBy(statement, tree, scope),
  );
  const holdsAnInteraction = readOnce((statement: Node) =>
    runBy(statement).some(isInteractionStatement),
  );
  const holdsAnInteractionOutsideBranches = readOnce((statement: Node) =>
    nodesRunBy(statement, tree, scope, true).some(isInteractionStatement),
  );
  const checksIn = readOnce((statement: Node) =>
    runBy(statement).flatMap((node) => {
      const check = checkOf(node, tree);

      return check === undefined ? [] : [check];
    }),
  );

  return (read) => {
    const later = laterStatements(read.node, tree);
    const cut = later.find(holdsAnInteraction);
    const window =
      cut === undefined ? later : later.slice(0, later.indexOf(cut));
    const checks = window.flatMap(checksIn);
    const firstExpect = checks.find((check) => check.kind === 'expect');

    return {
      checks,
      end: endAt(
        cut,
        read,
        tree,
        statementAt,
        holdsAnInteractionOutsideBranches,
      ),
      copy: copyOf(
        window.find((statement) =>
          checksIn(statement).some((check) => check === firstExpect),
        ),
        read,
        tree,
        scope,
        equivalentStatementsIn(outermostFunction(read.node, tree)),
      ),
    };
  };
}

/** `read`, which gives the same value for a node each time, kept for each node it is given. */
function readOnce<TNode, T>(read: (node: TNode) => T): (node: TNode) => T {
  const known = new Map<TNode, { readonly value: T }>();

  return (node) => {
    const found = known.get(node);

    if (found !== undefined) {
      return found.value;
    }

    const value = read(node);

    known.set(node, { value });

    return value;
  };
}

/** `statement`, the window statement that holds the first expect check, when it may be copied before the interaction at `read`: one that `checksWhenRun`, in the interaction's own list. */
function copyOf(
  statement: Node | undefined,
  read: MuirMoiraStorybookStatementRead,
  tree: MuirMoiraStorybookTreeIndex,
  scope: MuirMoiraStorybookFileScope,
  equivalentStatements: EquivalentStatements,
): Node | undefined {
  return statement !== undefined &&
    tree.listOf(statement) === tree.listOf(read.node) &&
    checksWhenRun(statement) &&
    !readsNameSetBetween(read.node, statement, tree, scope) &&
    !standsEarlier(statement, read.node, equivalentStatements)
    ? statement
    : undefined;
}

/** Whether a statement equivalent to `statement`, in the outermost function around `interactionStatement`, ends by the start of `interactionStatement`; a node without positions stands nowhere. */
function standsEarlier(
  statement: Node,
  interactionStatement: Node,
  equivalentStatements: EquivalentStatements,
): boolean {
  const start = interactionStatement.start;

  return equivalentStatements(statement).some(
    ({ end }) =>
      typeof end === 'number' && typeof start === 'number' && end <= start,
  );
}

/** The outermost function around `node`, or `undefined` outside any. */
function outermostFunction(
  node: Node,
  tree: MuirMoiraStorybookTreeIndex,
): MuirMoiraStorybookFunction | undefined {
  return tree.ancestors(node).filter(muirMoiraStorybookIsFunction).at(-1);
}

/**
 * Whether `statement` reads a name that is declared or written between the interaction and it: in its list's
 * statements from `interactionStatement` up to `statement`, or in a function those statements name.
 * What `statement` reads includes what each function it names reads from outside that function, and so on for the
 * functions those name; a name holds the functions `functionsNamed` gives. A function declaration counts by its writes
 * only, as hoisting declares it before the interaction; a node without positions counts as not between.
 */
function readsNameSetBetween(
  interactionStatement: Node,
  statement: Node,
  tree: MuirMoiraStorybookTreeIndex,
  scope: MuirMoiraStorybookFileScope,
): boolean {
  const statements = tree.listOf(statement) ?? [];
  const betweenStatements = statements.slice(
    statements.indexOf(interactionStatement),
    statements.indexOf(statement),
  );
  const between = new Set<Node>([
    ...betweenStatements,
    ...betweenStatements
      .flatMap((each) => bindingsReadThroughFunctions(each, scope, tree))
      .flatMap((binding) => functionsNamed(binding, scope)),
  ]);
  const isBetween = (node: Node): boolean =>
    typeof node.start === 'number' &&
    typeof interactionStatement.start === 'number' &&
    typeof statement.start === 'number' &&
    [node, ...tree.ancestors(node)].some((each) => between.has(each));

  return bindingsReadThroughFunctions(statement, scope, tree).some((binding) =>
    (binding.kind === 'function'
      ? binding.writes
      : [binding.identifier, ...binding.writes]
    ).some(isBetween),
  );
}

/**
 * `binding`, and for a variable declared as another name, that name's binding, and so on. A destructured variable
 * counts as declared as the whole value.
 */
function aliasChain(
  binding: MuirMoiraStorybookBinding | undefined,
  scope: MuirMoiraStorybookFileScope,
): readonly MuirMoiraStorybookBinding[] {
  const chain: MuirMoiraStorybookBinding[] = [];

  for (
    let each = binding;
    each !== undefined && !chain.includes(each);
    each = scope.bindingOf(initOf(each))
  ) {
    chain.push(each);
  }

  return chain;
}

/** The value `binding` is declared with, through any casts and parentheses around it. */
function initOf(binding: MuirMoiraStorybookBinding): Node | undefined {
  const { declaration } = binding;

  return muirMoiraStorybookIsVariableDeclarator(declaration)
    ? muirMoiraStorybookUnwrap(declaration.init)
    : undefined;
}

/**
 * The functions that run where `binding`'s name is called or given to a call: those `functionsOf` gives each name in
 * its `aliasChain`, or all `functionsNamed` gives when a name in the chain is destructured, as it may be any function
 * of the value.
 */
function functionsRun(
  binding: MuirMoiraStorybookBinding | undefined,
  scope: MuirMoiraStorybookFileScope,
): readonly MuirMoiraStorybookFunction[] {
  const chain = aliasChain(binding, scope);

  return chain.some(isDestructured)
    ? functionsNamed(binding, scope)
    : chain.flatMap(muirMoiraStorybookFunctionsOf);
}

/** The name a declarator, a function or a class declares under `id`; `undefined` for any other declaration. */
function idOf(declaration: Node): Node | null | undefined {
  return muirMoiraStorybookIsVariableDeclarator(declaration) ||
    muirMoiraStorybookIsFunction(declaration) ||
    muirMoiraStorybookIsClassDeclaration(declaration) ||
    muirMoiraStorybookIsClassExpression(declaration)
    ? declaration.id
    : undefined;
}

/**
 * A binding whose declaration's `id` is not its identifier: a destructured variable, such as `count` in
 * `const { count } = counter`, and also a parameter, a catch parameter or an import, which have no value to follow.
 */
function isDestructured(binding: MuirMoiraStorybookBinding): boolean {
  return idOf(binding.declaration) !== binding.identifier;
}

/**
 * The functions `binding`'s name may reach: for each name in its `aliasChain`, those `functionsOf` gives it and, when
 * it is declared as an object literal, the methods and function values written in that literal. A function a property
 * holds by name, or one in a nested literal, is not among them.
 */
function functionsNamed(
  binding: MuirMoiraStorybookBinding | undefined,
  scope: MuirMoiraStorybookFileScope,
): readonly MuirMoiraStorybookFunction[] {
  return aliasChain(binding, scope).flatMap((each) => {
    const init = initOf(each);

    return [
      ...muirMoiraStorybookFunctionsOf(each),
      ...[init]
        .filter(muirMoiraStorybookIsObjectLiteral)
        .flatMap(({ properties }) => properties)
        .flatMap((property) =>
          [
            property,
            muirMoiraStorybookIsObjectProperty(property)
              ? property.value
              : undefined,
          ].filter(muirMoiraStorybookIsFunction),
        ),
    ];
  });
}

function bindingsReadThroughFunctions(
  statement: Node,
  scope: MuirMoiraStorybookFileScope,
  tree: MuirMoiraStorybookTreeIndex,
): readonly MuirMoiraStorybookBinding[] {
  const found: MuirMoiraStorybookBinding[] = [];
  const followed = new Set<Node>();
  const pending = [statement];
  const isDeclaredIn = (
    binding: MuirMoiraStorybookBinding,
    node: Node,
  ): boolean => tree.ancestors(binding.identifier).includes(node);

  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    const read = scope
      .referencesIn(node)
      .map(scope.bindingOf)
      .filter((binding) => binding !== undefined)
      .filter((binding) => !isDeclaredIn(binding, node));

    found.push(...read);

    const bodies = [
      ...new Set(read.flatMap((binding) => functionsNamed(binding, scope))),
    ].filter((body) => !followed.has(body));

    bodies.forEach((body) => followed.add(body));
    pending.push(...bodies);
  }

  return found;
}

/** An expression statement that is a check, or one that `waitsOnFirstArgument` whose first argument holds an expect check. */
function checksWhenRun(statement: Node): boolean {
  const expression = muirMoiraStorybookAwaited(
    muirMoiraStorybookExpressionOf(statement),
  );

  return (
    muirMoiraStorybookIsExpressionStatement(statement) &&
    (startsAtExpect(expression) ||
      (waitsOnFirstArgument(statement) &&
        muirMoiraStorybookDescendants(
          muirMoiraStorybookIsCallOrNew(expression)
            ? expression.arguments[0]
            : undefined,
        ).some(isExpectCall)))
  );
}

/** A `waitFor(...)` statement, awaited or not, or an awaited `<x>.then(...)` statement. */
function waitsOnFirstArgument(statement: Node): boolean {
  const expression = muirMoiraStorybookUnwrap(
    muirMoiraStorybookExpressionOf(statement),
  );

  return (
    muirMoiraStorybookWaitCall(statement) === 'waitFor' ||
    (muirMoiraStorybookIsAwaitExpression(expression) &&
      muirMoiraStorybookMemberName(
        muirMoiraStorybookCalleeMember(muirMoiraStorybookAwaited(expression)),
      ) === 'then')
  );
}

/** What ends the window of `read` at `cut`, the first later statement that is or holds an interaction, if any. */
function endAt(
  cut: Node | undefined,
  read: MuirMoiraStorybookStatementRead,
  tree: MuirMoiraStorybookTreeIndex,
  statementAt: (node: Node) => MuirMoiraStorybookStatementRead | undefined,
  holdsAnInteractionOutsideBranches: (node: Node) => boolean,
): MuirMoiraStorybookWindowEnd {
  if (cut === undefined) {
    return { by: 'none' };
  }

  const ending = statementAt(cut);

  if (ending === undefined) {
    return muirMoiraStorybookIsStepCall(
      muirMoiraStorybookAwaited(muirMoiraStorybookExpressionOf(cut)),
    ) && holdsAnInteractionOutsideBranches(cut)
      ? { by: 'step' }
      : { by: 'maybe' };
  }

  const statements = tree.listOf(read.node) ?? [];

  return {
    by: 'interaction',
    node: cut,
    sameList: tree.listOf(cut) === statements,
    adjacent: statements[statements.indexOf(read.node) + 1] === cut,
    sameTarget:
      muirMoiraStorybookTargetOf(read) !== undefined &&
      muirMoiraStorybookEquivalent(
        muirMoiraStorybookTargetOf(read),
        muirMoiraStorybookTargetOf(ending),
      ),
  };
}

const waitCalls: ReadonlyMap<unknown, 'waitFor' | 'removal'> = new Map([
  ['waitFor', 'waitFor'],
  ['waitForElementToBeRemoved', 'removal'],
]);

/** `'waitFor'` for a `waitFor(...)` call, `'removal'` for a `waitForElementToBeRemoved(...)` call, given as a statement, awaited or plain; `undefined` for anything else. */
export function muirMoiraStorybookWaitCall(
  node: unknown,
): 'waitFor' | 'removal' | undefined {
  const call = muirMoiraStorybookAwaited(
    muirMoiraStorybookIsExpressionStatement(node)
      ? node.expression
      : muirMoiraStorybookIsNode(node)
        ? node
        : undefined,
  );

  return muirMoiraStorybookIsPlainCall(call)
    ? waitCalls.get(muirMoiraStorybookNameOf(call.callee))
    : undefined;
}

/** `step(...)`, or `<context>.step(...)` or `<context>?.step(...)` on a play context that is not destructured. */
export function muirMoiraStorybookIsStepCall(node: unknown): boolean {
  if (!muirMoiraStorybookIsCall(node)) {
    return false;
  }

  const { callee } = node;

  return (
    muirMoiraStorybookNameOf(callee) === 'step' ||
    (muirMoiraStorybookIsMember(callee) &&
      muirMoiraStorybookIsIdentifier(callee.object) &&
      muirMoiraStorybookMemberName(callee) === 'step')
  );
}
