import type { MuirMoiraStorybookIndexedStory } from './csf.ts';
import { muirMoiraStorybookIsStringArray } from './is-record.ts';
import {
  muirMoiraStorybookField,
  muirMoiraStorybookList,
} from './node-field.ts';
import { muirMoiraStorybookInternalCsfTools } from './storybook-internals.ts';

/** The stories Storybook's CsfFile indexes; none when Storybook cannot read the file. */
export function muirMoiraStorybookStoryIndex(
  code: string,
  fileName: string,
): ReadonlyMap<string, MuirMoiraStorybookIndexedStory> {
  const inputs = muirMoiraStorybookList(indexInputs(code, fileName));

  return new Map(
    inputs.flatMap(
      (
        input,
      ): readonly (readonly [string, MuirMoiraStorybookIndexedStory])[] => {
        const exportName = muirMoiraStorybookField(input, 'exportName');
        const tags = muirMoiraStorybookField(input, 'tags');

        return muirMoiraStorybookField(input, 'subtype') === 'story' &&
          typeof exportName === 'string' &&
          muirMoiraStorybookIsStringArray(tags)
          ? [
              [
                exportName,
                {
                  tags,
                  tests: inputs
                    .filter(
                      (test) =>
                        muirMoiraStorybookField(test, 'subtype') === 'test' &&
                        muirMoiraStorybookField(test, 'exportName') ===
                          exportName,
                    )
                    .map((test) => muirMoiraStorybookField(test, 'name')),
                },
              ],
            ]
          : [];
      },
    ),
  );
}

function indexInputs(code: string, fileName: string): unknown {
  const { loadCsf } = muirMoiraStorybookInternalCsfTools();

  try {
    return loadCsf(code, {
      fileName,
      makeTitle: (title: string | undefined) => title ?? fileName,
    }).parse().indexInputs;
  } catch {
    return undefined;
  }
}
