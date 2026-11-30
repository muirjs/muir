import type { MuirMoiraStorybookBindings } from './bindings.ts';
import {
  muirMoiraStorybookArgumentsAreTold,
  muirMoiraStorybookAssignmentOf,
  muirMoiraStorybookAssignmentRootWithoutUnwrap,
  muirMoiraStorybookDeclarationOf,
  muirMoiraStorybookIndexedTestCallOf,
  muirMoiraStorybookIsStoryFactoryCall,
  muirMoiraStorybookMemberRoot,
  muirMoiraStorybookStoryArgument,
  muirMoiraStorybookUnwrap,
  type MuirMoiraStorybookAssignment,
} from './csf-nodes.ts';
import { muirMoiraStorybookIsRecord } from './is-record.ts';
import {
  muirMoiraStorybookExpressionOf,
  muirMoiraStorybookIsAssignmentExpression,
  muirMoiraStorybookIsComputed,
  muirMoiraStorybookIsIdentifier,
  muirMoiraStorybookIsMember,
  muirMoiraStorybookIsNamedDeclaration,
  muirMoiraStorybookIsObjectLiteral,
  muirMoiraStorybookIsObjectProperty,
  muirMoiraStorybookIsPlainMember,
  muirMoiraStorybookIsSpreadElement,
  muirMoiraStorybookIsVariableDeclaration,
  muirMoiraStorybookNameOf,
  muirMoiraStorybookSpecifiersOf,
  type MuirMoiraStorybookIdentifier,
  type MuirMoiraStorybookNode,
} from './node-views.ts';

type Node = MuirMoiraStorybookNode;

interface NamesReadElsewhere {
  readonly usedOutsideReadForms: ReadonlySet<unknown>;
  readonly sharingWithWritten: ReadonlySet<unknown>;
  readonly written: ReadonlySet<unknown>;
  readonly readByOtherObjects: ReadonlySet<unknown>;
}

export function muirMoiraStorybookNamesReadElsewhere(
  body: readonly Node[],
  bindings: MuirMoiraStorybookBindings,
  metaBindings: readonly (readonly [unknown, Node | undefined])[],
): NamesReadElsewhere {
  const reaches = reachesOf([...bindings, ...metaBindings], bindings);
  const read = new Set([
    ...body.flatMap(identifiersInReadForms),
    ...reaches.map(({ identifier }) => identifier),
  ]);
  const usedOutsideReadForms = identifiersIgnoringScopes(body)
    .filter((identifier) => !read.has(identifier))
    .map((identifier) => identifier.name);
  const assignments = body.flatMap(muirMoiraStorybookAssignmentOf);
  const written = withFamilies(
    new Set([
      ...usedOutsideReadForms,
      ...assignments.map(({ target }) => target),
      ...writtenThrough(assignments, usedOutsideReadForms),
    ]),
    reaches,
  );

  return {
    usedOutsideReadForms: new Set(usedOutsideReadForms),
    sharingWithWritten: new Set(
      reaches
        .filter(({ from }) => written.has(from))
        .flatMap(({ from, to }) => [from, to]),
    ),
    written,
    readByOtherObjects: withReachedAndWholeHolders(
      new Set(
        reaches
          .filter(({ from, to, holdsWhole }) => from !== to && !holdsWhole)
          .map(({ to }) => to),
      ),
      reaches,
    ),
  };
}

function identifiersInReadForms(
  statement: Node,
): readonly (Node | null | undefined)[] {
  const declaration = muirMoiraStorybookDeclarationOf(statement);
  const expression = muirMoiraStorybookExpressionOf(statement);

  return [
    muirMoiraStorybookIsNamedDeclaration(declaration)
      ? declaration.id
      : undefined,
    ...(muirMoiraStorybookIsVariableDeclaration(declaration)
      ? declaration.declarations
      : []
    ).flatMap((declarator) => {
      const init = muirMoiraStorybookUnwrap(declarator.init);

      return [
        declarator.id,
        muirMoiraStorybookIsStoryFactoryCall(init)
          ? init.callee.object
          : undefined,
      ];
    }),
    ...muirMoiraStorybookSpecifiersOf(statement).flatMap((specifier) => [
      specifier.local,
      specifier.exported,
    ]),
    ...muirMoiraStorybookIndexedTestCallOf(statement)
      .filter(muirMoiraStorybookArgumentsAreTold)
      .flatMap(({ receiver, args }) => [receiver, ...args]),
    ...(muirMoiraStorybookIsAssignmentExpression(expression) &&
    expression.operator === '='
      ? [
          muirMoiraStorybookIsMember(expression.left)
            ? muirMoiraStorybookAssignmentRootWithoutUnwrap(
                expression.left.object,
              )
            : undefined,
          expression.right,
        ]
      : // Stryker disable next-line ArrayDeclaration: this list is only searched for identifier nodes, and a string is none
        []),
  ];
}

function withReachedAndWholeHolders(
  names: ReadonlySet<unknown>,
  reaches: readonly Reach[],
): ReadonlySet<unknown> {
  const added = reaches.flatMap(({ from, to, holdsWhole }) => [
    ...(names.has(from) && !names.has(to) ? [to] : []),
    ...(holdsWhole && names.has(to) && !names.has(from) ? [from] : []),
  ]);

  return added.length === 0
    ? names
    : withReachedAndWholeHolders(new Set([...names, ...added]), reaches);
}

function writtenThrough(
  assignments: readonly MuirMoiraStorybookAssignment[],
  usedOutsideReadForms: readonly unknown[],
): readonly string[] {
  return assignments.flatMap(({ target, path, value }) => {
    const name = muirMoiraStorybookNameOf(value);

    return name !== undefined &&
      (usedOutsideReadForms.includes(target) ||
        assignments.some(
          (other) =>
            other.target === target &&
            other.path.length > path.length &&
            path.every((key, index) => other.path[index] === key),
        ))
      ? [name]
      : // Stryker disable next-line ArrayDeclaration: the names are looked up as bindings, and the file binds no name with a space in it
        [];
  });
}

function withFamilies(
  names: ReadonlySet<unknown>,
  reaches: readonly Reach[],
): ReadonlySet<unknown> {
  const reached = reaches
    .filter(({ from, to }) => names.has(from) !== names.has(to))
    .flatMap(({ from, to }) => [from, to]);

  return reached.length === 0
    ? names
    : withFamilies(new Set([...names, ...reached]), reaches);
}

interface Reach {
  readonly from: unknown;
  readonly to: string;
  readonly identifier: Node;
  readonly holdsWhole: boolean;
}

function reachesOf(
  inits: readonly (readonly [unknown, Node | undefined])[],
  bindings: MuirMoiraStorybookBindings,
): readonly Reach[] {
  return inits.flatMap(([from, init]) => {
    const wholeHeld = wholeHeldRoots(init);

    return identifiersSharedBy(init).flatMap((identifier) => {
      const to = identifier.name;

      return bindings.has(to) &&
        !primitiveTypes.includes(
          muirMoiraStorybookUnwrap(bindings.get(to))?.type,
        )
        ? [
            {
              from,
              to,
              identifier,
              holdsWhole: wholeHeld.includes(identifier),
            },
          ]
        : [];
    });
  });
}

/** The nodes whose whole object `init` holds: `init` itself as a name, else the root of each spread of its story object. Only looked up by identifier, so a property that is no spread adds an `undefined` root that matches none. */
function wholeHeldRoots(init: Node | undefined): readonly (Node | undefined)[] {
  const current = muirMoiraStorybookUnwrap(init);

  if (muirMoiraStorybookIsIdentifier(current)) {
    return [current];
  }

  const story = muirMoiraStorybookStoryArgument(current);

  return [story]
    .filter(muirMoiraStorybookIsObjectLiteral)
    .flatMap(({ properties }) => properties)
    .map((property) =>
      muirMoiraStorybookIsSpreadElement(property)
        ? muirMoiraStorybookMemberRoot(property.argument)
        : undefined,
    );
}

const primitiveTypes: readonly unknown[] = [
  'StringLiteral',
  'NumericLiteral',
  'BooleanLiteral',
  'NullLiteral',
  'BigIntLiteral',
  'TemplateLiteral',
];

function identifiersSharedBy(
  node: Node | undefined,
): readonly MuirMoiraStorybookIdentifier[] {
  const current = muirMoiraStorybookUnwrap(node);

  if (muirMoiraStorybookIsIdentifier(current)) {
    return [current];
  }

  if (muirMoiraStorybookIsStoryFactoryCall(current)) {
    return identifiersSharedBy(muirMoiraStorybookStoryArgument(current));
  }

  if (muirMoiraStorybookIsMember(current)) {
    return identifiersSharedBy(current.object);
  }

  return [current]
    .filter(muirMoiraStorybookIsObjectLiteral)
    .flatMap(({ properties }) => properties)
    .flatMap((property) => {
      if (muirMoiraStorybookIsSpreadElement(property)) {
        return identifiersSharedBy(property.argument);
      }

      return muirMoiraStorybookIsObjectProperty(property)
        ? identifiersSharedBy(property.value)
        : [];
    });
}

function identifiersIgnoringScopes(
  value: unknown,
): readonly MuirMoiraStorybookIdentifier[] {
  if (!muirMoiraStorybookIsRecord(value) || value['type'] === 'TSTypeQuery') {
    // Stryker disable next-line ArrayDeclaration: a string in this list gives namesReadElsewhere an undefined name, which marks only a story whose local is undefined: a namespace re-export, which Storybook 10.6.5's index never lists, or a re-export by string name, which its Vitest transform does not test; classifyStubs drops both, and csfShapes never reads the flag
    return [];
  }

  if (muirMoiraStorybookIsIdentifier(value)) {
    return [value];
  }

  if (
    muirMoiraStorybookIsPlainMember(value) &&
    !muirMoiraStorybookIsComputed(value)
  ) {
    return identifiersIgnoringScopes(value.object);
  }

  if (
    muirMoiraStorybookIsObjectProperty(value) &&
    !muirMoiraStorybookIsComputed(value)
  ) {
    return identifiersIgnoringScopes(value.value);
  }

  return Object.values(value).flatMap(identifiersIgnoringScopes);
}
