import { muirMoiraStorybookUnwrap } from './csf-nodes.ts';
import { muirMoiraStorybookChildNodes } from './node-tree.ts';
import {
  muirMoiraStorybookFieldsOf,
  muirMoiraStorybookIsArrayPattern,
  muirMoiraStorybookIsAssignmentExpression,
  muirMoiraStorybookIsAssignmentPattern,
  muirMoiraStorybookIsCatchClause,
  muirMoiraStorybookIsClassDeclaration,
  muirMoiraStorybookIsClassExpression,
  muirMoiraStorybookIsComputed,
  muirMoiraStorybookIsForInOf,
  muirMoiraStorybookIsFunction,
  muirMoiraStorybookIsIdentifier,
  muirMoiraStorybookIsImportDeclaration,
  muirMoiraStorybookIsMember,
  muirMoiraStorybookIsNode,
  muirMoiraStorybookIsObjectPattern,
  muirMoiraStorybookIsObjectProperty,
  muirMoiraStorybookIsParameterProperty,
  muirMoiraStorybookIsRestElement,
  muirMoiraStorybookIsSwitchStatement,
  muirMoiraStorybookIsTsModule,
  muirMoiraStorybookIsUpdateExpression,
  muirMoiraStorybookIsVariableDeclaration,
  muirMoiraStorybookIsVariableDeclarator,
  muirMoiraStorybookNodesIn,
  type MuirMoiraStorybookFunction,
  type MuirMoiraStorybookIdentifier,
  type MuirMoiraStorybookNode,
} from './node-views.ts';

type Node = MuirMoiraStorybookNode;

type BindingKind =
  | 'var'
  | 'let'
  | 'const'
  | 'param'
  | 'function'
  | 'class'
  | 'import';

export interface MuirMoiraStorybookBinding {
  readonly kind: BindingKind;
  readonly identifier: MuirMoiraStorybookIdentifier;
  /** The node that declares it: a variable declarator, an import specifier, a function, a class, a catch clause, or a parameter as the function lists it. */
  readonly declaration: MuirMoiraStorybookNode;
  /**
   * The nodes that give the binding another value after its declaration: each assignment, update or loop head that
   * writes the name, and each second declaration of the name in its scope, such as a later `var` declarator.
   */
  readonly writes: readonly MuirMoiraStorybookNode[];
}

export interface MuirMoiraStorybookFileScope {
  /** The binding an identifier declares, reads or writes; `undefined` when the file binds no such name in reach. */
  readonly bindingOf: (
    identifier: unknown,
  ) => MuirMoiraStorybookBinding | undefined;
  /** The identifiers in `node` that read or write a binding, in source order. */
  readonly referencesIn: (
    node: unknown,
  ) => readonly MuirMoiraStorybookIdentifier[];
  /** The members a write targets, such as `a.b` in `a.b = c`, `[a.b] = c` or `for (a.b of c)`. */
  readonly writtenMembers: readonly MuirMoiraStorybookNode[];
}

type DeclaredBinding = Omit<MuirMoiraStorybookBinding, 'writes'>;

interface Scope {
  readonly parent: Scope | undefined;
  /** A function's scope, where a `var` is bound; a `var` that meets no such scope is bound in the Program's. */
  readonly holdsVar: boolean;
  readonly bindings: Map<string, DeclaredBinding>;
}

/** What one declaration binds its names as: their kind, the scope that holds them, the scope its defaults and computed keys are read in, and the node a second declaration of a name writes it by. */
interface Declaration {
  readonly kind: BindingKind;
  readonly scope: Scope;
  readonly readScope: Scope;
  readonly node: Node;
}

/** The nodes that open a block scope over all they hold. A function's own body block is its body scope, below the scope of its parameters and `var`s; a class static block also holds its `var`s. */
const blockScopes: readonly unknown[] = [
  'BlockStatement',
  'ForStatement',
  'StaticBlock',
];

/** The keys under which a node of each type holds an identifier that reads and writes no binding, such as a label. */
const nameKeys: ReadonlyMap<unknown, readonly string[]> = new Map([
  ['LabeledStatement', ['label']],
  ['BreakStatement', ['label']],
  ['ContinueStatement', ['label']],
  ['ExportSpecifier', ['exported']],
  ['MetaProperty', ['meta', 'property']],
  ['PrivateName', ['id']],
  ['ClassExpression', ['id']],
  ['ClassDeclaration', ['id']],
  ['TSDeclareMethod', ['params']],
]);

/** The keys under which a node of each type holds a name that reads no binding unless the node is computed: a member's property, a property's, class field's or overload signature's key. A method's key is read where functions are, and a private key is a `PrivateName`, which reads nothing. */
const keyNames: ReadonlyMap<unknown, readonly string[]> = new Map([
  ['MemberExpression', ['property']],
  ['OptionalMemberExpression', ['property']],
  ['ObjectProperty', ['key']],
  ['ClassProperty', ['key']],
  ['ClassAccessorProperty', ['key']],
  ['TSDeclareMethod', ['key']],
]);

/** The keys that hold TypeScript types, which read no value binding. Babel 7 puts a call's type arguments under `typeParameters`, Babel 8 under `typeArguments`. A return type needs no key: Babel wraps it in a `TSTypeAnnotation`, whose `typeAnnotation` is skipped. */
const typeKeys: readonly string[] = [
  'typeAnnotation',
  'typeParameters',
  'typeArguments',
  'superTypeParameters',
  'superTypeArguments',
  'implements',
];

/** TypeScript declarations that bind no value this reader follows. */
const typeDeclarations: readonly unknown[] = [
  'TSInterfaceDeclaration',
  'TSTypeAliasDeclaration',
  'TSDeclareFunction',
  'TSEnumDeclaration',
  'TSImportEqualsDeclaration',
  'TSIndexSignature',
];

/** The children of `node` that may read or write a binding: not its types or labels. */
function readChildren(node: Node): readonly Node[] {
  const skippedKeys: readonly string[] = [
    ...typeKeys,
    ...(nameKeys.get(node.type) ?? []),
    ...((muirMoiraStorybookIsComputed(node)
      ? undefined
      : keyNames.get(node.type)) ?? []),
  ];
  const skipped = muirMoiraStorybookFieldsOf(node)
    .filter(([key]) => skippedKeys.includes(key))
    .flatMap(([, value]) => muirMoiraStorybookNodesIn(value));

  return muirMoiraStorybookChildNodes(node).filter(
    (child) => !skipped.includes(child),
  );
}

/** The function a binding names: `function <name>() {}`, or `<let | const | var> <name> = <function>`, through any parentheses, cast or non-null assertion around the function. */
function declaredFunction(
  binding: MuirMoiraStorybookBinding | undefined,
): Node | undefined {
  if (binding?.kind === 'function') {
    return binding.declaration;
  }

  const declaration = binding?.declaration;

  return muirMoiraStorybookIsVariableDeclarator(declaration) &&
    declaration.id === binding?.identifier
    ? muirMoiraStorybookUnwrap(declaration.init)
    : undefined;
}

/** The value a write gives its target: an assignment's or loop head's right side, or a second declarator's init. */
function writtenValueOf(write: Node): Node | null | undefined {
  if (muirMoiraStorybookIsVariableDeclarator(write)) {
    return write.init;
  }

  return muirMoiraStorybookIsAssignmentExpression(write) ||
    muirMoiraStorybookIsForInOf(write)
    ? write.right
    : undefined;
}

/** The functions a binding may name: the one it is declared with, and each one a write of any assignment operator or a later `var` declaration of the same name gives it, through any parentheses, cast or non-null assertion; none for `undefined`. */
export function muirMoiraStorybookFunctionsOf(
  binding: MuirMoiraStorybookBinding | undefined,
): readonly MuirMoiraStorybookFunction[] {
  return [
    declaredFunction(binding),
    // Stryker disable next-line ArrayDeclaration: the isFunction filter below drops anything the fallback holds
    ...(binding?.writes ?? []).map((write) =>
      muirMoiraStorybookUnwrap(writtenValueOf(write)),
    ),
  ].filter(muirMoiraStorybookIsFunction);
}

/** Resolves every name of `program` as Babel's scope does, in one walk: declarations first, then each read or write by its name up the scopes it stands in, so a `var` or function declaration below a read is found. */
export function muirMoiraStorybookFileScope(
  program: unknown,
): MuirMoiraStorybookFileScope {
  const resolved = new WeakMap<object, DeclaredBinding>();
  const references: (readonly [MuirMoiraStorybookIdentifier, Scope])[] = [];
  const writes: (readonly [MuirMoiraStorybookIdentifier, Node])[] = [];
  const writtenMembers: Node[] = [];
  const written = new Map<DeclaredBinding, Node[]>();
  const addWrite = (binding: DeclaredBinding, writer: Node): void => {
    const writers = written.get(binding);

    if (writers === undefined) {
      written.set(binding, [writer]);
    } else {
      writers.push(writer);
    }
  };
  const scopeIn = (parent: Scope | undefined, holdsVar = false): Scope => ({
    parent,
    holdsVar,
    bindings: new Map(),
  });
  const varScope = (scope: Scope): Scope =>
    scope.holdsVar || scope.parent === undefined
      ? scope
      : varScope(scope.parent);
  /** Binds `identifier`, or, when its scope already binds the name, as a second `var` or a `var` over a parameter does, writes the existing binding. */
  const declare = (
    identifier: Node | null | undefined,
    declaration: Declaration,
  ): void => {
    if (!muirMoiraStorybookIsIdentifier(identifier)) {
      return;
    }

    const existing = declaration.scope.bindings.get(identifier.name);
    const binding = existing ?? {
      kind: declaration.kind,
      identifier,
      declaration: declaration.node,
    };

    if (existing !== undefined) {
      addWrite(existing, declaration.node);
    }

    declaration.scope.bindings.set(identifier.name, binding);
    resolved.set(identifier, binding);
  };
  /** Gives `onName` each identifier that `pattern` declares or writes, type wrappers aside, and reads its defaults, computed keys and member targets in `scope`. */
  const eachName = (
    pattern: Node | null | undefined,
    scope: Scope,
    onName: (identifier: MuirMoiraStorybookIdentifier) => void,
  ): void => {
    const node = muirMoiraStorybookUnwrap(pattern);

    if (muirMoiraStorybookIsIdentifier(node)) {
      onName(node);
    } else if (muirMoiraStorybookIsObjectPattern(node)) {
      node.properties.forEach((property) => {
        if (muirMoiraStorybookIsRestElement(property)) {
          eachName(property.argument, scope, onName);
        } else if (muirMoiraStorybookIsObjectProperty(property)) {
          if (muirMoiraStorybookIsComputed(property)) {
            visit(property.key, scope);
          }

          eachName(property.value, scope, onName);
        }
      });
    } else if (muirMoiraStorybookIsArrayPattern(node)) {
      node.elements.forEach((element) => {
        eachName(element, scope, onName);
      });
    } else if (muirMoiraStorybookIsAssignmentPattern(node)) {
      eachName(node.left, scope, onName);
      visit(node.right, scope);
    } else if (muirMoiraStorybookIsRestElement(node)) {
      eachName(node.argument, scope, onName);
    } else {
      if (muirMoiraStorybookIsMember(node)) {
        writtenMembers.push(node);
      }

      visit(node, scope);
    }
  };
  const declarePattern = (
    pattern: Node | null | undefined,
    declaration: Declaration,
  ): void => {
    eachName(pattern, declaration.readScope, (identifier) => {
      declare(identifier, declaration);
    });
  };
  /** Reads the names `target` writes by `writer`, such as the left side of an assignment. */
  const write = (target: Node, writer: Node, scope: Scope): void => {
    eachName(target, scope, (identifier) => {
      writes.push([identifier, writer]);
      references.push([identifier, scope]);
    });
  };
  const visit = (node: Node | null | undefined, scope: Scope): void => {
    if (!muirMoiraStorybookIsNode(node)) {
      return;
    }

    if (muirMoiraStorybookIsIdentifier(node)) {
      references.push([node, scope]);

      return;
    }

    if (typeDeclarations.includes(node.type)) {
      return;
    }

    if (muirMoiraStorybookIsTsModule(node)) {
      if (node.declare !== true) {
        visit(node.body, scopeIn(scope, true));
      }

      return;
    }

    if (muirMoiraStorybookIsFunction(node)) {
      const own = node.type === 'FunctionDeclaration' ? scope : scopeIn(scope);
      const params = scopeIn(own, true);

      if (muirMoiraStorybookIsComputed(node)) {
        visit(node.key, scope);
      }

      declare(node.id, {
        kind: 'function',
        scope: own,
        readScope: own,
        node,
      });

      node.params.forEach((param) => {
        declarePattern(
          muirMoiraStorybookIsParameterProperty(param)
            ? param.parameter
            : param,
          {
            kind: 'param',
            scope: params,
            readScope: params,
            node: param,
          },
        );
      });

      visit(node.body, params);

      return;
    }

    if (muirMoiraStorybookIsClassDeclaration(node)) {
      declare(node.id, {
        kind: 'class',
        scope,
        readScope: scope,
        node,
      });
    }

    if (muirMoiraStorybookIsClassExpression(node)) {
      const inner = scopeIn(scope);

      declare(node.id, {
        kind: 'class',
        scope: inner,
        readScope: inner,
        node,
      });
      readChildren(node).forEach((child) => {
        visit(child, inner);
      });

      return;
    }

    if (muirMoiraStorybookIsImportDeclaration(node)) {
      (node.specifiers ?? []).forEach((specifier) => {
        declare(specifier.local, {
          kind: 'import',
          scope,
          readScope: scope,
          node: specifier,
        });
      });

      return;
    }

    if (blockScopes.includes(node.type)) {
      const inner = scopeIn(scope, node.type === 'StaticBlock');

      readChildren(node).forEach((child) => {
        visit(child, inner);
      });

      return;
    }

    if (muirMoiraStorybookIsCatchClause(node)) {
      const inner = scopeIn(scope);

      declarePattern(node.param, {
        kind: 'let',
        scope: inner,
        readScope: inner,
        node,
      });
      node.body.body.forEach((child) => {
        visit(child, inner);
      });

      return;
    }

    if (muirMoiraStorybookIsSwitchStatement(node)) {
      const cases = scopeIn(scope);

      visit(node.discriminant, scope);
      node.cases.forEach((child) => {
        visit(child, cases);
      });

      return;
    }

    if (muirMoiraStorybookIsVariableDeclaration(node)) {
      const declared = node.kind;
      const kind =
        declared === 'var' || declared === 'let' ? declared : 'const';

      node.declarations.forEach((declarator) => {
        declarePattern(declarator.id, {
          kind,
          scope: kind === 'var' ? varScope(scope) : scope,
          readScope: scope,
          node: declarator,
        });
        visit(declarator.init, scope);
      });

      return;
    }

    if (muirMoiraStorybookIsAssignmentExpression(node)) {
      write(node.left, node, scope);
      visit(node.right, scope);

      return;
    }

    if (muirMoiraStorybookIsForInOf(node)) {
      const head = scopeIn(scope);

      // A declaring head is no pattern, so eachName visits it as a declaration rather than writing it.
      write(node.left, node, head);
      visit(node.right, head);
      visit(node.body, head);

      return;
    }

    if (muirMoiraStorybookIsUpdateExpression(node)) {
      write(node.argument, node, scope);

      return;
    }

    readChildren(node).forEach((child) => {
      visit(child, scope);
    });
  };

  visit(
    muirMoiraStorybookIsNode(program) ? program : undefined,
    scopeIn(undefined),
  );
  references.forEach(([identifier, scope]) => {
    const binding = lookUp(scope, identifier.name);

    if (binding !== undefined) {
      resolved.set(identifier, binding);
    }
  });
  writes.forEach(([identifier, writer]) => {
    const binding = resolved.get(identifier);

    if (binding !== undefined) {
      addWrite(binding, writer);
    }
  });

  const bindings = new Map<DeclaredBinding, MuirMoiraStorybookBinding>();
  const bindingOf = (
    identifier: unknown,
  ): MuirMoiraStorybookBinding | undefined => {
    const declared = muirMoiraStorybookIsNode(identifier)
      ? resolved.get(identifier)
      : undefined;

    if (declared === undefined) {
      return undefined;
    }

    const binding = bindings.get(declared) ?? {
      ...declared,
      writes: written.get(declared) ?? [],
    };

    bindings.set(declared, binding);

    return binding;
  };
  const read = new Set(references.map(([identifier]) => identifier));
  const referencesIn = (
    node: unknown,
  ): readonly MuirMoiraStorybookIdentifier[] =>
    muirMoiraStorybookIsIdentifier(node) && read.has(node)
      ? [node]
      : muirMoiraStorybookChildNodes(node).flatMap(referencesIn);

  return { bindingOf, referencesIn, writtenMembers };
}

function lookUp(
  scope: Scope | undefined,
  name: string,
): DeclaredBinding | undefined {
  if (scope === undefined) {
    return undefined;
  }

  return scope.bindings.get(name) ?? lookUp(scope.parent, name);
}
