import { muirMoiraStorybookUnwrap } from './csf-nodes.ts';
import { muirMoiraStorybookIsRecord } from './is-record.ts';
import {
  muirMoiraStorybookImportSourceOf,
  muirMoiraStorybookIsAwaitExpression,
  muirMoiraStorybookFieldsOf,
  muirMoiraStorybookIsCallOrNew,
  muirMoiraStorybookIsComputed,
  muirMoiraStorybookIsMember,
  muirMoiraStorybookIsModuleDeclaration,
  muirMoiraStorybookIsNode,
  muirMoiraStorybookNameOf,
  muirMoiraStorybookNodesIn,
  muirMoiraStorybookStatementsOf,
  muirMoiraStorybookStringOf,
  type MuirMoiraStorybookNode,
} from './node-views.ts';

/** Looks nodes up by identity, so it takes any value and finds nothing for one that is no node of the tree. */
export interface MuirMoiraStorybookTreeIndex {
  readonly parentOf: (node: unknown) => MuirMoiraStorybookNode | undefined;
  /** The parent of `node`, its parent, and so on up to the Program. */
  readonly ancestors: (node: unknown) => readonly MuirMoiraStorybookNode[];
  readonly listOf: (
    node: unknown,
  ) => readonly MuirMoiraStorybookNode[] | undefined;
}

/** The keys of a Babel node that hold no child node: positions, comments and parser extras. */
const positionKeys: ReadonlySet<string> = new Set([
  'loc',
  'start',
  'end',
  'range',
  'extra',
  'leadingComments',
  'trailingComments',
  'innerComments',
]);

/** The child nodes of `node`, in source order for each key. */
export function muirMoiraStorybookChildNodes(
  node: unknown,
): readonly MuirMoiraStorybookNode[] {
  return muirMoiraStorybookIsNode(node)
    ? muirMoiraStorybookFieldsOf(node)
        .filter(([key]) => !positionKeys.has(key))
        .flatMap(([, value]) => muirMoiraStorybookNodesIn(value))
    : [];
}

/** `node` and every node below it, outer before inner and in source order for each key. */
export function muirMoiraStorybookDescendants(
  node: unknown,
): readonly MuirMoiraStorybookNode[] {
  const found: MuirMoiraStorybookNode[] = [];
  const visit = (each: MuirMoiraStorybookNode): void => {
    found.push(each);
    muirMoiraStorybookChildNodes(each).forEach(visit);
  };

  muirMoiraStorybookNodesIn(node).forEach(visit);

  return found;
}

/** The expression inside `await` and the type wrappers around either. */
export function muirMoiraStorybookAwaited(
  expression: MuirMoiraStorybookNode | null | undefined,
): MuirMoiraStorybookNode | undefined {
  const inner = muirMoiraStorybookUnwrap(expression);

  return muirMoiraStorybookUnwrap(
    muirMoiraStorybookIsAwaitExpression(inner) ? inner.argument : inner,
  );
}

/** The name a member reads: its identifier, or its string-literal key when computed; `undefined` for any other key. */
export function muirMoiraStorybookMemberName(
  member: unknown,
): string | undefined {
  if (!muirMoiraStorybookIsMember(member)) {
    return undefined;
  }

  return muirMoiraStorybookIsComputed(member)
    ? muirMoiraStorybookStringOf(member.property)
    : muirMoiraStorybookNameOf(member.property);
}

/** Babel's `isNodesEquivalent` over plain nodes: the same type and fields, whatever the positions, comments and `extra`. */
export function muirMoiraStorybookEquivalent(
  first: unknown,
  second: unknown,
): boolean {
  const tokenOf = muirMoiraStorybookEquivalenceTokens([first, second]);

  return tokenOf(first) === tokenOf(second);
}

/**
 * Tokens for the values in and below `roots`, for a Babel tree: two values share a token exactly when they are
 * `equivalent`. A node's token is built from the leaves up, from its fields other than positions, so none repeats
 * the text below it; an array's from its items; a plain object's, such as a template element's `value`, from its
 * fields compared with `===`; any other object's from its identity. A node outside `roots` gets a fresh token at each
 * call, which no other value shares.
 */
export function muirMoiraStorybookEquivalenceTokens(
  roots: readonly unknown[],
): (value: unknown) => string {
  const nodeTokens = new Map<unknown, string>();
  const interned = new Map<string, string>();
  const identities = new Map<unknown, string>();
  let count = 0;
  const fresh = (): string => `o${count++}`;
  const intern = (signature: string): string => {
    const known = interned.get(signature);

    if (known !== undefined) {
      return known;
    }

    const id = `#${count++}`;

    interned.set(signature, id);

    return id;
  };
  const tokenOf = (value: unknown): string => {
    if (Array.isArray(value)) {
      return intern(`[${value.map(tokenOf).join()}]`);
    }

    if (muirMoiraStorybookIsNode(value)) {
      return nodeTokens.get(value) ?? fresh();
    }

    if (muirMoiraStorybookIsRecord(value)) {
      const fields = Object.keys(value)
        .filter((key) => value[key] !== undefined)
        .sort()
        .map((key) => `${JSON.stringify(key)}:${shallowTokenOf(value[key])}`);

      return intern(`(${fields.join()})`);
    }

    return shallowTokenOf(value);
  };
  /** A token for a value that `equivalent` compares with `===`. */
  const shallowTokenOf = (value: unknown): string => {
    if (Number.isNaN(value)) {
      return fresh();
    }

    // A Map compares a primitive by its value and anything else by identity, as `===` does but for NaN.
    const known = identities.get(value) ?? fresh();

    identities.set(value, known);

    return known;
  };

  roots
    .flat()
    .flatMap(muirMoiraStorybookDescendants)
    .reverse()
    .forEach((node) => {
      const fields = muirMoiraStorybookFieldsOf(node)
        .filter(([key, value]) => !positionKeys.has(key) && value !== undefined)
        .toSorted(([first], [second]) => (first < second ? -1 : 1))
        .map(([key, value]) => `${JSON.stringify(key)}:${tokenOf(value)}`);

      nodeTokens.set(node, intern(`{${fields.join()}}`));
    });

  return tokenOf;
}

/** `node` and every object below it, positions included; `descendants` gives only child nodes. */
export function muirMoiraStorybookEveryRecordIn(
  node: object,
): readonly unknown[] {
  return [
    node,
    ...Object.values(node)
      .filter(muirMoiraStorybookIsRecord)
      .flatMap(muirMoiraStorybookEveryRecordIn),
  ];
}

/** The specifier of the module `node` loads: an `import` or `export ... from` declaration, an `import()` or a `require()`. */
export function muirMoiraStorybookLoadedSpecifierOf(
  node: unknown,
): MuirMoiraStorybookNode | undefined {
  if (!muirMoiraStorybookIsNode(node)) {
    return undefined;
  }

  if (muirMoiraStorybookIsModuleDeclaration(node)) {
    // An `export const` declaration has a null source: it loads nothing.
    return node.source ?? undefined;
  }

  return (
    muirMoiraStorybookImportSourceOf(node) ??
    (muirMoiraStorybookIsCallOrNew(node) &&
    muirMoiraStorybookNameOf(node.callee) === 'require'
      ? node.arguments[0]
      : undefined)
  );
}

/** The parent of every node of `program`, and the statement list each statement stands in, copied when it is indexed so that a later change to the tree, such as a placed mutant, reads the file as written. */
export function muirMoiraStorybookIndexTree(
  program: unknown,
): MuirMoiraStorybookTreeIndex {
  const parents = new WeakMap<object, MuirMoiraStorybookNode>();
  const lists = new WeakMap<object, readonly MuirMoiraStorybookNode[]>();
  const visit = (node: MuirMoiraStorybookNode): void => {
    const statements = muirMoiraStorybookStatementsOf(node) ?? [];
    const snapshot = [...statements];

    statements.forEach((statement) => lists.set(statement, snapshot));
    muirMoiraStorybookChildNodes(node).forEach((child) => {
      parents.set(child, node);
      visit(child);
    });
  };

  muirMoiraStorybookNodesIn(program).forEach(visit);

  const parentOf = (node: unknown): MuirMoiraStorybookNode | undefined =>
    muirMoiraStorybookIsRecord(node) ? parents.get(node) : undefined;

  return {
    parentOf,
    ancestors: (node) => {
      const found: MuirMoiraStorybookNode[] = [];

      for (let at = parentOf(node); at !== undefined; at = parentOf(at)) {
        found.push(at);
      }

      return found;
    },
    listOf: (node) =>
      muirMoiraStorybookIsRecord(node) ? lists.get(node) : undefined,
  };
}
