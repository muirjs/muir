import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  muirMoiraStorybookSpyStubReason,
  muirMoiraStorybookUnrewrittenChainReason,
} from '@muirjs/moira-storybook';
import { muirInstrument } from '@muirjs/test-util-ignorer-packages';

import {
  muirShadowcatStorybookVitestPluginName,
  muirShadowcatStorybookVitestStubIgnorer,
} from '../src/stub-ignorer.ts';

// The Storybook projects of @muirjs/moira-storybook's tests; the test and mutate-src targets list them as inputs.
const fixtures = fileURLToPath(
  new URL('../../moira-storybook/test/fixtures/', import.meta.url),
);

function resetCase(name: string): string {
  return readFileSync(
    join(fixtures, 'reset-cases', `${name}.stories.tsx.txt`),
    'utf8',
  );
}

async function setup(
  fixture: string,
  fileName: string,
  content: string,
  options: object = {},
) {
  const ignorer = muirShadowcatStorybookVitestStubIgnorer(
    {
      ...options,
      muirShadowcatStorybook: {
        configDir: join(fixtures, fixture, '.storybook'),
      },
    },
    { info: () => undefined, warn: () => undefined },
  );
  const { mutants } = await muirInstrument(
    join(fixtures, fixture, 'src', fileName),
    content,
    [ignorer],
  );
  const lines = content.split('\n');

  return {
    reasonsOf: (text: string, occurrence = 0) => {
      const line =
        lines
          .map((source, index) => (source.includes(text) ? index + 1 : 0))
          .filter((index) => index > 0)[occurrence] ?? 0;

      return mutants
        .filter((mutant) => mutant.line === line && mutant.replacement === '""')
        .map((mutant) => mutant.ignoreReason);
    },
  };
}

describe('stubIgnorer', () => {
  it('gives the erased reason to a mutant inside a stub the reset erases', async () => {
    const { reasonsOf } = await setup(
      'no-main',
      'F01AllDefault.stories.tsx',
      resetCase('F01AllDefault'),
    );

    assert.deepEqual(reasonsOf("mockReturnValue('stubbed')"), [
      muirMoiraStorybookSpyStubReason(
        'erased',
        muirShadowcatStorybookVitestPluginName,
      ),
    ]);
  });

  it("leaves the spy call's arguments of an erased stub placed, as the story runs them after the mock reset", async () => {
    const { reasonsOf } = await setup(
      'no-main',
      'F01AllDefault.stories.tsx',
      resetCase('F01AllDefault').replaceAll(
        'fn().mockReturnValue(',
        "fn(() => 'own').mockReturnValue(",
      ),
    );

    assert.deepEqual(reasonsOf("mockReturnValue('stubbed')"), [
      undefined,
      muirMoiraStorybookSpyStubReason(
        'erased',
        muirShadowcatStorybookVitestPluginName,
      ),
    ]);
  });

  it('leaves the mutants outside the stub placed', async () => {
    const { reasonsOf } = await setup(
      'no-main',
      'F01AllDefault.stories.tsx',
      resetCase('F01AllDefault'),
    );

    assert.deepEqual(reasonsOf("toHaveTextContent('stubbed')"), [
      undefined,
      undefined,
    ]);
  });

  it('places a stub that only some orders erase, as Vitest runs the stories in the order they are defined', async () => {
    const { reasonsOf } = await setup(
      'no-main',
      'F04OffBeforeDefault.stories.tsx',
      resetCase('F04OffBeforeDefault'),
    );

    assert.deepEqual(reasonsOf("mockReturnValue('stubbed')"), [undefined]);
  });

  it("gives the order-dependent reason to a stub that only some orders erase when Stryker's Vitest config shuffles the tests", async () => {
    const { reasonsOf } = await setup(
      'no-main',
      'F04OffBeforeDefault.stories.tsx',
      resetCase('F04OffBeforeDefault'),
      {
        vitest: {
          configFile: join(fixtures, 'vitest-tags', 'vitest.shuffle.config.ts'),
        },
      },
    );

    assert.deepEqual(reasonsOf("mockReturnValue('stubbed')"), [
      muirMoiraStorybookSpyStubReason(
        'order-dependent',
        muirShadowcatStorybookVitestPluginName,
      ),
    ]);
  });

  it('gives the unknown reason to a stub in a file whose reset setting cannot be read', async () => {
    const { reasonsOf } = await setup(
      'no-main',
      'F11Imported.stories.tsx',
      resetCase('F11Imported'),
    );

    assert.deepEqual(reasonsOf("mockReturnValue('stubbed')"), [
      muirMoiraStorybookSpyStubReason(
        'unknown',
        muirShadowcatStorybookVitestPluginName,
      ),
    ]);
  });

  it('reads the reset setting from the preview in the config folder', async () => {
    const { reasonsOf } = await setup(
      'preview-off',
      'F01AllDefault.stories.tsx',
      resetCase('F01AllDefault'),
    );

    assert.deepEqual(reasonsOf("mockReturnValue('stubbed')"), [undefined]);
  });

  it('gives every stub of a chain the reset erases the erased reason', async () => {
    const { reasonsOf } = await setup(
      'no-main',
      'F01AllDefault.stories.tsx',
      resetCase('F01AllDefault').replace(
        "mockReturnValue('stubbed')",
        "mockReturnValue('first').mockReturnValue('second')",
      ),
    );

    assert.deepEqual(reasonsOf("mockReturnValue('first')"), [
      muirMoiraStorybookSpyStubReason(
        'erased',
        muirShadowcatStorybookVitestPluginName,
      ),
      muirMoiraStorybookSpyStubReason(
        'erased',
        muirShadowcatStorybookVitestPluginName,
      ),
    ]);
  });

  it('leaves a stub the reset keeps placed', async () => {
    const { reasonsOf } = await setup(
      'no-main',
      'F02MetaOff.stories.tsx',
      resetCase('F02MetaOff'),
    );

    assert.deepEqual(reasonsOf("mockReturnValue('stubbed')"), [undefined]);
  });

  describe('with the mock transformer in viteFinal', () => {
    it('leaves a stub the reset erases placed', async () => {
      const { reasonsOf } = await setup(
        'transformer',
        'Stub.stories.tsx',
        resetCase('F01AllDefault'),
      );

      assert.deepEqual(reasonsOf("mockReturnValue('stubbed')"), [undefined]);
    });

    it('leaves a later stub that starts its own chain placed', async () => {
      const { reasonsOf } = await setup(
        'transformer',
        'Stub.stories.tsx',
        resetCase('F01AllDefault'),
      );

      assert.deepEqual(reasonsOf("mockReturnValue('stubbed')", 1), [undefined]);
    });

    it('gives the once-not-rewritten reason to an erased *Once stub', async () => {
      const { reasonsOf } = await setup(
        'transformer',
        'Stub.stories.tsx',
        resetCase('F01AllDefault').replaceAll(
          'mockReturnValue(',
          'mockReturnValueOnce(',
        ),
      );

      assert.deepEqual(reasonsOf("mockReturnValueOnce('stubbed')"), [
        muirMoiraStorybookSpyStubReason(
          'once-not-rewritten',
          muirShadowcatStorybookVitestPluginName,
        ),
      ]);
    });

    it("gives the spy-arguments-not-rewritten reason to an erased stub's arguments on a spy call that takes arguments, and leaves the spy call's arguments placed", async () => {
      const { reasonsOf } = await setup(
        'transformer',
        'Stub.stories.tsx',
        resetCase('F01AllDefault').replaceAll(
          'fn().mockReturnValue(',
          "fn(() => 'own').mockReturnValue(",
        ),
      );

      assert.deepEqual(reasonsOf("mockReturnValue('stubbed')"), [
        undefined,
        muirMoiraStorybookSpyStubReason(
          'spy-arguments-not-rewritten',
          muirShadowcatStorybookVitestPluginName,
        ),
      ]);
    });

    it('leaves a *Once stub the reset keeps placed', async () => {
      const { reasonsOf } = await setup(
        'transformer',
        'Stub.stories.tsx',
        resetCase('F02MetaOff').replaceAll(
          'mockReturnValue(',
          'mockReturnValueOnce(',
        ),
      );

      assert.deepEqual(reasonsOf("mockReturnValueOnce('stubbed')"), [
        undefined,
      ]);
    });

    it('leaves the mutants of a rewritten first stub placed under a later stub of its chain', async () => {
      const { reasonsOf } = await setup(
        'transformer',
        'Stub.stories.tsx',
        resetCase('F01AllDefault').replace(
          "mockReturnValue('stubbed')",
          "mockReturnValue('first').mockReturnValue('second')",
        ),
      );

      assert.deepEqual(reasonsOf("mockReturnValue('first')"), [
        undefined,
        muirMoiraStorybookSpyStubReason(
          'chain-not-rewritten',
          muirShadowcatStorybookVitestPluginName,
        ),
      ]);
    });

    it('gives every stub of a chain that starts with a *Once stub the reason for the whole chain', async () => {
      const { reasonsOf } = await setup(
        'transformer',
        'Stub.stories.tsx',
        resetCase('F01AllDefault').replace(
          "mockReturnValue('stubbed')",
          "mockReturnValueOnce('first').mockReturnValue('second')",
        ),
      );

      assert.deepEqual(reasonsOf("mockReturnValueOnce('first')"), [
        muirMoiraStorybookUnrewrittenChainReason(
          muirShadowcatStorybookVitestPluginName,
        ),
        muirMoiraStorybookUnrewrittenChainReason(
          muirShadowcatStorybookVitestPluginName,
        ),
      ]);
    });

    it('gives only the arguments of a *Once stub its reason when the rewritten first stub of its chain is kept', async () => {
      const { reasonsOf } = await setup(
        'transformer',
        'Stub.stories.tsx',
        resetCase('F01AllDefault').replace(
          "mockReturnValue('stubbed')",
          "mockReturnValue('first').mockReturnValueOnce('second')",
        ),
      );

      assert.deepEqual(reasonsOf("mockReturnValue('first')"), [
        undefined,
        muirMoiraStorybookSpyStubReason(
          'once-not-rewritten',
          muirShadowcatStorybookVitestPluginName,
        ),
      ]);
    });

    it('gives every stub of a chain of *Once stubs the once-not-rewritten reason', async () => {
      const { reasonsOf } = await setup(
        'transformer',
        'Stub.stories.tsx',
        resetCase('F01AllDefault').replace(
          "mockReturnValue('stubbed')",
          "mockReturnValueOnce('first').mockReturnValueOnce('second')",
        ),
      );

      assert.deepEqual(reasonsOf("mockReturnValueOnce('first')"), [
        muirMoiraStorybookSpyStubReason(
          'once-not-rewritten',
          muirShadowcatStorybookVitestPluginName,
        ),
        muirMoiraStorybookSpyStubReason(
          'once-not-rewritten',
          muirShadowcatStorybookVitestPluginName,
        ),
      ]);
    });
  });

  it('leaves the mutants of an expression around the stub placed', async () => {
    const { reasonsOf } = await setup(
      'no-main',
      'F01AllDefault.stories.tsx',
      resetCase('F01AllDefault').replace(
        "mockReturnValue('stubbed')",
        "mockReturnValue('stubbed') ?? 'fallback'",
      ),
    );

    assert.deepEqual(reasonsOf("mockReturnValue('stubbed')"), [
      muirMoiraStorybookSpyStubReason(
        'erased',
        muirShadowcatStorybookVitestPluginName,
      ),
      undefined,
    ]);
  });

  it('leaves a file that is not a story file alone', async () => {
    const { reasonsOf } = await setup(
      'no-main',
      'F01AllDefault.tsx',
      resetCase('F01AllDefault'),
    );

    assert.deepEqual(reasonsOf("mockReturnValue('stubbed')"), [undefined]);
  });

  it('names its own package in an options error', async () => {
    const ignorer = muirShadowcatStorybookVitestStubIgnorer(
      { muirShadowcatStorybook: { configDir: 1 } },
      { info: () => undefined, warn: () => undefined },
    );

    await assert.rejects(
      muirInstrument(
        join(fixtures, 'no-main', 'src', 'A.stories.tsx'),
        'export const a = 1;',
        [ignorer],
      ),
      {
        message:
          '@muirjs/shadowcat-storybook-vitest: muirShadowcatStorybook.configDir must be a string, not 1',
      },
    );
  });

  it("counts the stories that the tag filter of Stryker's Vitest config tests", async () => {
    const content = [
      "import { fn } from 'storybook/test';",
      'export default { parameters: { test: { restoreMocks: false } } };',
      "export const A = { tags: ['flaky'], parameters: { test: { mockReset: true } } };",
      "export const B = { args: { g: fn().mockReturnValue('stubbed') } };",
    ].join('\n');
    const ignorer = muirShadowcatStorybookVitestStubIgnorer(
      {
        muirShadowcatStorybook: {
          configDir: join(fixtures, 'vitest-tags', '.storybook'),
        },
        vitest: {
          configFile: join(fixtures, 'vitest-tags', 'vitest.config.ts'),
        },
      },
      { info: () => undefined, warn: () => undefined },
    );

    const { mutants } = await muirInstrument(
      join(fixtures, 'vitest-tags', 'src', 'Button.stories.tsx'),
      content,
      [ignorer],
    );

    assert.deepEqual(
      mutants
        .filter((mutant) => mutant.line === 4 && mutant.replacement === '""')
        .map((mutant) => mutant.ignoreReason),
      [undefined],
    );
  });

  it('leaves the mutants of an expression that ends with the stub placed', async () => {
    const { reasonsOf } = await setup(
      'no-main',
      'F01AllDefault.stories.tsx',
      resetCase('F01AllDefault').replace(
        "fn().mockReturnValue('stubbed')",
        "'fallback' ?? fn().mockReturnValue('stubbed')",
      ),
    );

    assert.deepEqual(reasonsOf("mockReturnValue('stubbed')"), [
      undefined,
      muirMoiraStorybookSpyStubReason(
        'erased',
        muirShadowcatStorybookVitestPluginName,
      ),
    ]);
  });
});
