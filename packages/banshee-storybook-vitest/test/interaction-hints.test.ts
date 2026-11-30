// The hints name a mutator only when every mutant of it placed on the line survived, so every case runs the real
// instrumenter with the real test mutators.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { muirTestEach } from '@muirjs/madrox-node-test';
import {
  muirMoiraStorybookCsfShapes,
  muirMoiraStorybookInteractionsOf,
  muirMoiraStorybookParseProgram,
} from '@muirjs/moira-storybook';
import { muirProteusStorybookTestMutators } from '@muirjs/proteus-storybook-test';
import { muirInstrument } from '@muirjs/test-util-ignorer-packages';
import type { schema } from '@stryker-mutator/api/core';

import {
  muirBansheeStorybookVitestInteractionHints,
  muirBansheeStorybookVitestInteractionMutatorNames,
  type MuirBansheeStorybookVitestReportFiles,
  muirBansheeStorybookVitestSkippedOnRangeError,
} from '../src/interaction-hints.ts';
import { muirBansheeStorybookVitestShapesOf } from '../src/interaction-shapes.ts';
import { interactionHintCases } from './interaction-hint-cases.ts';
import {
  inPlay,
  type InteractionHintCase,
  survives,
  type Survivor,
} from './support/interaction-hint-case.ts';

// The Storybook projects of @muirjs/moira-storybook's tests; the test and mutate-src targets list them as inputs.
const fixtures = fileURLToPath(
  new URL('../../moira-storybook/test/fixtures/', import.meta.url),
);
const file = 'src/Form.stories.tsx';

/** A report of `source` in which the `listed` mutants have `status`, the others are Killed, or Ignored when Stryker ignores them; a listed mutant the test mutators do not place throws. */
async function reportOf(
  source: string,
  listed: readonly Survivor[],
  status: schema.MutantStatus = 'Survived',
): Promise<MuirBansheeStorybookVitestReportFiles> {
  const { mutants } = await muirInstrument(
    join(fixtures, 'no-main', file),
    source,
    [],
  );
  const unplaced = listed.filter(
    (survivor) =>
      !mutants.some(({ mutatorName, location }) =>
        survives([survivor], mutatorName, location.start),
      ),
  );

  if (unplaced.length > 0) {
    throw new Error(
      `no mutant is placed at the listed ${JSON.stringify(unplaced)}`,
    );
  }

  return {
    [file]: {
      source,
      mutants: mutants.map(({ mutatorName, location, ignoreReason }) => ({
        mutatorName,
        location,
        status: statusOf(ignoreReason, mutatorName, location.start),
      })),
    },
  };

  function statusOf(
    ignoreReason: string | undefined,
    mutatorName: string,
    start: schema.Position,
  ): schema.MutantStatus {
    if (ignoreReason !== undefined) {
      return 'Ignored';
    }

    return survives(listed, mutatorName, start) ? status : 'Killed';
  }
}

const [negativeOnly] = interactionHintCases;
const endsAtNextInteraction = interactionHintCases.find(
  ({ id }) => id === 'ends-at-next-interaction',
);

function failOnWarning(message: string): never {
  throw new Error(`unexpected warning: ${message}`);
}

await muirProteusStorybookTestMutators({
  experimental: {
    MuirProteusStorybookTestInteractionRepeat: true,
    MuirProteusStorybookTestAssertionBefore: true,
    MuirProteusStorybookTestInteractionTarget: true,
  },
});

describe('interactionHints', () => {
  // A row leads with the id and the title, as `%s` prints them whole where `$title` would cut it short.
  muirTestEach(
    interactionHintCases.map(
      (hintCase): readonly [string, string, InteractionHintCase] => [
        hintCase.id,
        hintCase.title,
        hintCase,
      ],
    ),
  )('%s: %s', async (_id, _title, { source, survived, expect }) => {
    const report = await reportOf(source, survived);

    assert.deepEqual(
      muirBansheeStorybookVitestInteractionHints(report, failOnWarning).map(
        ({ line, shape, mutatorNames }) => [line, shape, mutatorNames],
      ),
      expect,
    );
  });

  describe('a pasted comment', () => {
    interactionHintCases.forEach(({ id, source, survived, expect }) => {
      expect.forEach(([line, shape, names]) => {
        it(`${id}: the comment for line ${line} ignores exactly the survivors the case names there, with its reason`, async () => {
          const hint = muirBansheeStorybookVitestInteractionHints(
            await reportOf(source, survived),
            failOnWarning,
          ).find(
            (candidate) => candidate.line === line && candidate.shape === shape,
          );

          assert.ok(hint);

          const lines = source.split('\n');
          const indent = /^\s*/.exec(lines[line - 1] ?? '')?.[0] ?? '';
          const commented = [
            ...lines.slice(0, line - 1),
            `${indent}${hint.comment}`,
            ...lines.slice(line - 1),
          ].join('\n');
          const reason = hint.comment.slice(hint.comment.indexOf(': ') + 2);
          const { mutants: before } = await muirInstrument(
            join(fixtures, 'no-main', file),
            source,
            [],
          );
          const { mutants: after } = await muirInstrument(
            join(fixtures, 'no-main', file),
            commented,
            [],
          );

          const named = before
            .filter(
              ({ mutatorName, line: at, location, ignoreReason }) =>
                at === line &&
                ignoreReason === undefined &&
                names.includes(mutatorName) &&
                survives(survived, mutatorName, location.start),
            )
            .map(({ mutatorName, line: at }) => [mutatorName, at]);

          assert.notDeepEqual(named, []);
          assert.deepEqual(
            after
              .filter(({ ignoreReason }) => ignoreReason === reason)
              .map(({ mutatorName, line: at }) => [
                mutatorName,
                at > line ? at - 1 : at,
              ]),
            named,
          );
        });
      });
    });
  });

  it('finds at most one shape at each interaction of every case', () => {
    const overlaps = interactionHintCases.flatMap(({ id, source }) => {
      const program = muirMoiraStorybookParseProgram(source, file);
      const interactions = muirMoiraStorybookInteractionsOf(
        program,
        muirMoiraStorybookCsfShapes(program),
      );

      return interactions.all.flatMap((interaction, index) => {
        const shapes = muirBansheeStorybookVitestShapesOf(
          interaction,
          interactions,
        );

        return shapes.length > 1
          ? [`${id} interaction ${index} ${shapes.join(', ')}`]
          : [];
      });
    });

    assert.deepEqual(overlaps, []);
  });

  it('makes at least one mutant of each interaction mutator name, so the list matches the test mutators', async () => {
    const { mutants } = await muirInstrument(
      join(fixtures, 'no-main', file),
      inPlay(
        "await userEvent.click(canvas.getByRole('button', { name: 'Open' }));",
        'await expect(args.onOpen).toHaveBeenCalled();',
        "await userEvent.click(canvas.getByRole('button', { name: 'Save' }));",
      ),
      [],
    );

    assert.deepEqual(
      muirBansheeStorybookVitestInteractionMutatorNames.filter(
        (name) => !mutants.some(({ mutatorName }) => mutatorName === name),
      ),
      [],
    );
  });

  it('gives no hint for a NoCoverage mutant, which no test runs', async () => {
    assert.ok(negativeOnly);

    const report = await reportOf(
      negativeOnly.source,
      negativeOnly.survived,
      'NoCoverage',
    );

    assert.deepEqual(
      muirBansheeStorybookVitestInteractionHints(report, failOnWarning),
      [],
    );
  });

  it('warns once and gives no hint for a file that Babel cannot parse', async () => {
    assert.ok(negativeOnly);

    const { [file]: parsed } = await reportOf(
      negativeOnly.source,
      negativeOnly.survived,
    );
    const warnings: string[] = [];

    assert.ok(parsed);
    assert.deepEqual(
      muirBansheeStorybookVitestInteractionHints(
        { [file]: { ...parsed, source: 'export const = ;' } },
        (message) => warnings.push(message),
      ),
      [],
    );
    assert.equal(warnings.length, 1, warnings.join('\n'));
    assert.match(
      warnings[0] ?? '',
      /^@muirjs\/banshee-storybook-vitest: Babel could not parse src\/Form\.stories\.tsx, so muir-banshee-storybook-vitest gave no interaction hints for it: /,
    );
  });

  it("warns once for a file whose interactions overflow the stack, gives it no hint, and still gives the other files' hints", async () => {
    assert.ok(negativeOnly);

    const { [file]: placed } = await reportOf(
      negativeOnly.source,
      negativeOnly.survived,
    );
    const warnings: string[] = [];

    assert.ok(placed);
    assert.deepEqual(
      muirBansheeStorybookVitestInteractionHints(
        {
          'src/Deep.stories.tsx': {
            ...placed,
            source: inPlay(
              "await userEvent.click(canvas.getByRole('button'));",
              `x${'.a'.repeat(20_000)} = 1;`,
            ),
          },
          [file]: placed,
        },
        (message) => warnings.push(message),
      ).map(({ line, shape, mutatorNames }) => [line, shape, mutatorNames]),
      negativeOnly.expect,
    );
    assert.equal(warnings.length, 1, warnings.join('\n'));
    assert.match(
      warnings[0] ?? '',
      /^@muirjs\/banshee-storybook-vitest: muir-banshee-storybook-vitest could not read the interactions of src\/Deep\.stories\.tsx, so it gave no interaction hints for it: Maximum call stack size exceeded$/,
    );
  });

  it('lets an error other than a RangeError from a file read through, so a reader bug fails the report', () => {
    const bug = new TypeError(
      "Cannot read properties of undefined (reading 'x')",
    );

    assert.throws(
      () => {
        muirBansheeStorybookVitestSkippedOnRangeError(() => {
          throw bug;
        }, failOnWarning);
      },
      (error) => error === bug,
    );
  });

  it('warns with its file and position about a survivor that lies in no interaction, and gives it no hint', async () => {
    assert.ok(negativeOnly);

    const { [file]: placed } = await reportOf(negativeOnly.source, [
      ['MuirProteusStorybookTestInteraction', 5],
    ]);
    const warnings: string[] = [];

    assert.ok(placed);
    assert.deepEqual(
      muirBansheeStorybookVitestInteractionHints(
        {
          [file]: {
            ...placed,
            mutants: placed.mutants.map((mutant) =>
              mutant.status === 'Survived'
                ? {
                    ...mutant,
                    location: {
                      start: { line: 1, column: 1 },
                      end: { line: 1, column: 2 },
                    },
                  }
                : mutant,
            ),
          },
        },
        (message) => warnings.push(message),
      ),
      [],
    );
    assert.deepEqual(warnings, [
      '@muirjs/banshee-storybook-vitest: src/Form.stories.tsx:1:1 has a surviving interaction mutant outside every interaction, so muir-banshee-storybook-vitest gave it no interaction hint',
    ]);
  });

  it('gives a hint for a survivor whose interaction has no MuirProteusStorybookTestInteraction mutant, as a column range that cuts the interaction leaves out', async () => {
    assert.ok(negativeOnly);

    const { [file]: placed } = await reportOf(negativeOnly.source, [
      ['MuirProteusStorybookTestClickFocus', 5],
      ['MuirProteusStorybookTestInteractionRepeat', 5],
    ]);

    assert.ok(placed);
    assert.deepEqual(
      muirBansheeStorybookVitestInteractionHints(
        {
          [file]: {
            ...placed,
            mutants: placed.mutants.filter(
              ({ mutatorName }) =>
                mutatorName !== 'MuirProteusStorybookTestInteraction',
            ),
          },
        },
        failOnWarning,
      ).map(({ line, shape, mutatorNames }) => [line, shape, mutatorNames]),
      [
        [
          5,
          'negative-only',
          [
            'MuirProteusStorybookTestClickFocus',
            'MuirProteusStorybookTestInteractionRepeat',
          ],
        ],
      ],
    );
  });

  it('gives hints in a file that a line-range mutate pattern names, read up to an interaction outside the range', async () => {
    assert.ok(endsAtNextInteraction);

    const { [file]: placed } = await reportOf(
      endsAtNextInteraction.source,
      endsAtNextInteraction.survived,
    );

    assert.ok(placed);
    assert.deepEqual(
      muirBansheeStorybookVitestInteractionHints(
        {
          [file]: {
            ...placed,
            mutants: placed.mutants.filter(
              ({ location }) => location.end.line <= 6,
            ),
          },
        },
        failOnWarning,
      ).map(({ line, shape, mutatorNames }) => [line, shape, mutatorNames]),
      endsAtNextInteraction.expect,
    );
  });

  it('reads no file without a surviving interaction mutant', async () => {
    assert.ok(negativeOnly);

    const { [file]: killed } = await reportOf(negativeOnly.source, []);

    assert.ok(killed);
    assert.deepEqual(
      muirBansheeStorybookVitestInteractionHints(
        { [file]: { ...killed, source: 'export const = ;' } },
        failOnWarning,
      ),
      [],
    );
  });
});
