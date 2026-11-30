import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { muirTestEach } from '@muirjs/madrox-node-test';
import { muirMoiraMutatorsBuiltInNames } from '@muirjs/moira-mutators';

import { strykerPlugins } from '../src/index.ts';
import { muirProteusPlaywrightResolveFromCore } from '../src/install.ts';
import { muirProteusPlaywrightSerializedIgnorer } from '../src/serialized-ignorer.ts';
import { ignorerOutcomes } from './support/ignorer-outcomes.ts';

const reasonFor = (method: string) =>
  `muir-proteus-playwright-serialized: Playwright's ${method} runs this function's source text where Stryker's per-file functions do not exist`;

// A code without mutants gives the empty set, which no expected set of one outcome equals.
const outcomes = async (code: string): Promise<ReadonlySet<string>> =>
  new Set(await ignorerOutcomes(muirProteusPlaywrightSerializedIgnorer, code));

describe('muir-proteus-playwright-serialized', () => {
  it('ignores every mutant of an arrow function passed to evaluate, with a reason naming evaluate', async () => {
    assert.deepEqual(
      await outcomes(
        "export const title = page.evaluate(() => document.title === 'a' ? 1 : 2);",
      ),
      new Set([reasonFor('evaluate')]),
    );
  });

  muirTestEach([
    { method: 'evaluateHandle', call: 'page.evaluateHandle(' },
    { method: 'evaluateAll', call: 'list.evaluateAll(' },
    { method: '$eval', call: 'frame.$eval(heading, ' },
    { method: '$$eval', call: 'page.$$eval(items, ' },
    { method: 'addInitScript', call: 'context.addInitScript(' },
    { method: 'waitForFunction', call: 'page.waitForFunction(' },
  ])(
    'ignores every mutant of a function passed to $method, with a reason naming $method',
    async ({ method, call }) => {
      assert.deepEqual(
        await outcomes(
          `export const title = ${call}() => document.title === 'a' ? 1 : 2);`,
        ),
        new Set([reasonFor(method)]),
      );
    },
  );

  it('ignores every mutant of a function expression passed to evaluate', async () => {
    assert.deepEqual(
      await outcomes(
        "export const title = page.evaluate(function () { return document.title === 'a' ? 1 : 2; });",
      ),
      new Set([reasonFor('evaluate')]),
    );
  });

  it('keeps the mutants of a function passed to evaluate by variable', async () => {
    assert.deepEqual(
      await outcomes(
        "const title = () => document.title === 'a' ? 1 : 2;\npage.evaluate(title);",
      ),
      new Set(['placed']),
    );
  });

  it('keeps the mutants of an argument to evaluate that is not a function', async () => {
    assert.deepEqual(
      await outcomes(
        "export const title = page.evaluate(read, on === 'a' ? 1 : 2);",
      ),
      new Set(['placed']),
    );
  });

  it('keeps the mutants of a function passed to a method that does not serialize it', async () => {
    assert.deepEqual(
      await outcomes(
        "export const routed = page.route('**', () => document.title === 'a' ? 1 : 2);",
      ),
      new Set(['placed']),
    );
  });

  it('keeps the mutants of a function passed to a computed member, even one read through a variable named evaluate', async () => {
    assert.deepEqual(
      await outcomes(
        "export const title = page[evaluate](() => document.title === 'a' ? 1 : 2);",
      ),
      new Set(['placed']),
    );
  });

  it('keeps the mutants of a function passed to a plain call named evaluate', async () => {
    assert.deepEqual(
      await outcomes(
        "export const title = evaluate(() => document.title === 'a' ? 1 : 2);",
      ),
      new Set(['placed']),
    );
  });

  it("gives a function nested in an ignored callback the callback's reason, because Stryker asks no ignorer about nodes inside an ignored one", async () => {
    assert.deepEqual(
      await outcomes(
        "export const title = page.evaluate(() => [1].map((n) => frame.waitForFunction(() => n === 1 ? 'a' : 'b')));",
      ),
      new Set([reasonFor('evaluate')]),
    );
  });
});

describe('strykerPlugins', () => {
  it('declares the ignorer as the Ignore plugin muir-proteus-playwright-serialized', () => {
    assert.deepEqual(strykerPlugins, [
      {
        kind: 'Ignore',
        name: 'muir-proteus-playwright-serialized',
        value: muirProteusPlaywrightSerializedIgnorer,
      },
    ]);
  });

  it("leaves Stryker's mutators as they are when the package is imported for its plugins", async () => {
    const { allMutators } = await muirProteusPlaywrightResolveFromCore();

    assert.deepEqual(
      allMutators.map(({ name }) => name).sort(),
      [...muirMoiraMutatorsBuiltInNames].sort(),
    );
  });
});
