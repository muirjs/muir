import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe } from 'node:test';
import { fileURLToPath } from 'node:url';

import { muirTestEach } from '@muirjs/madrox-node-test';
import { muirMoiraStorybookIsRecord } from '@muirjs/moira-storybook';
import { muirInstrument } from '@muirjs/test-util-ignorer-packages';
import { loadCsf, vitestTransform } from 'storybook/internal/csf-tools';

import { muirShadowcatStorybookCsfIgnorer } from '../src/csf-ignorer.ts';

const root = fileURLToPath(new URL('fixtures/csf-oracle/', import.meta.url));
// A Storybook project of @muirjs/moira-storybook's tests; the test and mutate-src targets list them as inputs.
const noMain = fileURLToPath(
  new URL('../../moira-storybook/test/fixtures/no-main/', import.meta.url),
);
const configDir = `${noMain}.storybook`;
const fileName = `${noMain}src/Button.stories.tsx`;
const fixtures = [
  ...parseFixtures(JSON.parse(readFileSync(`${root}fixtures.json`, 'utf8'))),
  {
    name: 'own: template bind with a template that has mutants',
    code: "export default { title: 'foo/bar' };\nconst Template = (args) => <B {...args} />;\nexport const A = Template.bind({});\nA.args = { x: 1 };\n",
  },
];

function parseFixtures(
  value: unknown,
): readonly { readonly name: string; readonly code: string }[] {
  const list = muirMoiraStorybookIsRecord(value)
    ? value['fixtures']
    : undefined;

  if (!Array.isArray(list)) {
    throw new Error('fixtures.json has no fixtures list');
  }

  return list.map((fixture: unknown) => {
    const name = muirMoiraStorybookIsRecord(fixture)
      ? fixture['name']
      : undefined;
    const code = muirMoiraStorybookIsRecord(fixture)
      ? fixture['code']
      : undefined;

    if (typeof name !== 'string' || typeof code !== 'string') {
      throw new Error('fixtures.json holds a fixture without name or code');
    }

    return { name, code };
  });
}

function withoutPosition(error: unknown): string {
  return `throws ${String(error instanceof Error ? error.message : error).replaceAll(/\(line \d+, col \d+\)/g, '')}`;
}

function indexInputs(code: string): unknown {
  try {
    return loadCsf(code, {
      fileName,
      makeTitle: (title: string | undefined) => title ?? 'Default Title',
    }).parse().indexInputs;
  } catch (error) {
    return withoutPosition(error);
  }
}

async function storyTests(code: string): Promise<unknown> {
  try {
    const result = await vitestTransform({
      code,
      fileName,
      configDir,
      stories: [{ directory: '../src', files: '**/*.stories.tsx' }],
      tagsFilter: { include: ['test'], exclude: [], skip: [] },
      previewLevelTags: [],
    });
    const text = typeof result === 'string' ? result : result.code;

    return text.match(
      /_(test|describe)\("[^"]*"|(storyId|exportName): "[^"]*"|_describe\.skip/g,
    );
  } catch (error) {
    return withoutPosition(error);
  }
}

describe('muir-shadowcat-storybook-csf oracle: Storybook reads an instrumented story file as it reads the original', () => {
  const ignorer = muirShadowcatStorybookCsfIgnorer(
    {
      muirShadowcatStorybook: { configDir },
      muirShadowcatStorybookCsf: { play: 'ignore' },
    },
    { info: () => undefined, warn: () => undefined },
  );

  // A row leads with the name, as `%s` prints it whole where `$name` would cut it short.
  muirTestEach(
    fixtures.map(({ name, code }): readonly [string, string] => [name, code]),
  )('%s', async (_name, code) => {
    const instrumented = (await muirInstrument(fileName, code, [ignorer])).code;

    assert.deepEqual(
      {
        index: indexInputs(instrumented),
        tests: await storyTests(instrumented),
      },
      { index: indexInputs(code), tests: await storyTests(code) },
    );
  });
});
