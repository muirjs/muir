import { muirMoiraStorybookIsRecord } from './is-record.ts';

/**
 * A Babel 7 or Babel 8 node, with the fields the package reads on any node. Each view below adds the fields it reads
 * on its node types, and its guard trusts the parser for them as `@babel/types` does.
 */
export interface MuirMoiraStorybookNode {
  readonly type: string;
  readonly start?: number | null;
  readonly end?: number | null;
  readonly loc?: { readonly start: { readonly line: number } } | null;
}

type Node = MuirMoiraStorybookNode;

export function muirMoiraStorybookIsNode(value: unknown): value is Node {
  return muirMoiraStorybookIsRecord(value) && typeof value['type'] === 'string';
}

/** Every field of `node` with its value, for the readers that walk all of them, such as the tree index. */
export function muirMoiraStorybookFieldsOf(
  node: object,
): readonly (readonly [string, unknown])[] {
  return Object.entries(node);
}

function viewOf<TView extends Node>(
  ...types: readonly TView['type'][]
): (value: unknown) => value is TView {
  const names: readonly string[] = types;

  return (value): value is TView =>
    muirMoiraStorybookIsNode(value) && names.includes(value.type);
}

/** The nodes of `value`, a node list, a node or neither. */
export function muirMoiraStorybookNodesIn(value: unknown): readonly Node[] {
  return (Array.isArray(value) ? value : [value]).filter(
    muirMoiraStorybookIsNode,
  );
}

/** A member, a property, a class member or a method key read as an expression, and not as a name. */
export function muirMoiraStorybookIsComputed(node: Node | undefined): boolean {
  return node !== undefined && 'computed' in node && node.computed === true;
}

export interface MuirMoiraStorybookProgram extends Node {
  readonly type: 'Program';
  readonly body: readonly Node[];
}

export const muirMoiraStorybookIsProgram =
  viewOf<MuirMoiraStorybookProgram>('Program');

/** The statements of `program`, a Program node; none for any other value. */
export function muirMoiraStorybookBodyOf(program: unknown): readonly Node[] {
  return muirMoiraStorybookIsProgram(program) ? program.body : [];
}

export interface MuirMoiraStorybookIdentifier extends Node {
  readonly type: 'Identifier';
  readonly name: string;
}

export const muirMoiraStorybookIsIdentifier =
  viewOf<MuirMoiraStorybookIdentifier>('Identifier');

/** The name of an identifier; `undefined` for any other node. */
export function muirMoiraStorybookNameOf(
  node: Node | null | undefined,
): string | undefined {
  return muirMoiraStorybookIsIdentifier(node) ? node.name : undefined;
}

export interface MuirMoiraStorybookStringLiteral extends Node {
  readonly type: 'StringLiteral';
  readonly value: string;
}

export const muirMoiraStorybookIsStringLiteral =
  viewOf<MuirMoiraStorybookStringLiteral>('StringLiteral');

/** The value of a string literal; `undefined` for any other node. */
export function muirMoiraStorybookStringOf(
  node: Node | null | undefined,
): string | undefined {
  return muirMoiraStorybookIsStringLiteral(node) ? node.value : undefined;
}

export interface MuirMoiraStorybookNumericLiteral extends Node {
  readonly type: 'NumericLiteral';
  readonly value: number;
}

export const muirMoiraStorybookIsNumericLiteral =
  viewOf<MuirMoiraStorybookNumericLiteral>('NumericLiteral');

export interface MuirMoiraStorybookBooleanLiteral extends Node {
  readonly type: 'BooleanLiteral';
  readonly value: boolean;
}

export const muirMoiraStorybookIsBooleanLiteral =
  viewOf<MuirMoiraStorybookBooleanLiteral>('BooleanLiteral');

export interface MuirMoiraStorybookBigIntLiteral extends Node {
  readonly type: 'BigIntLiteral';
  readonly value: string;
}

export const muirMoiraStorybookIsBigIntLiteral =
  viewOf<MuirMoiraStorybookBigIntLiteral>('BigIntLiteral');

export interface MuirMoiraStorybookTemplateLiteral extends Node {
  readonly type: 'TemplateLiteral';
  readonly quasis: readonly {
    readonly value: { readonly cooked?: string | null };
  }[];
}

export const muirMoiraStorybookIsTemplateLiteral =
  viewOf<MuirMoiraStorybookTemplateLiteral>('TemplateLiteral');

export interface MuirMoiraStorybookUnaryExpression extends Node {
  readonly type: 'UnaryExpression';
  readonly operator: string;
  readonly argument: Node;
}

export const muirMoiraStorybookIsUnaryExpression =
  viewOf<MuirMoiraStorybookUnaryExpression>('UnaryExpression');

export interface MuirMoiraStorybookRegExpLiteral extends Node {
  readonly type: 'RegExpLiteral';
  readonly pattern: string;
  readonly flags: string;
}

export const muirMoiraStorybookIsRegExpLiteral =
  viewOf<MuirMoiraStorybookRegExpLiteral>('RegExpLiteral');

export interface MuirMoiraStorybookArrayExpression extends Node {
  readonly type: 'ArrayExpression';
  readonly elements: readonly (Node | null)[];
}

export const muirMoiraStorybookIsArrayExpression =
  viewOf<MuirMoiraStorybookArrayExpression>('ArrayExpression');

export interface MuirMoiraStorybookObjectLiteral extends Node {
  readonly type: 'ObjectExpression';
  readonly properties: readonly Node[];
}

export const muirMoiraStorybookIsObjectLiteral =
  viewOf<MuirMoiraStorybookObjectLiteral>('ObjectExpression');

export interface MuirMoiraStorybookObjectProperty extends Node {
  readonly type: 'ObjectProperty';
  readonly key: Node;
  readonly value: Node;
}

export const muirMoiraStorybookIsObjectProperty =
  viewOf<MuirMoiraStorybookObjectProperty>('ObjectProperty');

/** A property, method or class member with a key, computed or not. */
export interface MuirMoiraStorybookKeyed extends Node {
  readonly type:
    | 'ObjectProperty'
    | 'ObjectMethod'
    | 'ClassProperty'
    | 'ClassMethod'
    | 'ClassPrivateProperty'
    | 'ClassPrivateMethod'
    | 'ClassAccessorProperty'
    | 'TSDeclareMethod';
  readonly key: Node;
}

export const muirMoiraStorybookIsKeyed = viewOf<MuirMoiraStorybookKeyed>(
  'ObjectProperty',
  'ObjectMethod',
  'ClassProperty',
  'ClassMethod',
  'ClassPrivateProperty',
  'ClassPrivateMethod',
  'ClassAccessorProperty',
  'TSDeclareMethod',
);

/** The key node of a property, method or class member; `undefined` for any other node, such as a spread. */
export function muirMoiraStorybookKeyNodeOf(
  node: Node | null | undefined,
): Node | undefined {
  return muirMoiraStorybookIsKeyed(node) ? node.key : undefined;
}

/** The name a key node gives when it is not computed: an identifier's name, or a string, number or bigint literal's value. */
export function muirMoiraStorybookKeyNameOf(
  key: Node | undefined,
): string | number | undefined {
  if (muirMoiraStorybookIsIdentifier(key)) {
    return key.name;
  }

  return muirMoiraStorybookIsStringLiteral(key) ||
    muirMoiraStorybookIsNumericLiteral(key) ||
    muirMoiraStorybookIsBigIntLiteral(key)
    ? key.value
    : undefined;
}

/** A spread in an object or array literal or a call, or a rest element in a pattern. */
export interface MuirMoiraStorybookSpread extends Node {
  readonly type: 'SpreadElement' | 'RestElement';
  readonly argument: Node;
}

export const muirMoiraStorybookIsSpreadElement =
  viewOf<MuirMoiraStorybookSpread>('SpreadElement');

export const muirMoiraStorybookIsRestElement =
  viewOf<MuirMoiraStorybookSpread>('RestElement');

export interface MuirMoiraStorybookMember extends Node {
  readonly type: 'MemberExpression' | 'OptionalMemberExpression';
  readonly object: Node;
  readonly property: Node;
}

export const muirMoiraStorybookIsMember = viewOf<MuirMoiraStorybookMember>(
  'MemberExpression',
  'OptionalMemberExpression',
);

export const muirMoiraStorybookIsPlainMember =
  viewOf<MuirMoiraStorybookMember>('MemberExpression');

/** A call, or a `new` with its arguments. */
export interface MuirMoiraStorybookCall extends Node {
  readonly type: 'CallExpression' | 'OptionalCallExpression' | 'NewExpression';
  readonly callee: Node;
  readonly arguments: readonly Node[];
  readonly typeArguments?: Node | null;
  readonly typeParameters?: Node | null;
}

export const muirMoiraStorybookIsCall = viewOf<MuirMoiraStorybookCall>(
  'CallExpression',
  'OptionalCallExpression',
);

export const muirMoiraStorybookIsPlainCall =
  viewOf<MuirMoiraStorybookCall>('CallExpression');

export const muirMoiraStorybookIsCallOrNew = viewOf<MuirMoiraStorybookCall>(
  'CallExpression',
  'OptionalCallExpression',
  'NewExpression',
);

/** The type arguments of a call: Babel 8 holds them under `typeArguments`, Babel 7 under `typeParameters`. */
export function muirMoiraStorybookTypeArgumentsOf(
  call: MuirMoiraStorybookCall,
): Node | undefined {
  return call.typeArguments ?? call.typeParameters ?? undefined;
}

/** The member a call calls; `undefined` for a call of anything else. */
export function muirMoiraStorybookCalleeMember(
  node: Node | null | undefined,
): MuirMoiraStorybookMember | undefined {
  return muirMoiraStorybookIsCallOrNew(node) &&
    muirMoiraStorybookIsMember(node.callee)
    ? node.callee
    : undefined;
}

/** The identifier name of the property a call's or `new`'s member callee reads, computed or not, as `b` in `a.b()`; `undefined` otherwise. */
export function muirMoiraStorybookCalledMethod(
  node: Node | null | undefined,
): string | undefined {
  const callee = muirMoiraStorybookCalleeMember(node);

  return muirMoiraStorybookNameOf(callee?.property);
}

/** A call or `new` of a member. */
export interface MuirMoiraStorybookMethodCall extends MuirMoiraStorybookCall {
  readonly callee: MuirMoiraStorybookMember;
}

/** A call or `new` of a member named `method`, as `calledMethod` reads it. */
export function muirMoiraStorybookIsMethodCall(
  node: Node | null | undefined,
  method: string,
): node is MuirMoiraStorybookMethodCall {
  return muirMoiraStorybookCalledMethod(node) === method;
}

export interface MuirMoiraStorybookImportExpression extends Node {
  readonly type: 'ImportExpression';
  readonly source: Node;
}

export const muirMoiraStorybookIsImportExpression =
  viewOf<MuirMoiraStorybookImportExpression>('ImportExpression');

/** The specifier of `import(<specifier>)`, an `ImportExpression` as Babel 8 parses it, or a call with an `Import` callee as Babel 7 does by default. */
export function muirMoiraStorybookImportSourceOf(
  node: Node | null | undefined,
): Node | undefined {
  if (muirMoiraStorybookIsImportExpression(node)) {
    return node.source;
  }

  return muirMoiraStorybookIsCallOrNew(node) && node.callee.type === 'Import'
    ? node.arguments[0]
    : undefined;
}

export interface MuirMoiraStorybookAwaitExpression extends Node {
  readonly type: 'AwaitExpression';
  readonly argument: Node;
}

export const muirMoiraStorybookIsAwaitExpression =
  viewOf<MuirMoiraStorybookAwaitExpression>('AwaitExpression');

/** A cast, a non-null assertion or parentheses around an expression. */
export interface MuirMoiraStorybookTypeWrapper extends Node {
  readonly type:
    | 'TSSatisfiesExpression'
    | 'TSAsExpression'
    | 'TSNonNullExpression'
    | 'TSTypeAssertion'
    | 'ParenthesizedExpression';
  readonly expression: Node;
}

export const muirMoiraStorybookIsTypeWrapper =
  viewOf<MuirMoiraStorybookTypeWrapper>(
    'TSSatisfiesExpression',
    'TSAsExpression',
    'TSNonNullExpression',
    'TSTypeAssertion',
    'ParenthesizedExpression',
  );

export interface MuirMoiraStorybookExpressionStatement extends Node {
  readonly type: 'ExpressionStatement';
  readonly expression: Node;
}

export const muirMoiraStorybookIsExpressionStatement =
  viewOf<MuirMoiraStorybookExpressionStatement>('ExpressionStatement');

/** The expression of an expression statement; `undefined` for any other node. */
export function muirMoiraStorybookExpressionOf(
  statement: Node | null | undefined,
): Node | undefined {
  return muirMoiraStorybookIsExpressionStatement(statement)
    ? statement.expression
    : undefined;
}

/** An `import` or `export` declaration, with the fields either kind may have. */
export interface MuirMoiraStorybookModuleDeclaration extends Node {
  readonly type:
    | 'ImportDeclaration'
    | 'ExportNamedDeclaration'
    | 'ExportAllDeclaration';
  readonly specifiers?: readonly MuirMoiraStorybookSpecifier[];
  readonly declaration?: Node | null;
  readonly source?: Node | null;
  readonly exportKind?: string | null;
}

export const muirMoiraStorybookIsModuleDeclaration =
  viewOf<MuirMoiraStorybookModuleDeclaration>(
    'ImportDeclaration',
    'ExportNamedDeclaration',
    'ExportAllDeclaration',
  );

export const muirMoiraStorybookIsImportDeclaration =
  viewOf<MuirMoiraStorybookModuleDeclaration>('ImportDeclaration');

export const muirMoiraStorybookIsExportNamedDeclaration =
  viewOf<MuirMoiraStorybookModuleDeclaration>('ExportNamedDeclaration');

/** The specifiers of an `import` or `export` declaration; none for any other statement. */
export function muirMoiraStorybookSpecifiersOf(
  statement: Node,
): readonly MuirMoiraStorybookSpecifier[] {
  return muirMoiraStorybookIsModuleDeclaration(statement)
    ? (statement.specifiers ?? [])
    : [];
}

export interface MuirMoiraStorybookExportDefaultDeclaration extends Node {
  readonly type: 'ExportDefaultDeclaration';
  readonly declaration: Node;
}

export const muirMoiraStorybookIsExportDefaultDeclaration =
  viewOf<MuirMoiraStorybookExportDefaultDeclaration>(
    'ExportDefaultDeclaration',
  );

/** An import or export specifier, with the fields either kind may have. */
export interface MuirMoiraStorybookSpecifier extends Node {
  readonly type:
    | 'ImportSpecifier'
    | 'ImportDefaultSpecifier'
    | 'ImportNamespaceSpecifier'
    | 'ExportSpecifier'
    | 'ExportNamespaceSpecifier'
    | 'ExportDefaultSpecifier';
  readonly local?: Node;
  readonly imported?: Node;
  readonly exported?: Node;
  readonly exportKind?: string | null;
}

export const muirMoiraStorybookIsSpecifier =
  viewOf<MuirMoiraStorybookSpecifier>(
    'ImportSpecifier',
    'ImportDefaultSpecifier',
    'ImportNamespaceSpecifier',
    'ExportSpecifier',
    'ExportNamespaceSpecifier',
    'ExportDefaultSpecifier',
  );

/** The name a module name node gives: an identifier's name or a string literal's value, as `export { a as 'b' }` and `import { 'a' as b }` write it. */
export function muirMoiraStorybookModuleNameOf(
  node: Node | null | undefined,
): string | undefined {
  return muirMoiraStorybookNameOf(node) ?? muirMoiraStorybookStringOf(node);
}

export interface MuirMoiraStorybookVariableDeclarator extends Node {
  readonly type: 'VariableDeclarator';
  readonly id: Node;
  readonly init?: Node | null;
}

export const muirMoiraStorybookIsVariableDeclarator =
  viewOf<MuirMoiraStorybookVariableDeclarator>('VariableDeclarator');

export interface MuirMoiraStorybookVariableDeclaration extends Node {
  readonly type: 'VariableDeclaration';
  readonly kind: string;
  readonly declarations: readonly MuirMoiraStorybookVariableDeclarator[];
}

export const muirMoiraStorybookIsVariableDeclaration =
  viewOf<MuirMoiraStorybookVariableDeclaration>('VariableDeclaration');

/** A function, or a method of an object or class. */
export interface MuirMoiraStorybookFunction extends Node {
  readonly type:
    | 'FunctionDeclaration'
    | 'FunctionExpression'
    | 'ArrowFunctionExpression'
    | 'ObjectMethod'
    | 'ClassMethod'
    | 'ClassPrivateMethod';
  readonly id?: Node | null;
  readonly key?: Node;
  readonly kind?: string;
  readonly params: readonly Node[];
  readonly body: Node;
}

export const muirMoiraStorybookIsFunction = viewOf<MuirMoiraStorybookFunction>(
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
  'ObjectMethod',
  'ClassMethod',
  'ClassPrivateMethod',
);

export const muirMoiraStorybookIsFunctionDeclaration =
  viewOf<MuirMoiraStorybookFunction>('FunctionDeclaration');

export const muirMoiraStorybookIsObjectMethod =
  viewOf<MuirMoiraStorybookFunction>('ObjectMethod');

export interface MuirMoiraStorybookAssignmentExpression extends Node {
  readonly type: 'AssignmentExpression';
  readonly operator: string;
  readonly left: Node;
  readonly right: Node;
}

export const muirMoiraStorybookIsAssignmentExpression =
  viewOf<MuirMoiraStorybookAssignmentExpression>('AssignmentExpression');

export interface MuirMoiraStorybookConditional extends Node {
  readonly type: 'ConditionalExpression';
  readonly consequent: Node;
  readonly alternate: Node;
}

export const muirMoiraStorybookIsConditional =
  viewOf<MuirMoiraStorybookConditional>('ConditionalExpression');

export interface MuirMoiraStorybookLogical extends Node {
  readonly type: 'LogicalExpression';
  readonly left: Node;
  readonly right: Node;
}

export const muirMoiraStorybookIsLogical =
  viewOf<MuirMoiraStorybookLogical>('LogicalExpression');

export interface MuirMoiraStorybookSequence extends Node {
  readonly type: 'SequenceExpression';
  readonly expressions: readonly Node[];
}

export const muirMoiraStorybookIsSequence =
  viewOf<MuirMoiraStorybookSequence>('SequenceExpression');

export interface MuirMoiraStorybookMetaProperty extends Node {
  readonly type: 'MetaProperty';
  readonly meta: Node;
}

export const muirMoiraStorybookIsMetaProperty =
  viewOf<MuirMoiraStorybookMetaProperty>('MetaProperty');

/** A statement that declares one name under `id`: a function, a class, or a TypeScript declaration. */
export interface MuirMoiraStorybookNamedDeclaration extends Node {
  readonly type:
    | 'FunctionDeclaration'
    | 'ClassDeclaration'
    | 'TSDeclareFunction'
    | 'TSInterfaceDeclaration'
    | 'TSTypeAliasDeclaration'
    | 'TSEnumDeclaration'
    | 'TSModuleDeclaration'
    | 'TSImportEqualsDeclaration';
  readonly id?: Node | null;
}

export const muirMoiraStorybookIsNamedDeclaration =
  viewOf<MuirMoiraStorybookNamedDeclaration>(
    'FunctionDeclaration',
    'ClassDeclaration',
    'TSDeclareFunction',
    'TSInterfaceDeclaration',
    'TSTypeAliasDeclaration',
    'TSEnumDeclaration',
    'TSModuleDeclaration',
    'TSImportEqualsDeclaration',
  );

export interface MuirMoiraStorybookClass extends Node {
  readonly type: 'ClassDeclaration' | 'ClassExpression';
  readonly id?: Node | null;
}

export const muirMoiraStorybookIsClassDeclaration =
  viewOf<MuirMoiraStorybookClass>('ClassDeclaration');

export const muirMoiraStorybookIsClassExpression =
  viewOf<MuirMoiraStorybookClass>('ClassExpression');

export interface MuirMoiraStorybookCatchClause extends Node {
  readonly type: 'CatchClause';
  readonly param?: Node | null;
  readonly body: MuirMoiraStorybookStatementList;
}

export const muirMoiraStorybookIsCatchClause =
  viewOf<MuirMoiraStorybookCatchClause>('CatchClause');

export interface MuirMoiraStorybookSwitchStatement extends Node {
  readonly type: 'SwitchStatement';
  readonly discriminant: Node;
  readonly cases: readonly Node[];
}

export const muirMoiraStorybookIsSwitchStatement =
  viewOf<MuirMoiraStorybookSwitchStatement>('SwitchStatement');

/** A `for...of` or `for...in` loop. */
export interface MuirMoiraStorybookForInOf extends Node {
  readonly type: 'ForOfStatement' | 'ForInStatement';
  readonly left: Node;
  readonly right: Node;
  readonly body: Node;
}

export const muirMoiraStorybookIsForInOf = viewOf<MuirMoiraStorybookForInOf>(
  'ForOfStatement',
  'ForInStatement',
);

export interface MuirMoiraStorybookUpdateExpression extends Node {
  readonly type: 'UpdateExpression';
  readonly argument: Node;
}

export const muirMoiraStorybookIsUpdateExpression =
  viewOf<MuirMoiraStorybookUpdateExpression>('UpdateExpression');

export interface MuirMoiraStorybookModule extends Node {
  readonly type: 'TSModuleDeclaration';
  readonly declare?: boolean | null;
  readonly body: Node;
}

export const muirMoiraStorybookIsTsModule = viewOf<MuirMoiraStorybookModule>(
  'TSModuleDeclaration',
);

export interface MuirMoiraStorybookParameterProperty extends Node {
  readonly type: 'TSParameterProperty';
  readonly parameter: Node;
}

export const muirMoiraStorybookIsParameterProperty =
  viewOf<MuirMoiraStorybookParameterProperty>('TSParameterProperty');

export interface MuirMoiraStorybookAssignmentPattern extends Node {
  readonly type: 'AssignmentPattern';
  readonly left: Node;
  readonly right: Node;
}

export const muirMoiraStorybookIsAssignmentPattern =
  viewOf<MuirMoiraStorybookAssignmentPattern>('AssignmentPattern');

export interface MuirMoiraStorybookObjectPattern extends Node {
  readonly type: 'ObjectPattern';
  readonly properties: readonly Node[];
}

export const muirMoiraStorybookIsObjectPattern =
  viewOf<MuirMoiraStorybookObjectPattern>('ObjectPattern');

export interface MuirMoiraStorybookArrayPattern extends Node {
  readonly type: 'ArrayPattern';
  readonly elements: readonly (Node | null)[];
}

export const muirMoiraStorybookIsArrayPattern =
  viewOf<MuirMoiraStorybookArrayPattern>('ArrayPattern');

/** An `if`, a `switch` case or a `catch`, which runs what it holds only on some runs. */
export interface MuirMoiraStorybookBranching extends Node {
  readonly type: 'IfStatement' | 'SwitchCase' | 'CatchClause';
  readonly test?: Node | null;
}

export const muirMoiraStorybookIsBranching =
  viewOf<MuirMoiraStorybookBranching>(
    'IfStatement',
    'SwitchCase',
    'CatchClause',
  );

/** A node that holds a statement list under `body`. */
export interface MuirMoiraStorybookStatementList extends Node {
  readonly type: 'Program' | 'BlockStatement' | 'StaticBlock' | 'TSModuleBlock';
  readonly body: readonly Node[];
}

export const muirMoiraStorybookIsStatementList =
  viewOf<MuirMoiraStorybookStatementList>(
    'Program',
    'BlockStatement',
    'StaticBlock',
    'TSModuleBlock',
  );

export interface MuirMoiraStorybookSwitchCase extends Node {
  readonly type: 'SwitchCase';
  readonly consequent: readonly Node[];
}

export const muirMoiraStorybookIsSwitchCase =
  viewOf<MuirMoiraStorybookSwitchCase>('SwitchCase');

/** The statements a statement-list node holds; `undefined` for any other node. */
export function muirMoiraStorybookStatementsOf(
  node: Node,
): readonly Node[] | undefined {
  if (muirMoiraStorybookIsSwitchCase(node)) {
    return node.consequent;
  }

  return muirMoiraStorybookIsStatementList(node) ? node.body : undefined;
}
