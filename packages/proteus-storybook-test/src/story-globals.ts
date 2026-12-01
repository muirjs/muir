import {
  muirMoiraStorybookList,
  muirMoiraStorybookSitesOf,
  muirMoiraStorybookTraversedFileNameOf,
} from '@muirjs/moira-storybook';

import type { MuirProteusStorybookTestMutator } from './mutator.ts';
import { muirProteusStorybookTestPackageName } from './package-name.ts';
import {
  muirProteusStorybookTestPerFile,
  muirProteusStorybookTestReadStoryFileAt,
} from './story-file.ts';

const globalsSites = muirProteusStorybookTestPerFile(
  (program): ReadonlySet<unknown> =>
    new Set(
      muirMoiraStorybookSitesOf(
        muirMoiraStorybookList(program.node.body),
        'globals',
        muirMoiraStorybookTraversedFileNameOf(
          muirProteusStorybookTestPackageName,
          program,
        ),
      ).map(({ node }) => node),
    ),
  new Set<unknown>(),
);

export function muirProteusStorybookTestStoryGlobalsMutator(): MuirProteusStorybookTestMutator & {
  readonly name: 'MuirProteusStorybookTestStoryGlobals';
} {
  return {
    name: 'MuirProteusStorybookTestStoryGlobals',
    sample: `export default { title: 'Sample' };\nexport const Story = {\n  globals: { viewport: { value: 'mobile1' } },\n  play: async () => {},\n};\n`,
    *mutate(path, t) {
      muirProteusStorybookTestReadStoryFileAt(path, globalsSites);

      const { node } = path;

      if (node.type !== 'ObjectExpression' || !globalsSites(path).has(node)) {
        return;
      }

      yield* node.properties.map((removed) =>
        t.objectExpression(
          node.properties
            .filter((property) => property !== removed)
            .map((property) => t.cloneNode(property)),
        ),
      );
    },
  };
}
