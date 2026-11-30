import { muirMoiraStorybookUnwrap } from './csf-nodes.ts';
import {
  muirMoiraStorybookBodyOf,
  muirMoiraStorybookCalleeMember,
  muirMoiraStorybookFieldsOf,
  muirMoiraStorybookIsCall,
  muirMoiraStorybookIsComputed,
  muirMoiraStorybookIsMember,
  muirMoiraStorybookIsModuleDeclaration,
  muirMoiraStorybookIsNode,
  muirMoiraStorybookModuleNameOf,
  muirMoiraStorybookNameOf,
  muirMoiraStorybookNodesIn,
  muirMoiraStorybookSpecifiersOf,
  muirMoiraStorybookStringOf,
  muirMoiraStorybookTypeArgumentsOf,
  type MuirMoiraStorybookNode,
} from './node-views.ts';

type Node = MuirMoiraStorybookNode;

export type MuirMoiraStorybookStubMethod =
  | 'mockReturnValue'
  | 'mockResolvedValue'
  | 'mockRejectedValue'
  | 'mockImplementation';

const stubMethods = Object.freeze([
  'mockReturnValue',
  'mockResolvedValue',
  'mockRejectedValue',
  'mockImplementation',
] satisfies readonly MuirMoiraStorybookStubMethod[]);

/** The stub method a spy call names, and whether it is the `Once` form. */
export interface MuirMoiraStorybookStubMethodCall {
  readonly method: MuirMoiraStorybookStubMethod;
  readonly once: boolean;
}

/** The stub method call of a spy method name; `undefined` for any other name. */
export function muirMoiraStorybookStubMethodOf(
  name: unknown,
): MuirMoiraStorybookStubMethodCall | undefined {
  const method = stubMethods.find(
    (candidate) => name === candidate || name === `${candidate}Once`,
  );

  return method === undefined ? undefined : { method, once: name !== method };
}

export type MuirMoiraStorybookWrittenStubMethod =
  | MuirMoiraStorybookStubMethod
  | `${MuirMoiraStorybookStubMethod}Once`;

/** The spy method name of a stub method call, the reverse of `stubMethodOf`. */
export function muirMoiraStorybookWrittenMethodOf({
  method,
  once,
}: MuirMoiraStorybookStubMethodCall): MuirMoiraStorybookWrittenStubMethod {
  return once ? `${method}Once` : method;
}

export interface MuirMoiraStorybookDefinitionTimeStub
  extends MuirMoiraStorybookStubMethodCall,
    MuirMoiraStorybookSpan {
  readonly spy: string;
  /** Where the stub call starts: at the start of its chain, before any parentheses or cast around the spy call. */
  readonly start: number;
  /** Where the stub call ends, after the `)` of its argument list. */
  readonly end: number;
  /** The line the stub call starts on, which is the line its chain starts on, not the line of the stub method. */
  readonly line: number;
  /** The spy call's span, inside any parentheses, cast or non-null assertion around it. */
  readonly spyCall: MuirMoiraStorybookSpan;
  /** Where the stub method's name starts, after the `.` or `?.` that reads it. */
  readonly methodStart: number;
  /** The end of the stub call's callee and of its type arguments. The `(` of its argument list comes next, after any `)` of parentheses around the callee and the `?.` of an optional call that has no type arguments. */
  readonly calleeEnd: number;
  /** Whether no stub stands between the spy call and this stub in its chain. */
  readonly firstOfChain: boolean;
  /** Whether the spy call takes arguments, an implementation for `fn(impl)`. */
  readonly spyCallHasArguments: boolean;
}

export interface MuirMoiraStorybookSpan {
  readonly start: number;
  readonly end: number;
}

const functionType = /Function|ObjectMethod|ClassMethod|ClassPrivateMethod/;

export function muirMoiraStorybookDefinitionTimeStubs(
  program: unknown,
): readonly MuirMoiraStorybookDefinitionTimeStub[] {
  return collectStubs(program, storybookTestFnNames(program));
}

function storybookTestFnNames(program: unknown): ReadonlySet<string> {
  return new Set(
    muirMoiraStorybookBodyOf(program)
      .filter(
        (statement) =>
          muirMoiraStorybookIsModuleDeclaration(statement) &&
          muirMoiraStorybookStringOf(statement.source) === 'storybook/test',
      )
      .flatMap(muirMoiraStorybookSpecifiersOf)
      .filter(
        (specifier) =>
          muirMoiraStorybookModuleNameOf(specifier.imported) === 'fn',
      )
      .map((specifier) => muirMoiraStorybookNameOf(specifier.local))
      .filter((local) => local !== undefined),
  );
}

function collectStubs(
  node: unknown,
  spies: ReadonlySet<string>,
): readonly MuirMoiraStorybookDefinitionTimeStub[] {
  if (!muirMoiraStorybookIsNode(node) || functionType.test(node.type)) {
    return [];
  }

  const stub = definitionTimeStubAt(node, spies);
  const children = muirMoiraStorybookFieldsOf(node).flatMap(([, value]) =>
    muirMoiraStorybookNodesIn(value),
  );

  return [
    ...(stub ? [stub] : []),
    ...children.flatMap((child) => collectStubs(child, spies)),
  ];
}

function definitionTimeStubAt(
  node: Node,
  spies: ReadonlySet<string>,
): MuirMoiraStorybookDefinitionTimeStub | undefined {
  if (!muirMoiraStorybookIsCall(node)) {
    return undefined;
  }

  const { callee, start, end } = node;

  if (
    !muirMoiraStorybookIsMember(callee) ||
    muirMoiraStorybookIsComputed(callee)
  ) {
    return undefined;
  }

  const line = node.loc?.start.line;
  const callsBelow = chainBelow(callee.object);
  const spyCall = callsBelow.at(-1);
  const stub = muirMoiraStorybookStubMethodOf(
    muirMoiraStorybookNameOf(callee.property),
  );
  const methodStart = callee.property.start;
  const calleeEnd = muirMoiraStorybookTypeArgumentsOf(node)?.end ?? callee.end;

  if (!muirMoiraStorybookIsCall(spyCall)) {
    return undefined;
  }

  const spy = muirMoiraStorybookNameOf(spyCall.callee);
  const { start: spyCallStart, end: spyCallEnd } = spyCall;

  if (
    typeof start !== 'number' ||
    typeof end !== 'number' ||
    typeof line !== 'number' ||
    typeof spyCallStart !== 'number' ||
    typeof spyCallEnd !== 'number' ||
    typeof methodStart !== 'number' ||
    typeof calleeEnd !== 'number' ||
    spy === undefined ||
    !spies.has(spy) ||
    stub === undefined
  ) {
    return undefined;
  }

  return {
    spy,
    ...stub,
    start,
    end,
    line,
    spyCall: { start: spyCallStart, end: spyCallEnd },
    methodStart,
    calleeEnd,
    firstOfChain: !callsBelow.some(
      (call) =>
        muirMoiraStorybookStubMethodOf(
          muirMoiraStorybookNameOf(
            muirMoiraStorybookCalleeMember(call)?.property,
          ),
        ) !== undefined,
    ),
    spyCallHasArguments: spyCall.arguments.length > 0,
  };
}

/** The stubs of `stub`'s chain from its first up to `stub`: the stubs that share its spy call and end no later. */
export function muirMoiraStorybookChainUpTo<
  TStub extends Pick<MuirMoiraStorybookDefinitionTimeStub, 'spyCall' | 'end'>,
>(
  stub: Pick<MuirMoiraStorybookDefinitionTimeStub, 'spyCall' | 'end'>,
  stubs: readonly TStub[],
): readonly TStub[] {
  return stubs.filter(
    (other) =>
      other.spyCall.start === stub.spyCall.start && other.end <= stub.end,
  );
}

export type MuirMoiraStorybookStubRewrite =
  | 'rewritten'
  | 'once-not-rewritten'
  | 'chain-not-rewritten'
  | 'spy-arguments-not-rewritten';

/** How the mock transformer's rule treats `stub`: rewritten, or left alone as a `Once` stub, a stub after the first of its chain, or a stub whose spy call takes arguments, which the rewrite would replace. */
export function muirMoiraStorybookMockTransformerRewrite(
  stub: Pick<
    MuirMoiraStorybookDefinitionTimeStub,
    'once' | 'firstOfChain' | 'spyCallHasArguments'
  >,
): MuirMoiraStorybookStubRewrite {
  if (stub.once) {
    return 'once-not-rewritten';
  }

  if (!stub.firstOfChain) {
    return 'chain-not-rewritten';
  }

  return stub.spyCallHasArguments ? 'spy-arguments-not-rewritten' : 'rewritten';
}

/** The spy methods that are not stubs but return the spy and leave what it returns alone, so a stub chain goes on through them. */
const passedThrough: ReadonlySet<unknown> = new Set(['mockName', 'mockClear']);

/** The nodes a stub is chained on, read down from it with parentheses and casts unwrapped, nearest first: each stub or passed-through call, then the node that ends the chain, which is the spy call when the chain starts at one. */
function chainBelow(written: Node): readonly (Node | undefined)[] {
  const node = muirMoiraStorybookUnwrap(written);
  const callee = muirMoiraStorybookIsCall(node) ? node.callee : undefined;
  const name = muirMoiraStorybookIsMember(callee)
    ? muirMoiraStorybookNameOf(callee.property)
    : undefined;

  return muirMoiraStorybookIsMember(callee) &&
    !muirMoiraStorybookIsComputed(callee) &&
    (muirMoiraStorybookStubMethodOf(name) !== undefined ||
      passedThrough.has(name))
    ? [node, ...chainBelow(callee.object)]
    : [node];
}
