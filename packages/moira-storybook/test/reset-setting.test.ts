import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { muirTestEach } from '@muirjs/madrox-node-test';

import { muirMoiraStorybookIsRecord } from '../src/is-record.ts';
import { muirMoiraStorybookField } from '../src/node-field.ts';
import { muirMoiraStorybookParseProgram } from '../src/parse.ts';
import {
  muirMoiraStorybookClassifyStubs,
  muirMoiraStorybookReadPreviewTest,
  type MuirMoiraStorybookResetSettings,
  type MuirMoiraStorybookStoryFile,
  type MuirMoiraStorybookStoryReset,
  type MuirMoiraStorybookStubVerdict,
} from '../src/reset-setting.ts';
import { muirMoiraStorybookDefinitionTimeStubs } from '../src/stub-shape.ts';
import { storyFile, verdictsOf } from './support/reset-setting.ts';
import { untaggedPreviewTestTags } from './support/test-tags.ts';

type Prediction = 'passed' | 'failed' | 'unknown' | 'either';

function typedPreview(annotations: string): string {
  return `import type { Preview } from '@storybook/react-vite';\n\nconst preview: Preview = ${annotations};\n\nexport default preview;\n`;
}

const previews = {
  default: { recorded: 'default', source: typedPreview('{}') },
  clear: {
    recorded: 'clear',
    source: typedPreview('{ parameters: { test: { clearMocks: true } } }'),
  },
  off: {
    recorded: 'off',
    source: typedPreview('{ parameters: { test: { restoreMocks: false } } }'),
  },
  reset: {
    recorded: 'reset',
    source: typedPreview('{ parameters: { test: { mockReset: true } } }'),
  },
  'definePreview off': {
    recorded: 'off',
    source: `import { definePreview } from '@storybook/react-vite';\n\nexport default definePreview({ parameters: { test: { restoreMocks: false } } });\n`,
  },
  'named parameters off': {
    recorded: 'off',
    source: `export const parameters = { test: { restoreMocks: false } };\n`,
  },
  'named decorators only': {
    recorded: 'default',
    source: `export const decorators = [];\n`,
  },
};
const seeds = ['none', '1', '2', '3'];
const unreadableFiles: readonly string[] = ['F11Imported'];
const outcomes: unknown = JSON.parse(
  readFileSync(fixture('outcomes.json'), 'utf8'),
);

function fixture(name: string): URL {
  return new URL(`fixtures/reset-cases/${name}`, import.meta.url);
}

function previewTest(
  preview: keyof typeof previews,
): MuirMoiraStorybookResetSettings {
  return muirMoiraStorybookReadPreviewTest(
    muirMoiraStorybookParseProgram(previews[preview].source, 'preview.ts'),
  );
}

function recorded(...keys: readonly string[]): unknown {
  return muirMoiraStorybookField(outcomes, ...keys);
}

function erases(story: MuirMoiraStorybookStoryReset): boolean {
  return story.branch === 'reset' || story.branch === 'restore';
}

function predict(
  stories: readonly MuirMoiraStorybookStoryReset[],
  index: number,
  seed: string,
): Prediction {
  if (stories.some((story) => story.branch === 'unknown')) {
    return 'unknown';
  }

  if (seed === 'none') {
    return stories.slice(0, index + 1).some(erases) ? 'failed' : 'passed';
  }

  if (stories[index] !== undefined && erases(stories[index])) {
    return 'failed';
  }

  return stories.some(erases) ? 'either' : 'passed';
}

function storiesOf(
  file: string,
  preview: keyof typeof previews,
): readonly MuirMoiraStorybookStoryReset[] {
  return muirMoiraStorybookClassifyStubs(
    fixtureFile(file),
    previewTest(preview),
    untaggedPreviewTestTags,
  ).stories;
}

function fixtureFile(file: string): MuirMoiraStorybookStoryFile {
  return storyFile(
    readFileSync(fixture(`${file}.stories.tsx.txt`), 'utf8'),
    `${file}.stories.tsx`,
  );
}

function predictions(
  stories: readonly MuirMoiraStorybookStoryReset[],
): readonly (readonly [string, string, Prediction])[] {
  return seeds.flatMap((seed) =>
    stories.map((story, index): readonly [string, string, Prediction] => [
      seed,
      story.name,
      predict(stories, index, seed),
    ]),
  );
}

describe('classifyStubs stub verdicts', () => {
  const rows: readonly (readonly [
    string,
    keyof typeof previews,
    readonly MuirMoiraStorybookStubVerdict[],
  ])[] = [
    ['F01AllDefault', 'default', ['erased', 'erased']],
    ['F02MetaOff', 'default', ['kept', 'kept']],
    ['F04OffBeforeDefault', 'default', ['order-dependent', 'erased']],
    ['F11Imported', 'default', ['unknown']],
    ['F09MetaArgsStub', 'reset', ['erased']],
    ['F07MetaOffStoryOn', 'default', ['order-dependent', 'erased', 'erased']],
  ];

  rows.forEach(([file, preview, verdicts]) => {
    it(`gives the stubs of ${file} under the ${preview} preview the verdicts ${verdicts.join(', ')}`, () => {
      const story = fixtureFile(file);

      const { stubs } = muirMoiraStorybookClassifyStubs(
        story,
        previewTest(preview),
        untaggedPreviewTestTags,
      );

      assert.deepEqual(
        stubs,
        muirMoiraStorybookDefinitionTimeStubs(story.program).map(
          (stub, index) => ({
            ...stub,
            verdict: verdicts[index],
          }),
        ),
      );
    });
  });

  it('keeps a stub order-dependent when an unreadable story before its owner may also erase it, so a shuffled run still ignores it', () => {
    const verdicts = verdictsOf(
      `import { shared } from './shared';
export default {};
export const U = { parameters: { test: shared } };
export const A = { parameters: { test: { restoreMocks: false } }, args: { g: fn().mockReturnValue(1) } };
export const B = {};`,
    );

    assert.deepEqual(verdicts, ['order-dependent']);
  });

  it('gives a meta stub that a story after the first one erases the verdict order-dependent', () => {
    const verdicts = verdictsOf(
      `export default { parameters: { test: { restoreMocks: false } }, args: { g: fn().mockReturnValue(1) } };
export const A = {};
export const B = { parameters: { test: { mockReset: true } } };`,
    );

    assert.deepEqual(verdicts, ['order-dependent']);
  });

  it('orders the stories as __namedExportsOrder lists them, as Storybook runs them', () => {
    const verdicts = verdictsOf(
      `export default { parameters: { test: { restoreMocks: false } } };
export const A = { parameters: { test: { mockReset: true } } };
export const B = { args: { onSave: fn().mockReturnValue(1) } };
export const __namedExportsOrder = ['B', 'A'];`,
    );

    assert.deepEqual(verdicts, ['order-dependent']);
  });

  it("does not count a stub that starts where a story's function declaration ends as that story's", () => {
    const verdicts = verdictsOf(
      `export default {};
export const B = { parameters: { test: { mockReset: false, restoreMocks: false } } };
export function A() {}fn().mockReturnValue(1);`,
    );

    assert.deepEqual(verdicts, ['order-dependent']);
  });

  it('gives a stub the verdict of the story that holds it when stories are exported in another order than they are declared', () => {
    const verdicts = verdictsOf(
      `export default { parameters: { test: { restoreMocks: false } } };
const B = { parameters: { test: { mockReset: true } }, args: { g: fn().mockReturnValue(1) } };
const A = {};
export { A, B };`,
    );

    assert.deepEqual(verdicts, ['erased']);
  });

  it('gives a story that is a stub itself the verdict of that story', () => {
    const verdicts = verdictsOf(
      `export default { parameters: { test: { restoreMocks: false } } };
export const A = {};
export const B = { parameters: { test: { mockReset: true } } };
export const C = fn().mockReturnValue(1);`,
    );

    assert.deepEqual(verdicts, ['erased']);
  });
});

describe('classifyStubs parameter reading', () => {
  it('reads a quoted key by its value', () => {
    const verdicts = verdictsOf(
      `export default { parameters: { 'test': { restoreMocks: false } } };
export const A = { args: { g: fn().mockReturnValue(1) } };`,
    );

    assert.deepEqual(verdicts, ['kept']);
  });

  it('reads parameters with a spread element as unknown', () => {
    const verdicts = verdictsOf(
      `import { shared } from './shared';
export default { parameters: { ...shared } };
export const A = { args: { g: fn().mockReturnValue(1) } };`,
    );

    assert.deepEqual(verdicts, ['unknown']);
  });

  it('reads a key set after a spread of an import', () => {
    const verdicts = verdictsOf(
      `import { shared } from './shared';
export default {};
export const A = {
  parameters: { ...shared, test: { restoreMocks: false } },
  args: { g: fn().mockReturnValue(1) },
};`,
    );

    assert.deepEqual(verdicts, ['kept']);
  });

  it('reads a key set before a spread of an import as unknown', () => {
    const verdicts = verdictsOf(
      `import { shared } from './shared';
export default {};
export const A = {
  parameters: { test: { restoreMocks: false }, ...shared },
  args: { g: fn().mockReturnValue(1) },
};`,
    );

    assert.deepEqual(verdicts, ['unknown']);
  });

  it('reads a spread of an object that spreads itself as unknown', () => {
    const verdicts = verdictsOf(
      `export default {};
var a = { ...a };
export const A = { ...a, args: { g: fn().mockReturnValue(1) } };`,
    );

    assert.deepEqual(verdicts, ['unknown']);
  });

  it('reads a spread of two objects that spread each other as unknown', () => {
    const verdicts = verdictsOf(
      `export default {};
var a = { ...b };
var b = { ...a };
export const A = { ...a, args: { g: fn().mockReturnValue(1) } };`,
    );

    assert.deepEqual(verdicts, ['unknown']);
  });

  it('reads the settings a story spreads in from a local object', () => {
    const verdicts = verdictsOf(
      `export default {};
const Base = { parameters: { test: { restoreMocks: false } } };
export const A = { ...Base, args: { g: fn().mockReturnValue(1) } };`,
    );

    assert.deepEqual(verdicts, ['kept']);
  });

  it('reads the settings a story takes from a static member of a local object', () => {
    const verdicts = verdictsOf(
      `export default {};
const Base = { parameters: { test: { restoreMocks: false } } };
export const A = { parameters: Base.parameters, args: { g: fn().mockReturnValue(1) } };`,
    );

    assert.deepEqual(verdicts, ['kept']);
  });

  it('reads a computed member of a local object as unknown', () => {
    const verdicts = verdictsOf(
      `import { key } from './key';
export default {};
const Base = { parameters: { test: { restoreMocks: false } } };
export const A = { parameters: Base[key], args: { g: fn().mockReturnValue(1) } };`,
    );

    assert.deepEqual(verdicts, ['unknown']);
  });

  it('reads a member of a local function as unknown', () => {
    const verdicts = verdictsOf(
      `export default {};
function Base() {}
export const A = { parameters: Base.parameters, args: { g: fn().mockReturnValue(1) } };`,
    );

    assert.deepEqual(verdicts, ['unknown']);
  });

  it('reads parameters with a computed key as unknown', () => {
    const verdicts = verdictsOf(
      `import { key } from './key';
export default { parameters: { [key]: { restoreMocks: false } } };
export const A = { args: { g: fn().mockReturnValue(1) } };`,
    );

    assert.deepEqual(verdicts, ['unknown']);
  });

  it('reads a test parameter given as an array as unknown', () => {
    const verdicts = verdictsOf(
      `export default { parameters: { test: { restoreMocks: false } } };
export const A = { parameters: { test: [] } };
export const B = { args: { g: fn().mockReturnValue(1) } };`,
    );

    assert.deepEqual(verdicts, ['unknown']);
  });

  it('reads a test parameter given as a boolean as unknown', () => {
    const verdicts = verdictsOf(
      `export default { parameters: { test: { restoreMocks: false } } };
export const A = { parameters: { test: true } };
export const B = { args: { g: fn().mockReturnValue(1) } };`,
    );

    assert.deepEqual(verdicts, ['unknown']);
  });

  const unreadablePreview: MuirMoiraStorybookResetSettings = {
    mockReset: 'unreadable',
    clearMocks: 'unreadable',
    restoreMocks: 'unreadable',
  };
  const previewRows: readonly (readonly [
    string,
    string,
    MuirMoiraStorybookResetSettings,
  ])[] = [
    [
      'reads a preview whose parameters spread an import as unreadable',
      `import { shared } from './shared';\nexport default { parameters: { ...shared } };\n`,
      unreadablePreview,
    ],
    [
      'reads the parameters export of a preview that exports another value first',
      `export const decorators = [];\nexport const parameters = { test: { restoreMocks: false } };\n`,
      { restoreMocks: false },
    ],
    [
      'reads the parameters a preview exports by an export specifier',
      `const parameters = { test: { restoreMocks: false } };\nexport { parameters };\n`,
      { restoreMocks: false },
    ],
    [
      'reads a preview made by a call other than definePreview() as unreadable',
      `export default withTheme({ parameters: { test: { restoreMocks: false } } });\n`,
      unreadablePreview,
    ],
    [
      'reads a preview made by new definePreview() as unreadable',
      `export default new definePreview({ parameters: { test: { restoreMocks: false } } });\n`,
      unreadablePreview,
    ],
    [
      'reads no settings from a preview that exports its parameters by an export type statement, which has no value at run time',
      `const parameters = { test: { restoreMocks: false } };\nexport type { parameters };\n`,
      {},
    ],
    [
      'reads no settings from a preview that exports its parameters by a type export specifier',
      `const parameters = { test: { restoreMocks: false } };\nexport { type parameters };\n`,
      {},
    ],
    [
      'reads no settings from a preview that declares its parameters export without a value',
      `export declare const parameters: { test: { restoreMocks: false } };\n`,
      {},
    ],
  ];

  muirTestEach(previewRows)('%s', (_title, source, expected) => {
    const settings = muirMoiraStorybookReadPreviewTest(
      muirMoiraStorybookParseProgram(source, 'preview.ts'),
    );

    assert.deepEqual(settings, expected);
  });
});

describe('classifyStubs', () => {
  const recordedPreviews: readonly (keyof typeof previews)[] = [
    'default',
    'clear',
    'off',
    'reset',
  ];
  const recordedRows = Object.keys(
    muirMoiraStorybookIsRecord(outcomes) ? outcomes : {},
  ).flatMap((file) =>
    recordedPreviews.map(
      (preview): readonly [string, keyof typeof previews] => [file, preview],
    ),
  );
  const rows: readonly (readonly [string, keyof typeof previews])[] = [
    ...recordedRows,
    ['F01AllDefault', 'definePreview off'],
    ['F01AllDefault', 'named parameters off'],
    ['F01AllDefault', 'named decorators only'],
    ['F01AllDefault.factories', 'default'],
    ['F02MetaOff.factories', 'default'],
  ];

  it('checks the 348 recorded outcomes that a definite prediction covers', () => {
    const checked = recordedRows
      .flatMap(([file, preview]) => predictions(storiesOf(file, preview)))
      .filter(
        ([, , prediction]) =>
          prediction === 'passed' || prediction === 'failed',
      );

    assert.equal(checked.length, 348);
  });

  muirTestEach(rows)(
    'predicts the recorded story outcomes of %s under the %s preview',
    (file, preview) => {
      const [recordedFile = file] = file.split('.');
      const stories = storiesOf(file, preview);
      const predicted = predictions(stories);
      const expected = predicted.map(([seed, name, prediction]) => [
        seed,
        name,
        prediction === 'either'
          ? prediction
          : unreadableFiles.includes(file)
            ? 'unknown'
            : recorded(recordedFile, previews[preview].recorded, seed, name),
      ]);

      const definitionOrder = recorded(
        recordedFile,
        previews[preview].recorded,
        'none',
      );

      assert.deepEqual(
        stories.map((story) => story.name),
        muirMoiraStorybookIsRecord(definitionOrder)
          ? Object.keys(definitionOrder)
          : [],
      );
      assert.deepEqual(predicted, expected);
    },
  );
});
