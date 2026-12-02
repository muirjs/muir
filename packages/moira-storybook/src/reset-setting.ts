import type { MuirMoiraStorybookBindings } from './bindings.ts';
import {
  muirMoiraStorybookCsfFile,
  muirMoiraStorybookDefaultExport,
  muirMoiraStorybookIsTemplateBind,
  muirMoiraStorybookMayImportItself,
  muirMoiraStorybookNamedExports,
  muirMoiraStorybookTopLevelBindings,
  muirMoiraStorybookUnchangedBindings,
} from './csf.ts';
import {
  muirMoiraStorybookStoryArgument,
  muirMoiraStorybookUnwrap,
} from './csf-nodes.ts';
import {
  muirMoiraStorybookBodyOf,
  muirMoiraStorybookIsArrayExpression,
  muirMoiraStorybookIsBooleanLiteral,
  muirMoiraStorybookIsIdentifier,
  muirMoiraStorybookIsPlainCall,
  muirMoiraStorybookNameOf,
  muirMoiraStorybookStringOf,
  type MuirMoiraStorybookNode,
} from './node-views.ts';
import { muirMoiraStorybookUnknownValue } from './object-value.ts';
import {
  muirMoiraStorybookIsResolvedObject,
  muirMoiraStorybookShownValue,
  type MuirMoiraStorybookShownValue,
} from './resolved-values.ts';
import { muirMoiraStorybookStoryIndex } from './story-index.ts';
import { muirMoiraStorybookInternalCsf } from './storybook-internals.ts';
import {
  muirMoiraStorybookDefinitionTimeStubs,
  type MuirMoiraStorybookDefinitionTimeStub,
} from './stub-shape.ts';

export type MuirMoiraStorybookResetBranch =
  | 'reset'
  | 'clear'
  | 'restore'
  | 'none'
  | 'unknown';

export type MuirMoiraStorybookStubVerdict =
  | 'kept'
  | 'erased'
  | 'order-dependent'
  | 'unknown';

export interface MuirMoiraStorybookStoryReset {
  readonly name: string;
  readonly branch: MuirMoiraStorybookResetBranch;
}

export interface MuirMoiraStorybookClassifiedStub
  extends MuirMoiraStorybookDefinitionTimeStub {
  readonly verdict: MuirMoiraStorybookStubVerdict;
}

export interface MuirMoiraStorybookStubClassification {
  readonly stories: readonly MuirMoiraStorybookStoryReset[];
  readonly stubs: readonly MuirMoiraStorybookClassifiedStub[];
}

export type MuirMoiraStorybookResetSetting = boolean | 'unreadable';

export type MuirMoiraStorybookResetSettings = Readonly<
  Partial<Record<ResetKey, MuirMoiraStorybookResetSetting>>
>;

type ResetKey = 'mockReset' | 'clearMocks' | 'restoreMocks';

/** In the order Storybook 10.6.5's mock-reset loader checks them. */
const resetKeys = Object.freeze([
  'mockReset',
  'clearMocks',
  'restoreMocks',
] satisfies readonly ResetKey[]);

export const muirMoiraStorybookUnreadableSettings: Readonly<
  Record<ResetKey, MuirMoiraStorybookResetSetting>
> = {
  mockReset: 'unreadable',
  clearMocks: 'unreadable',
  restoreMocks: 'unreadable',
};

export function muirMoiraStorybookReadPreviewTest(
  program: unknown,
): MuirMoiraStorybookResetSettings {
  const body = muirMoiraStorybookBodyOf(program);
  const bindings = muirMoiraStorybookTopLevelBindings(body);
  const exported = muirMoiraStorybookDefaultExport(body);

  if (exported !== undefined) {
    return testSettings(
      member(evaluate(definePreviewArgument(exported), bindings), 'parameters'),
    );
  }

  const parameters = muirMoiraStorybookNamedExports(body, bindings).find(
    ({ name, typeOnly }) => name === 'parameters' && !typeOnly,
  );

  return testSettings(
    parameters === undefined ? undefined : evaluate(parameters.init, bindings),
  );
}

function definePreviewArgument(
  node: MuirMoiraStorybookNode,
): MuirMoiraStorybookNode | undefined {
  const current = muirMoiraStorybookUnwrap(node);

  return muirMoiraStorybookIsPlainCall(current) &&
    muirMoiraStorybookNameOf(current.callee) === 'definePreview'
    ? current.arguments[0]
    : current;
}

function testSettings(parameters: Value): MuirMoiraStorybookResetSettings {
  const test = member(parameters, 'test');

  // Storybook 10.6.5 combineParameters lets any value that is not a plain object replace an object instead of merging into it.
  if (typeof test === 'boolean' || isArrayValue(test)) {
    return muirMoiraStorybookUnreadableSettings;
  }

  return resetKeys.reduce<
    Partial<Record<ResetKey, MuirMoiraStorybookResetSetting>>
  >((settings, key) => {
    const value = member(test, key);

    if (value !== undefined) {
      settings[key] = typeof value === 'boolean' ? value : 'unreadable';
    }

    return settings;
  }, {});
}

/** The tag filter of Storybook's Vitest plugin, and the preview's tags that every story starts from. */
export interface MuirMoiraStorybookTestTags {
  readonly previewTags: readonly string[];
  readonly include: readonly string[];
  readonly exclude: readonly string[];
  readonly skip: readonly string[];
}

export type MuirMoiraStorybookTagFilter = Omit<
  MuirMoiraStorybookTestTags,
  'previewTags'
>;

export const muirMoiraStorybookDefaultTestTags: MuirMoiraStorybookTagFilter = {
  include: ['test'],
  exclude: [],
  skip: [],
};

export interface MuirMoiraStorybookStoryFile {
  readonly program: unknown;
  readonly code: string;
  readonly fileName: string;
}

export function muirMoiraStorybookClassifyStubs(
  { program, code, fileName }: MuirMoiraStorybookStoryFile,
  previewTest: MuirMoiraStorybookResetSettings,
  testTags: MuirMoiraStorybookTestTags,
): MuirMoiraStorybookStubClassification {
  const body = muirMoiraStorybookBodyOf(program);
  const topLevel = muirMoiraStorybookTopLevelBindings(body);
  const index = muirMoiraStorybookStoryIndex(code, fileName);
  const {
    metas: [meta],
    stories: exported,
    written: writtenNames,
  } = muirMoiraStorybookCsfFile(body, topLevel, index);
  const bindings = muirMoiraStorybookUnchangedBindings(topLevel, writtenNames);
  const isSelfImported = muirMoiraStorybookMayImportItself(body, fileName);
  const metaValue = evaluate(meta?.object, bindings);
  const metaTest = testSettings(member(metaValue, 'parameters'));
  // Storybook's index lists the stories in the order its Vitest plugin runs them, which __namedExportsOrder sets.
  const runOrder = [...index.keys()];
  const declared = exported
    .filter(({ name, tested }) => {
      const tags = index.get(name)?.tags;

      return tested && tags !== undefined && isTestedByTags(testTags, tags);
    })
    .toSorted((a, b) => runOrder.indexOf(a.name) - runOrder.indexOf(b.name))
    .flatMap(
      ({
        name,
        init,
        runtimeAssignments,
        extendsBase,
        children,
        referencedElsewhere,
      }) => {
        const story = runtimeAssignments.reduce(
          (value, assignment) =>
            written(
              value,
              assignment.path,
              evaluate(assignment.value, bindings),
            ),
          extendsBase
            ? muirMoiraStorybookUnknownValue
            : evaluate(muirMoiraStorybookStoryArgument(init), bindings),
        );
        const isSkipped =
          referencedElsewhere || isSelfImported
            ? 'unknown'
            : storySkipped(
                testTags,
                member(metaValue, 'tags'),
                story,
                children.map((child) => {
                  if (child === 'unmatched') {
                    return muirMoiraStorybookUnknownValue;
                  }

                  return child.options === undefined
                    ? undefined
                    : evaluate(child.options, bindings);
                }),
              );

        if (isSkipped === true) {
          return [];
        }

        // Storybook 10.6.5 normalizeStory: { ...story.story?.parameters, ...story.parameters }
        const storyTest = testSettings(
          spread([
            member(member(story, 'story'), 'parameters'),
            member(story, 'parameters'),
          ]),
        );

        return [
          {
            story: {
              name,
              branch:
                isSkipped === 'unknown'
                  ? 'unknown'
                  : branchOf([previewTest, metaTest, storyTest]),
            },
            init,
          },
        ];
      },
    );
  const stories = declared.map(({ story }) => story);
  const stubs = muirMoiraStorybookDefinitionTimeStubs(program).map((stub) => {
    const owner = declared.findIndex(({ init }) => contains(init, stub.start));
    const users = owner === -1 ? stories.map((_, index) => index) : [owner];

    return { ...stub, verdict: siteVerdict(stories, users) };
  });

  return { stories, stubs };
}

/** Storybook 10.6.5 runs each `.test()` call on a factory story as a test of its own, so one of them can run when the story's own test is skipped, and with parameters of its own. */
function storySkipped(
  testTags: MuirMoiraStorybookTestTags,
  metaTags: Value,
  story: Value,
  testOptions: readonly Value[],
): boolean | 'unknown' {
  const storyTags = tagList(member(story, 'tags'));
  const base = skipped(testTags, metaTags, storyTags);
  const children = testOptions.map((options) => {
    const child = skipped(
      testTags,
      metaTags,
      storyTags && childTags(storyTags, member(options, 'tags')),
    );

    return child === false && member(options, 'parameters') !== undefined
      ? 'unknown'
      : child;
  });

  if (children.includes('unknown')) {
    return 'unknown';
  }

  return base === true ? children.every((child) => child === true) : base;
}

/** Storybook 10.6.5 test-utils.ts `testStory` checks skip tags on the tags prepareStory.ts composes at run time, which hold no play-fn. */
function skipped(
  { previewTags, skip }: MuirMoiraStorybookTestTags,
  metaTags: Value,
  story: readonly string[] | undefined,
): boolean | 'unknown' {
  if (skip.length === 0) {
    return false;
  }

  const meta = tagList(metaTags);

  if (meta === undefined || story === undefined) {
    return 'unknown';
  }

  const tags = muirMoiraStorybookInternalCsf().combineTags(
    'dev',
    'test',
    ...previewTags,
    ...meta,
    ...story,
  );

  return skip.some((tag) => tags.includes(tag));
}

/** Storybook 10.6.5 csf-factories.ts `test` extends the story with these tags, which `extend` combines. */
function childTags(
  storyTags: readonly string[],
  optionTags: Value,
): readonly string[] | undefined {
  const own = tagList(optionTags);

  return own === undefined
    ? undefined
    : muirMoiraStorybookInternalCsf().combineTags(
        ...storyTags,
        'test-fn',
        '!autodocs',
        ...own,
      );
}

function tagList(value: Value): readonly string[] | undefined {
  if (value === undefined) {
    // Stryker disable next-line ArrayDeclaration: these tags reach only skipped(), which matches them against skip, and no skip list names Stryker's placeholder tag
    return [];
  }

  return isArrayValue(value) ? value.strings : undefined;
}

/** Storybook 10.6.5 vitest-plugin transformer.ts `isValidTest`. */
function isTestedByTags(
  { previewTags, include, exclude }: MuirMoiraStorybookTestTags,
  fileTags: readonly string[],
): boolean {
  const tags = muirMoiraStorybookInternalCsf().combineTags(
    'test',
    'dev',
    ...previewTags,
    ...fileTags,
  );

  return (
    (include.length === 0 || include.some((tag) => tags.includes(tag))) &&
    !exclude.some((tag) => tags.includes(tag))
  );
}

function siteVerdict(
  stories: readonly MuirMoiraStorybookStoryReset[],
  users: readonly number[],
): MuirMoiraStorybookStubVerdict {
  const firstEraser = stories.findIndex(({ branch }) => erases(branch));

  if (firstEraser === -1) {
    return stories.some(({ branch }) => branch === 'unknown')
      ? 'unknown'
      : 'kept';
  }

  // An unreadable story before a user may erase too, which makes the stub erased or order-dependent. Order-dependent
  // gives what both share: Ignored in a shuffled run, and placed (unsure) in definition order.
  return users.every((user) => user >= firstEraser)
    ? 'erased'
    : 'order-dependent';
}

function erases(branch: MuirMoiraStorybookResetBranch): boolean {
  return branch === 'reset' || branch === 'restore';
}

function contains(
  node: MuirMoiraStorybookNode | undefined,
  position: number,
): boolean {
  const start = node?.start;
  const end = node?.end;

  return (
    typeof start === 'number' &&
    typeof end === 'number' &&
    start <= position &&
    position < end
  );
}

const decisiveSettings: Readonly<
  Record<ResetKey, readonly [boolean, MuirMoiraStorybookResetBranch]>
> = {
  mockReset: [true, 'reset'],
  clearMocks: [true, 'clear'],
  restoreMocks: [false, 'none'],
};

function branchOf(
  levels: readonly MuirMoiraStorybookResetSettings[],
): MuirMoiraStorybookResetBranch {
  return (
    resetKeys
      .map((key) => {
        const [decisive, branch] = decisiveSettings[key];
        const setting = levels.reduce<
          MuirMoiraStorybookResetSetting | undefined
        >((value, level) => level[key] ?? value, undefined);

        if (setting === 'unreadable') {
          return 'unknown';
        }

        return setting === decisive ? branch : undefined;
      })
      .find((branch) => branch !== undefined) ?? 'restore'
  );
}

/**
 * What a key of the file's objects holds as far as the reset settings and tags read it: an object read key by key, a
 * boolean, an array literal with its strings, `unknownValue` for a value only running the file gives, or `undefined`
 * for none, such as a function.
 */
type Value =
  | ObjectValue
  | ArrayValue
  | boolean
  | typeof muirMoiraStorybookUnknownValue
  | undefined;

interface ObjectValue {
  readonly kind: 'object';
  /** What the object gives `key`; `undefined` when nothing in it may set `key`, so a spread of it leaves the key as it was. */
  readonly given: (key: string) => { readonly value: Value } | undefined;
}

interface ArrayValue {
  readonly kind: 'array';
  /** `undefined` when an element is no string literal. */
  readonly strings: readonly string[] | undefined;
}

function isArrayValue(value: Value): value is ArrayValue {
  return typeof value === 'object' && value.kind === 'array';
}

function given(
  value: Value,
  key: string,
): { readonly value: Value } | undefined {
  if (value === muirMoiraStorybookUnknownValue) {
    return { value };
  }

  return typeof value === 'object' && value.kind === 'object'
    ? value.given(key)
    : undefined;
}

function member(value: Value, key: string): Value {
  return given(value, key)?.value;
}

/** `object` with `value` written at `path`, as the file's assignments write a story; a key only running the file gives makes it unknown. */
function written(object: Value, path: readonly unknown[], value: Value): Value {
  const [key, ...rest] = path;

  if (path.length === 0) {
    return value;
  }

  if (typeof key !== 'string') {
    return muirMoiraStorybookUnknownValue;
  }

  return {
    kind: 'object',
    given: (other) =>
      other === key
        ? { value: written(member(object, key), rest, value) }
        : given(object, other),
  };
}

/** `{ ...parts[0], ...parts[1], ... }`, which leaves out a part that is no object. */
function spread(parts: readonly Value[]): Value {
  return {
    kind: 'object',
    given: (key) =>
      parts
        .toReversed()
        .map((part) => given(part, key))
        .find((found) => found !== undefined),
  };
}

const functionValues: readonly string[] = [
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
];

/** The value `node` holds as the reset settings and tags read it, its objects, names and static members read as `shownValue` reads them. */
function evaluate(
  node: MuirMoiraStorybookNode | undefined,
  bindings: MuirMoiraStorybookBindings,
): Value {
  return node === undefined
    ? muirMoiraStorybookUnknownValue
    : valueOf(muirMoiraStorybookShownValue(node, bindings));
}

function valueOf(shown: MuirMoiraStorybookShownValue): Value {
  if (muirMoiraStorybookIsResolvedObject(shown)) {
    return {
      kind: 'object',
      given: (key) => {
        const found = shown.shownValueOf(key);

        return found === undefined
          ? undefined
          : { value: valueOf(found.shown) };
      },
    };
  }

  if (shown === undefined || shown === muirMoiraStorybookUnknownValue) {
    return shown;
  }

  if (muirMoiraStorybookIsBooleanLiteral(shown)) {
    return shown.value;
  }

  if (functionValues.includes(shown.type)) {
    return undefined;
  }

  if (muirMoiraStorybookIsPlainCall(shown)) {
    return muirMoiraStorybookIsTemplateBind(shown)
      ? undefined
      : muirMoiraStorybookUnknownValue;
  }

  if (muirMoiraStorybookIsIdentifier(shown)) {
    return shown.name === 'undefined'
      ? undefined
      : muirMoiraStorybookUnknownValue;
  }

  if (muirMoiraStorybookIsArrayExpression(shown)) {
    const strings = shown.elements.map(muirMoiraStorybookStringOf);

    return {
      kind: 'array',
      strings: strings.every((each) => each !== undefined)
        ? strings
        : undefined,
    };
  }

  return muirMoiraStorybookUnknownValue;
}
