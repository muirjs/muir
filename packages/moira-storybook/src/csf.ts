import { basename, dirname, resolve, win32 } from 'node:path';

import {
  muirMoiraStorybookWithoutBinding,
  type MuirMoiraStorybookBindings,
} from './bindings.ts';
import {
  muirMoiraStorybookArgumentsAreTold,
  muirMoiraStorybookAssignmentOf,
  muirMoiraStorybookDeclarationOf,
  muirMoiraStorybookIndexedTestCallOf,
  muirMoiraStorybookIsStoryFactoryCall,
  muirMoiraStorybookStoryArgument,
  muirMoiraStorybookUnwrap,
  type MuirMoiraStorybookAssignment,
  type MuirMoiraStorybookTestCall,
} from './csf-nodes.ts';
import { muirMoiraStorybookNamesReadElsewhere } from './names-read-elsewhere.ts';
import {
  muirMoiraStorybookEveryRecordIn,
  muirMoiraStorybookLoadedSpecifierOf,
} from './node-tree.ts';
import {
  muirMoiraStorybookBodyOf,
  muirMoiraStorybookCalledMethod,
  muirMoiraStorybookCalleeMember,
  muirMoiraStorybookIsArrayExpression,
  muirMoiraStorybookIsExportDefaultDeclaration,
  muirMoiraStorybookIsExportNamedDeclaration,
  muirMoiraStorybookIsFunctionDeclaration,
  muirMoiraStorybookIsIdentifier,
  muirMoiraStorybookIsImportDeclaration,
  muirMoiraStorybookIsMetaProperty,
  muirMoiraStorybookIsMethodCall,
  muirMoiraStorybookIsModuleDeclaration,
  muirMoiraStorybookIsNode,
  muirMoiraStorybookIsObjectLiteral,
  muirMoiraStorybookIsPlainCall,
  muirMoiraStorybookIsRegExpLiteral,
  muirMoiraStorybookIsStringLiteral,
  muirMoiraStorybookIsVariableDeclaration,
  muirMoiraStorybookModuleNameOf,
  muirMoiraStorybookNameOf,
  muirMoiraStorybookSpecifiersOf,
  muirMoiraStorybookStringOf,
  type MuirMoiraStorybookCall,
  type MuirMoiraStorybookMethodCall,
  type MuirMoiraStorybookNode,
  type MuirMoiraStorybookObjectLiteral,
} from './node-views.ts';
import { muirMoiraStorybookWrittenValue } from './object-value.ts';

type Node = MuirMoiraStorybookNode;

export interface MuirMoiraStorybookIndexedStory {
  /** The story's static tags, the meta's first. */
  readonly tags: readonly string[];
  /** The name of each `.test()` call on the story that the index lists. */
  readonly tests: readonly unknown[];
}

/** The nodes of a story file by the role they have; a set may hold `undefined` where a role has no node. */
export interface MuirMoiraStorybookCsfShapes {
  readonly metaObjects: ReadonlySet<MuirMoiraStorybookNode | undefined>;
  /** Story objects and functions, `parameters` objects that hold `__id`, and `.test()` options objects. */
  readonly literalContainers: ReadonlySet<MuirMoiraStorybookNode | undefined>;
  readonly testCode: ReadonlySet<MuirMoiraStorybookNode | undefined>;
  /** The statements of `.test()` calls with options, which are test code apart from the options. */
  readonly testStatementsWithOptions: ReadonlySet<
    MuirMoiraStorybookNode | undefined
  >;
  readonly mswValues: ReadonlySet<MuirMoiraStorybookNode | undefined>;
  readonly staticValues: ReadonlySet<MuirMoiraStorybookNode | undefined>;
}

const testKeys: readonly string[] = ['play', 'beforeEach', 'afterEach'];
const staticKeys: readonly string[] = [
  'title',
  'id',
  'tags',
  'includeStories',
  'excludeStories',
  'name',
  'storyName',
];

export function muirMoiraStorybookCsfShapes(
  program: unknown,
): MuirMoiraStorybookCsfShapes {
  const body = muirMoiraStorybookBodyOf(program);
  const bindings = muirMoiraStorybookTopLevelBindings(body);
  const specifiers = body.flatMap(muirMoiraStorybookSpecifiersOf);
  const { metas, stories: exported } = muirMoiraStorybookCsfFile(
    body,
    bindings,
  );
  const metaObjects: readonly (Node | undefined)[] = metas.map(
    ({ object }) => object,
  );
  const assignments = exported.flatMap((story) => story.assignments);
  const runtime = exported.flatMap((story) => story.runtimeAssignments);
  const stories = [
    ...exported.map(({ init }) => init),
    ...assignedIn(assignments, 'story').map(({ value }) => value),
  ]
    .map((init) => storyNode(muirMoiraStorybookUnwrap(init), bindings))
    .filter(
      (init) =>
        (muirMoiraStorybookIsObjectLiteral(init) ||
          init?.type === 'ArrowFunctionExpression') &&
        !metaObjects.includes(init),
    );
  const annotationsIn = (
    from: readonly MuirMoiraStorybookAssignment[],
    key: string,
  ): readonly (Node | undefined)[] =>
    [
      ...[...metaObjects, ...stories].map((owner) =>
        muirMoiraStorybookWrittenValue(owner, key),
      ),
      ...assignedIn(from, key).map(({ value }) => value),
    ].flatMap((value) => withInit(value, bindings));
  const testCodeOf = (key: string): readonly (Node | undefined)[] => [
    ...annotationsIn(runtime, key),
    ...assignedIn(runtime, key).map(({ statement }) => statement),
  ];
  const locals = exported.map(({ local }) => local);
  const idParameters = stories
    .map((story) => muirMoiraStorybookWrittenValue(story, 'parameters'))
    .filter(
      (parameters) =>
        muirMoiraStorybookWrittenValue(parameters, '__id') !== undefined,
    );
  const calls = body.flatMap(muirMoiraStorybookIndexedTestCallOf);
  // Read as written even with a spread argument: the ignorer keeps a mutant it cannot prove changes nothing.
  const testCalls = locals
    .flatMap((local) =>
      muirMoiraStorybookFirstTestCalls(
        calls.filter(({ target }) => target === local),
      ),
    )
    .map((call) => {
      const { options, testFunction } = muirMoiraStorybookTestArguments(call);

      return {
        statement: call.statement,
        name: call.args[0],
        options: followed(options, bindings),
        testFunction: followed(testFunction, bindings),
      };
    });

  return {
    metaObjects: new Set(metaObjects),
    literalContainers: new Set([
      ...stories,
      ...idParameters,
      ...testCalls.map(({ options }) => options),
    ]),
    testCode: new Set([
      ...testKeys.flatMap((key) => testCodeOf(key)),
      ...testCalls.flatMap(({ statement, options, testFunction }) =>
        options === undefined ? [statement, testFunction] : [testFunction],
      ),
    ]),
    testStatementsWithOptions: new Set(
      testCalls.flatMap(({ statement, options }) =>
        options === undefined ? [] : [statement],
      ),
    ),
    mswValues: new Set(
      annotationsIn(runtime, 'parameters').flatMap((parameters) =>
        withInit(muirMoiraStorybookWrittenValue(parameters, 'msw'), bindings),
      ),
    ),
    staticValues: new Set([
      ...staticKeys.flatMap((key) => annotationsIn(assignments, key)),
      ...idParameters.map((parameters) =>
        muirMoiraStorybookWrittenValue(parameters, '__id'),
      ),
      bindings.get('__namedExportsOrder'),
      ...testCalls.flatMap(({ name, options }) => [
        name,
        ...withInit(muirMoiraStorybookWrittenValue(options, 'tags'), bindings),
      ]),
      ...specifiers.map((specifier) => specifier.exported),
    ]),
  };
}

function assignedIn(
  from: readonly MuirMoiraStorybookAssignment[],
  key: string,
): readonly MuirMoiraStorybookAssignment[] {
  return from.filter(({ path }) => path.length === 1 && path[0] === key);
}

export function muirMoiraStorybookDefaultExport(
  body: readonly Node[],
): Node | undefined {
  const declaration = body.find(
    muirMoiraStorybookIsExportDefaultDeclaration,
  )?.declaration;

  return declaration ?? defaultSpecifier(body)?.local;
}

function defaultSpecifier(
  body: readonly Node[],
): ReturnType<typeof muirMoiraStorybookSpecifiersOf>[number] | undefined {
  return body
    .flatMap(muirMoiraStorybookSpecifiersOf)
    .find(
      (specifier) =>
        muirMoiraStorybookModuleNameOf(specifier.exported) === 'default',
    );
}

/** Storybook 10.6.5's Vitest transform names the meta only through `export default`, so it fails on a meta object exported by specifier as default and tests no story. */
function isMetaObjectExportedBySpecifier(
  body: readonly Node[],
  bindings: MuirMoiraStorybookBindings,
): boolean {
  return muirMoiraStorybookIsObjectLiteral(
    muirMoiraStorybookUnwrap(followed(defaultSpecifier(body)?.local, bindings)),
  );
}

/** The family name of the default export, which no identifier can have. */
const defaultExportName = Symbol('export default');

/** The owner, as `MetaObject.owner` names it, of the meta a story is made from, given the initializer `extendLevels` ends its chain at: the default export's for a CSF3 story, the name a `.story()` call is made on for a factory story. */
export function muirMoiraStorybookStoryMetaOwner(
  rootInit: Node | undefined,
): unknown {
  const call = muirMoiraStorybookUnwrap(rootInit);

  return muirMoiraStorybookIsStoryFactoryCall(call)
    ? muirMoiraStorybookNameOf(call.callee.object)
    : defaultExportName;
}

export interface MuirMoiraStorybookCsfFile {
  /** Each meta object with the family name a write to it marks in `written`: the default export's, or the factory meta's local name. */
  readonly metas: readonly MuirMoiraStorybookMetaObject[];
  readonly stories: readonly MuirMoiraStorybookStoryExport[];
  /** The top-level names in a family with a written member, a name assigned to a member the file writes below or whose object it hands on included, so what the file declares for them is not what runs. */
  readonly written: ReadonlySet<unknown>;
  /** The top-level names another top-level object or meta reads when the file loads, so what they hold also reaches code outside their own runs. */
  readonly readByOtherObjects: ReadonlySet<unknown>;
}

export interface MuirMoiraStorybookMetaObject {
  readonly object: MuirMoiraStorybookObjectLiteral;
  readonly owner: unknown;
}

/** `index` gives the stories and their `.test()` children, as Storybook's story index lists them, in place of the package's own reading of the exports. */
export function muirMoiraStorybookCsfFile(
  body: readonly Node[],
  bindings: MuirMoiraStorybookBindings,
  index?: ReadonlyMap<string, MuirMoiraStorybookIndexedStory>,
): MuirMoiraStorybookCsfFile {
  const factories = factoryMetas(body, bindings);
  const isFactoryFile = factories.length > 0;
  const metaBindings: readonly (readonly [unknown, Node | undefined])[] = [
    [defaultExportName, muirMoiraStorybookDefaultExport(body)],
    ...factories.map(([name, call]): readonly [unknown, Node | undefined] => [
      name,
      call.arguments[0],
    ]),
  ];
  const metas = metaBindings.flatMap(([owner, meta]) =>
    objectOf(meta, bindings).map((object) => ({ object, owner })),
  );
  const {
    usedOutsideReadForms,
    sharingWithWritten,
    written,
    readByOtherObjects,
  } = muirMoiraStorybookNamesReadElsewhere(body, bindings, metaBindings);

  return {
    metas,
    stories: storyExports(
      body,
      bindings,
      isFactoryFile,
      index === undefined
        ? storyFilter(
            metas.map(({ object }) => object),
            isFactoryFile,
          )
        : ({ name }) => index.has(name),
      (name) => index?.get(name)?.tests ?? [],
      (local) =>
        metaBindings.some(([name]) => written.has(name)) ||
        usedOutsideReadForms.has(local) ||
        sharingWithWritten.has(local),
    ),
    written,
    readByOtherObjects,
  };
}

function storyFilter(
  metaObjects: readonly Node[],
  isFactoryFile: boolean,
): (named: MuirMoiraStorybookNamedExport) => boolean {
  const [includeStories, excludeStories] = [
    'includeStories',
    'excludeStories',
  ].map((key) =>
    metaObjects
      .map((meta) => muirMoiraStorybookWrittenValue(meta, key))
      .find((value) => value !== undefined),
  );

  return ({ name, init }) =>
    name !== '__namedExportsOrder' &&
    isExportStory(name, includeStories, excludeStories) &&
    (!isFactoryFile ||
      muirMoiraStorybookIsStoryFactoryCall(muirMoiraStorybookUnwrap(init)));
}

function storyExports(
  body: readonly Node[],
  bindings: MuirMoiraStorybookBindings,
  isFactoryFile: boolean,
  isStory: (named: MuirMoiraStorybookNamedExport) => boolean,
  testNames: (name: string) => readonly unknown[],
  isReferencedElsewhere: (local: unknown) => boolean,
): readonly MuirMoiraStorybookStoryExport[] {
  const assignments = body.flatMap(muirMoiraStorybookAssignmentOf);
  const testCalls = body.flatMap(muirMoiraStorybookIndexedTestCallOf);
  const metaBySpecifier = isMetaObjectExportedBySpecifier(body, bindings);

  return muirMoiraStorybookNamedExports(body, bindings)
    .filter(isStory)
    .map(({ name, local, init, form }) => {
      const storyAssignments = assignments.filter(
        ({ target }) => target === local,
      );
      const storyCalls = testCalls.filter(({ target }) => target === local);

      return {
        name,
        local,
        init,
        children: muirMoiraStorybookIsStoryFactoryCall(
          muirMoiraStorybookUnwrap(init),
        )
          ? testNames(name).map((testName) => childOf(testName, storyCalls))
          : [],
        tested:
          !metaBySpecifier &&
          (form === 'declaration' ||
            (init !== undefined &&
              !muirMoiraStorybookIsFunctionDeclaration(init))),
        referencedElsewhere: isReferencedElsewhere(local),
        assignments: storyAssignments,
        runtimeAssignments: runtimeAssignments(storyAssignments, isFactoryFile),
        extendsBase:
          muirMoiraStorybookCalledMethod(muirMoiraStorybookUnwrap(init)) ===
          'extend',
      };
    });
}

export interface MuirMoiraStorybookStoryExport {
  readonly name: string;
  readonly local: string | undefined;
  readonly init: MuirMoiraStorybookNode | undefined;
  /** Each `.test()` child of a factory story that the index lists; Storybook 10.6.5 runs other stories' `.test()` calls as the story itself. */
  readonly children: readonly MuirMoiraStorybookTestChild[];
  /** Storybook 10.6.5's Vitest transform tests a story only when the file's meta object is not exported by specifier and the story's export declares it or names a local variable. */
  readonly tested: boolean;
  /** The file names the story outside its declaration, its export, the `.test()` calls Storybook 10.6.5 CsfFile indexes and their arguments, member assignments and the values of top-level objects and `.story()` or `.extend()` calls, or writes to a top-level object that shares nested objects with it or with the meta, so what runs can differ from what the package reads. */
  readonly referencedElsewhere: boolean;
  readonly assignments: readonly MuirMoiraStorybookAssignment[];
  /** The writes that the story Storybook runs is composed from, with a factory story's `input` stripped from the path. */
  readonly runtimeAssignments: readonly MuirMoiraStorybookAssignment[];
  /** Storybook 10.6.5 `extend()` merges the base story into the new input at run time, so the argument is only part of the story. */
  readonly extendsBase: boolean;
}

/** The options argument (`undefined` for a call without one) and the test function of a story's `.test()` call, or `'unmatched'` when that call or its arguments cannot be told. */
export type MuirMoiraStorybookTestChild =
  | MuirMoiraStorybookTestArguments
  | 'unmatched';

export interface MuirMoiraStorybookTestArguments {
  readonly options: MuirMoiraStorybookNode | undefined;
  readonly testFunction: MuirMoiraStorybookNode | undefined;
}

const functionTypes: readonly unknown[] = [
  'ArrowFunctionExpression',
  'FunctionExpression',
];

/** The options and test function of a `.test(name, [options,] fn)` call, as Storybook 10.6.5 `test()` reads them: the second argument is the test function when it is the last or a function, else the options, and any later argument is ignored. */
export function muirMoiraStorybookTestArguments({
  args,
}: MuirMoiraStorybookTestCall): MuirMoiraStorybookTestArguments {
  const [, second, third] = args;

  return third === undefined || functionTypes.includes(second?.type)
    ? { options: undefined, testFunction: second }
    : { options: second, testFunction: third };
}

/** The first indexed `.test()` call of each name, as Storybook 10.6.5 test-utils.ts `testStory` runs the first child that has the row's name. */
export function muirMoiraStorybookFirstTestCalls(
  calls: readonly MuirMoiraStorybookTestCall[],
): readonly MuirMoiraStorybookTestCall[] {
  return calls.filter(
    ({ args: [name] }, index) =>
      calls.findIndex(
        ({ args: [other] }) =>
          muirMoiraStorybookStringOf(other) ===
          muirMoiraStorybookStringOf(name),
      ) === index,
  );
}

/** The arguments of an indexed `.test()` call, `'unmatched'` when a spread hides them. */
export function muirMoiraStorybookTestChildOf(
  call: MuirMoiraStorybookTestCall,
): MuirMoiraStorybookTestChild {
  return muirMoiraStorybookArgumentsAreTold(call)
    ? muirMoiraStorybookTestArguments(call)
    : 'unmatched';
}

function childOf(
  testName: unknown,
  calls: readonly MuirMoiraStorybookTestCall[],
): MuirMoiraStorybookTestChild {
  const call = muirMoiraStorybookFirstTestCalls(calls).find(
    ({ args: [name] }) => muirMoiraStorybookStringOf(name) === testName,
  );

  return call === undefined ? 'unmatched' : muirMoiraStorybookTestChildOf(call);
}

const previewPath = /\/preview(.(js|jsx|mjs|ts|tsx))?$/;

/** Storybook 10.6.5 CsfFile: a top-level `X.meta()` or `X.type().meta()` call, where `X` is imported from a preview file. */
function factoryMetas(
  body: readonly Node[],
  bindings: MuirMoiraStorybookBindings,
): readonly (readonly [string, MuirMoiraStorybookCall])[] {
  const importSources = new Map(
    body
      .filter(muirMoiraStorybookIsImportDeclaration)
      .flatMap((statement) =>
        muirMoiraStorybookSpecifiersOf(statement).map(
          (specifier): readonly [string | undefined, string | undefined] => [
            muirMoiraStorybookNameOf(specifier.local),
            muirMoiraStorybookStringOf(statement.source),
          ],
        ),
      ),
  );

  return [...bindings].flatMap(
    ([name, init]): readonly (readonly [string, MuirMoiraStorybookCall])[] => {
      const object = muirMoiraStorybookCalleeMember(init)?.object;
      const root = muirMoiraStorybookIsPlainCall(object)
        ? muirMoiraStorybookCalleeMember(object)?.object
        : object;
      const source = importSources.get(muirMoiraStorybookNameOf(root));

      return muirMoiraStorybookIsMethodCall(init, 'meta') &&
        source !== undefined &&
        previewPath.test(source)
        ? [[name, init]]
        : [];
    },
  );
}

export interface MuirMoiraStorybookNamedExport {
  readonly name: string;
  readonly local: string | undefined;
  readonly init: MuirMoiraStorybookNode | undefined;
  readonly form: 'declaration' | 'specifier';
  /** `export type`, `export { type A }` or `export declare`, which TypeScript erases. */
  readonly typeOnly: boolean;
}

type MaybeNamedExport = Omit<MuirMoiraStorybookNamedExport, 'name'> & {
  readonly name: string | undefined;
};

/** The declaration an `export` or `export default` statement holds. */
function exportedDeclarationOf(statement: Node): Node | undefined {
  if (muirMoiraStorybookIsExportDefaultDeclaration(statement)) {
    return statement.declaration;
  }

  return muirMoiraStorybookIsExportNamedDeclaration(statement)
    ? (statement.declaration ?? undefined)
    : undefined;
}

export function muirMoiraStorybookNamedExports(
  body: readonly Node[],
  bindings: MuirMoiraStorybookBindings,
): readonly MuirMoiraStorybookNamedExport[] {
  return body
    .flatMap((statement): readonly MaybeNamedExport[] => {
      const typeOnly =
        muirMoiraStorybookIsModuleDeclaration(statement) &&
        statement.exportKind === 'type';
      const declaration = exportedDeclarationOf(statement);

      return [
        ...(muirMoiraStorybookIsVariableDeclaration(declaration)
          ? declaration.declarations
          : []
        ).map(
          (declarator): MaybeNamedExport => ({
            name: muirMoiraStorybookNameOf(declarator.id),
            local: muirMoiraStorybookNameOf(declarator.id),
            init: declarator.init ?? undefined,
            form: 'declaration',
            typeOnly,
          }),
        ),
        ...(muirMoiraStorybookIsFunctionDeclaration(declaration)
          ? [
              {
                name: muirMoiraStorybookNameOf(declaration.id),
                local: muirMoiraStorybookNameOf(declaration.id),
                init: declaration,
                form: 'declaration',
                typeOnly,
              } satisfies MaybeNamedExport,
            ]
          : []),
        ...muirMoiraStorybookSpecifiersOf(statement).map(
          (specifier): MaybeNamedExport => ({
            name: muirMoiraStorybookModuleNameOf(specifier.exported),
            local: muirMoiraStorybookNameOf(specifier.local),
            init: muirMoiraStorybookIsIdentifier(specifier.local)
              ? followed(specifier.local, bindings)
              : undefined,
            form: 'specifier',
            typeOnly: typeOnly || specifier.exportKind === 'type',
          }),
        ),
      ];
    })
    .flatMap(({ name, ...named }) =>
      name !== undefined && name !== 'default' ? [{ name, ...named }] : [],
    );
}

export function muirMoiraStorybookTopLevelBindings(
  body: readonly Node[],
): MuirMoiraStorybookBindings {
  return new Map(
    body.flatMap((statement): readonly (readonly [string, Node])[] => {
      const declaration = muirMoiraStorybookDeclarationOf(statement);
      const functionName = muirMoiraStorybookIsFunctionDeclaration(declaration)
        ? muirMoiraStorybookNameOf(declaration.id)
        : undefined;

      if (declaration !== undefined && functionName !== undefined) {
        return [[functionName, declaration]];
      }

      return (
        muirMoiraStorybookIsVariableDeclaration(declaration)
          ? declaration.declarations
          : []
      ).flatMap((declarator) => {
        const name = muirMoiraStorybookNameOf(declarator.id);
        const init = declarator.init ?? undefined;

        return name !== undefined && init !== undefined ? [[name, init]] : [];
      });
    }),
  );
}

/** The top-level bindings whose value the file leaves as declared: none in its `written` set, which holds every name it writes, reassigns or hands to code it does not read. */
export function muirMoiraStorybookUnchangedBindings(
  bindings: MuirMoiraStorybookBindings,
  written: ReadonlySet<unknown>,
): MuirMoiraStorybookBindings {
  return new Map([...bindings].filter(([name]) => !written.has(name)));
}

/** `value` is an export specifier's local, a call argument, a property or assigned value, or a `.bind()` callee's object: a name's top-level value, or any other node as it is. */
function followed(
  value: Node | undefined,
  bindings: MuirMoiraStorybookBindings,
): Node | undefined {
  const name = muirMoiraStorybookNameOf(value);

  return name === undefined ? value : bindings.get(name);
}

/** A name's top-level value; a name the file does not bind, or any other node, as it is. */
export function muirMoiraStorybookTopLevelValueOrSelf(
  node: Node | undefined,
  bindings: MuirMoiraStorybookBindings,
): Node | undefined {
  const name = muirMoiraStorybookNameOf(node);

  return (name === undefined ? undefined : bindings.get(name)) ?? node;
}

function withInit(
  value: Node | undefined,
  bindings: MuirMoiraStorybookBindings,
): readonly (Node | undefined)[] {
  return [value, followed(value, bindings)];
}

function isExportStory(
  name: string,
  includeStories: Node | undefined,
  excludeStories: Node | undefined,
): boolean {
  return (
    (includeStories === undefined || matchesStories(name, includeStories)) &&
    !matchesStories(name, excludeStories)
  );
}

function matchesStories(name: string, descriptor: Node | undefined): boolean {
  if (muirMoiraStorybookIsArrayExpression(descriptor)) {
    return descriptor.elements.some(
      (element) => muirMoiraStorybookStringOf(element) === name,
    );
  }

  if (muirMoiraStorybookIsStringLiteral(descriptor)) {
    return new RegExp(descriptor.value).test(name);
  }

  return (
    muirMoiraStorybookIsRegExpLiteral(descriptor) &&
    new RegExp(descriptor.pattern, descriptor.flags).test(name)
  );
}

/** Storybook 10.6.5 composes a factory story from the keys of the `input` that `defineStory` closed over, so only writes below `input` count. */
function runtimeAssignments(
  assignments: readonly MuirMoiraStorybookAssignment[],
  isFactory: boolean,
): readonly MuirMoiraStorybookAssignment[] {
  if (!isFactory) {
    return assignments;
  }

  return assignments.flatMap((assignment) =>
    assignment.path[0] === 'input' && assignment.path.length > 1
      ? [{ ...assignment, path: assignment.path.slice(1) }]
      : [],
  );
}

/** The file holds a relative string literal that names this file in any letter case, loads a module whose specifier is not a string literal or is a path whose last segment names this file, or calls `import.meta.glob`. Storybook 10.6.5's Vitest transform composes each story from the file's own bindings, so a write through an import of the file itself changes what runs without naming the story. */
export function muirMoiraStorybookMayImportItself(
  body: readonly Node[],
  fileName: string,
): boolean {
  const file = resolve(fileName).toLowerCase();
  const withoutExtension = withoutScriptExtension(file);
  const baseName = basename(withoutExtension);
  // Vite resolves a relative path from the file's folder, and a .js, .jsx, .mjs or .cjs one to the TypeScript file
  // of the same name. Any other path may be the file under a root, alias or drive when its last segment names it; a
  // bare package name such as 'Button.stories' is a package's entry.
  const namesThisFile = (path: string): boolean =>
    path.startsWith('.')
      ? withoutScriptExtension(resolve(dirname(file), path.toLowerCase())) ===
        withoutExtension
      : /[\\/]/.test(path) &&
        withoutScriptExtension(win32.basename(path.toLowerCase())) === baseName;

  return muirMoiraStorybookEveryRecordIn(body)
    .filter(muirMoiraStorybookIsNode)
    .some((node) => {
      const held = muirMoiraStorybookStringOf(node);

      // A relative string counts wherever the file holds it, as a vi.mock path or a name passed to import() later; a
      // non-relative one only where the file loads it, since titles and parameters hold such paths too.
      if (held?.startsWith('.') === true && namesThisFile(held)) {
        return true;
      }

      const specifier = muirMoiraStorybookLoadedSpecifierOf(node);

      if (specifier !== undefined) {
        const loaded = muirMoiraStorybookStringOf(specifier);

        return loaded === undefined || namesThisFile(loaded);
      }

      return isImportMetaGlob(node);
    });
}

function withoutScriptExtension(path: string): string {
  return path.replace(/\.[cm]?[jt]sx?$/, '');
}

/** A call of `import.meta.glob`. */
function isImportMetaGlob(node: Node): boolean {
  const callee = muirMoiraStorybookCalleeMember(node);

  return (
    muirMoiraStorybookIsMetaProperty(callee?.object) &&
    muirMoiraStorybookNameOf(callee.object.meta) === 'import' &&
    muirMoiraStorybookCalledMethod(node) === 'glob'
  );
}

function storyNode(
  init: Node | undefined,
  bindings: MuirMoiraStorybookBindings,
): Node | undefined {
  if (muirMoiraStorybookIsTemplateBind(init)) {
    return followed(init.callee.object, bindings);
  }

  return muirMoiraStorybookStoryArgument(init);
}

/** `Template.bind({})`: a `.bind()` call with no argument or one empty object literal. */
export function muirMoiraStorybookIsTemplateBind(
  init: Node | undefined,
): init is MuirMoiraStorybookMethodCall {
  if (!muirMoiraStorybookIsMethodCall(init, 'bind')) {
    return false;
  }

  const [context, ...more] = init.arguments;

  return (
    more.length === 0 &&
    (context === undefined ||
      (muirMoiraStorybookIsObjectLiteral(context) &&
        context.properties.length === 0))
  );
}

function objectOf(
  expression: Node | undefined,
  bindings: MuirMoiraStorybookBindings,
): readonly MuirMoiraStorybookObjectLiteral[] {
  const node = muirMoiraStorybookUnwrap(expression);

  if (muirMoiraStorybookIsObjectLiteral(node)) {
    return [node];
  }

  return muirMoiraStorybookIsIdentifier(node)
    ? objectOf(
        followed(node, bindings),
        muirMoiraStorybookWithoutBinding(bindings, node.name),
      )
    : [];
}
