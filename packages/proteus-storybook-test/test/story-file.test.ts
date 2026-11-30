// A line-range `--mutate` leaves the Program out of the range, so Stryker first calls a mutator below it. The
// line-range cases call a mutator at a statement first, replace an earlier node with a mutant switch as Stryker does
// on leaving a statement, then call it at a later node: what the mutator read of the file must be the file before
// the switch.
import assert from 'node:assert/strict';
import { it } from 'node:test';

import {
  File,
  loadOptionsSync,
  parseSync,
  transformSync,
  traverse,
  types,
  type InputOptions,
  type NodePath,
} from '@babel/core';

import {
  muirProteusStorybookTestAssertionBeforeMutator,
  muirProteusStorybookTestInteractionMutator,
} from '../src/interaction-mutators.ts';
import type { MuirProteusStorybookTestMutator } from '../src/mutator.ts';
import {
  muirProteusStorybookTestSpyStubMutator,
  muirProteusStorybookTestSpyStubOutcomeMutator,
} from '../src/spy-stub.ts';
import { muirProteusStorybookTestPerFile } from '../src/story-file.ts';
import { muirProteusStorybookTestStoryGlobalsMutator } from '../src/story-globals.ts';

interface StoryFile {
  /** The path of the node of `type` that starts where `text` first starts in the source. */
  readonly at: (text: string, type: types.Node['type']) => NodePath;
}

/** Walks `source` inside Babel's own File, as Stryker's instrumenter does, so each path carries the file. */
function parse(source: string): StoryFile {
  const input: InputOptions = {
    configFile: false,
    babelrc: false,
    filename: 'case.stories.ts',
    parserOpts: { plugins: ['typescript'] },
  };
  const options = loadOptionsSync(input);
  assert.ok(options);
  const ast = parseSync(source, input);
  assert.ok(ast);
  const file = new File(options, { code: source, ast, inputMap: null });
  const paths: NodePath[] = [];

  traverse(file.ast, {
    enter(path) {
      paths.push(path);
    },
  });

  return {
    at(text, type) {
      const found = paths.find(
        ({ node }) => node.type === type && node.start === source.indexOf(text),
      );
      assert.ok(found, `no ${type} at ${text}`);

      return found;
    },
  };
}

function mutantTypes(
  mutator: MuirProteusStorybookTestMutator,
  path: NodePath,
): readonly string[] {
  return [...mutator.mutate(path, types)].map(({ type }) => type);
}

/** Wraps the `init` of the variable declared at `path` in `stryMutAct_9fa48("0") ? {} : init`. */
function placeSwitch({ node }: NodePath): void {
  const declaration =
    node.type === 'ExportNamedDeclaration' ? node.declaration : node;
  assert.strictEqual(declaration?.type, 'VariableDeclaration');
  const [declarator] = declaration.declarations;
  assert.ok(declarator?.init);
  declarator.init = types.conditionalExpression(
    types.callExpression(types.identifier('stryMutAct_9fa48'), [
      types.stringLiteral('0'),
    ]),
    types.objectExpression([]),
    declarator.init,
  );
}

/** Wraps the first string literal under `path` in `stryMutAct_9fa48("0") ? "" : literal`. */
function placeLiteralSwitch(path: NodePath): void {
  path.traverse({
    StringLiteral(literal) {
      literal.replaceWith(
        types.conditionalExpression(
          types.callExpression(types.identifier('stryMutAct_9fa48'), [
            types.stringLiteral('0'),
          ]),
          types.stringLiteral(''),
          literal.node,
        ),
      );
      literal.stop();
    },
  });
}

const factoryStubStatement = [
  "import preview from '../.storybook/preview';",
  "import { save } from './save';",
  '',
  "const meta = preview.meta({ title: 'Probe' });",
  '',
  'export const Story = meta.story({});',
  '',
  "Story.test('saves', async () => {",
  '  mocked(save).mockResolvedValue(1);',
  '});',
  '',
].join('\n');

it('MuirProteusStorybookTestSpyStub removes a stub statement after a mutant is placed earlier in a line-range run', () => {
  const file = parse(factoryStubStatement);
  const story = file.at('export const Story', 'ExportNamedDeclaration');
  const mutator = muirProteusStorybookTestSpyStubMutator();

  mutantTypes(mutator, story);
  placeSwitch(story);

  assert.deepEqual(
    mutantTypes(mutator, file.at('mocked(save)', 'ExpressionStatement')),
    ['EmptyStatement'],
  );
});

it('MuirProteusStorybookTestSpyStubOutcome flips a stub after a mutant is placed earlier in a line-range run', () => {
  const file = parse(factoryStubStatement);
  const story = file.at('export const Story', 'ExportNamedDeclaration');
  const mutator = muirProteusStorybookTestSpyStubOutcomeMutator();

  mutantTypes(mutator, story);
  placeSwitch(story);

  assert.deepEqual(
    mutantTypes(mutator, file.at('mocked(save)', 'CallExpression')),
    ['CallExpression'],
  );
});

it('MuirProteusStorybookTestInteraction removes a raw DOM interaction after a mutant is placed earlier in a line-range run', () => {
  const file = parse(
    [
      "import preview from '../.storybook/preview';",
      '',
      "const meta = preview.meta({ title: 'Probe' });",
      '',
      'export const Story = meta.story({});',
      '',
      "Story.test('clicks', async ({ canvas }) => {",
      "  canvas.getByRole('button').click();",
      "  await expect(canvas.getByText('Saved')).toBeVisible();",
      '});',
      '',
    ].join('\n'),
  );
  const story = file.at('export const Story', 'ExportNamedDeclaration');
  const mutator = muirProteusStorybookTestInteractionMutator();

  mutantTypes(mutator, story);
  placeSwitch(story);

  assert.deepEqual(
    mutantTypes(
      mutator,
      file.at("canvas.getByRole('button').click", 'ExpressionStatement'),
    ),
    ['EmptyStatement'],
  );
});

it('MuirProteusStorybookTestAssertionBefore copies a check before an interaction after a mutant is placed in an earlier statement', () => {
  const file = parse(
    [
      'export const Story = {',
      '  play: async ({ args, canvas, userEvent }) => {',
      "    const save = canvas.getByRole('button');",
      '    await userEvent.click(save);',
      '    await expect(args.onSave).toHaveBeenCalled();',
      '  },',
      '};',
      '',
    ].join('\n'),
  );
  const earlier = file.at('const save', 'VariableDeclaration');
  const mutator = muirProteusStorybookTestAssertionBeforeMutator();

  mutantTypes(mutator, earlier);
  placeSwitch(earlier);

  assert.deepEqual(
    mutantTypes(
      mutator,
      file.at('await userEvent.click', 'ExpressionStatement'),
    ),
    ['BlockStatement'],
  );
});

it('MuirProteusStorybookTestAssertionBefore reads the earlier statements as written when a mutant is placed in the one its check repeats', () => {
  const file = parse(
    [
      'export const Story = {',
      '  play: async ({ canvas, userEvent }) => {',
      "    await expect(canvas.getByRole('form')).toBeVisible();",
      '    await userEvent.click(save);',
      "    await expect(canvas.getByRole('form')).toBeVisible();",
      '  },',
      '};',
      '',
    ].join('\n'),
  );
  const earlier = file.at('await expect', 'ExpressionStatement');
  const mutator = muirProteusStorybookTestAssertionBeforeMutator();

  mutantTypes(mutator, earlier);
  placeLiteralSwitch(earlier);

  assert.deepEqual(
    mutantTypes(
      mutator,
      file.at('await userEvent.click', 'ExpressionStatement'),
    ),
    [],
  );
});

it('MuirProteusStorybookTestStoryGlobals mutates story globals after a mutant is placed earlier in a line-range run', () => {
  const file = parse(
    [
      "const meta = { title: 'Probe', parameters: { viewport: { defaultViewport: 'mobile1' } } };",
      'export default meta;',
      '',
      "export const Story = { globals: { viewport: { value: 'responsive' } }, play: async () => {} };",
      '',
    ].join('\n'),
  );
  const meta = file.at('const meta', 'VariableDeclaration');
  const mutator = muirProteusStorybookTestStoryGlobalsMutator();

  mutantTypes(mutator, meta);
  placeSwitch(meta);

  assert.deepEqual(
    mutantTypes(mutator, file.at('{ viewport: { value', 'ObjectExpression')),
    ['ObjectExpression'],
  );
});

/** What a per-file read that throws `thrown` throws in turn, read at the Program of a file transformed with `options`. */
function perFileError(
  thrown: unknown,
  options: { readonly filename?: string },
): unknown {
  const errors: unknown[] = [];
  const read = muirProteusStorybookTestPerFile(() => {
    throw thrown;
  }, undefined);

  transformSync('export const Story = {};\n', {
    configFile: false,
    babelrc: false,
    code: false,
    ...options,
    plugins: [
      () => ({
        visitor: {
          Program(path: NodePath) {
            try {
              read(path);
            } catch (error) {
              errors.push(error);
            }
          },
        },
      }),
    ],
  });

  return errors[0];
}

it('a per-file read that throws names the story file and keeps the error as its cause', () => {
  const deep = new RangeError('Maximum call stack size exceeded');
  const error = perFileError(deep, { filename: 'deep.stories.ts' });

  assert.ok(error instanceof Error);
  assert.match(
    error.message,
    /^@muirjs\/proteus-storybook-test: could not read the story file .*deep\.stories\.ts: Maximum call stack size exceeded$/,
  );
  assert.equal(error.cause, deep);
});

it('a per-file read that throws in a file with no name says so without a path', () => {
  const error = perFileError(new RangeError('deep'), {});

  assert.ok(error instanceof Error);
  assert.equal(
    error.message,
    '@muirjs/proteus-storybook-test: could not read a story file: deep',
  );
});
