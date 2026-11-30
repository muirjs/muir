// node --test runs each test file in its own process, so no other file has wrapped the placer before.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, join } from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';

import { muirTestEach } from '@muirjs/madrox-node-test';
import { muirLoaded } from '@muirjs/test-util-mutator-packages';

import {
  muirProteusReactResolveFromCore,
  type MuirProteusReactInstrumenter,
  type MuirMoiraMutatorsSourceFile,
} from '../src/install.ts';
import { defined } from './support/defined.ts';
import { exportedFunction } from './support/exports.ts';
import {
  instrumentFully,
  type InstrumentedMutant,
  type InstrumentResult,
} from './support/instrument-result.ts';
import { installInto, mutatorNames, ours } from './support/installed.ts';

const root = join(import.meta.dirname, '..', '..', '..');
const corpus: readonly MuirMoiraMutatorsSourceFile[] = [
  join(root, 'spikes', 'design-opus', 'sample.tsx'),
  join(root, 'apps', 'demo-app', 'src', 'app', 'app.tsx'),
  join(root, 'apps', 'demo-app', 'src', 'app', 'price-tag.tsx'),
  join(import.meta.dirname, 'corpus', 'App.tsx'),
  join(import.meta.dirname, 'corpus', 'vue-tsx-sample.vue'),
].map((name) => ({ name, content: readFileSync(name, 'utf8') }));

interface Placement {
  readonly instrumenter: MuirProteusReactInstrumenter;
  /** The `type` of the node Babel parses `code` to as TSX; parsing throws on code that is no TSX. */
  readonly parsedType: (code: string) => unknown;
  readonly stock: readonly InstrumentResult[];
  readonly excluded: readonly InstrumentResult[];
  readonly oneLeftOn: readonly InstrumentResult[];
  readonly on: readonly InstrumentResult[];
}

const masked = (code: string): string =>
  code.replace(/(stryMutAct_9fa48|stryCov_9fa48)\([^)]*\)/g, '$1(#)');
const builtIns = (mutants: readonly InstrumentedMutant[]): string[] =>
  mutants
    .filter(({ mutatorName }) => !ours.has(mutatorName))
    .map(
      ({ location: { start }, mutatorName, replacement }) =>
        `${start.line}:${start.column} ${mutatorName} ${replacement}`,
    )
    .sort();

const firstContent = (result: InstrumentResult | undefined): string =>
  defined(defined(result).files[0]).content;

function instrumentEach(
  instrumenter: MuirProteusReactInstrumenter,
  excludedMutations: readonly string[],
): Promise<InstrumentResult[]> {
  return Promise.all(
    corpus.map(async (file) =>
      instrumentFully(instrumenter, [file], excludedMutations),
    ),
  );
}

// The corpus runs once, before and after the install, and every test awaits that one run, so an error there fails
// every test instead of the file.
async function placeCorpus(): Promise<Placement> {
  const instrumenter = await muirProteusReactResolveFromCore();
  const babelParse = exportedFunction(
    await import(
      pathToFileURL(
        createRequire(join(instrumenter.dir, 'package.json')).resolve(
          '@babel/parser',
        ),
      ).href
    ),
    'parse',
  );
  const parsedType = (code: string): unknown =>
    Reflect.get(
      Object(
        Reflect.apply(babelParse, undefined, [
          code,
          { sourceType: 'module', plugins: ['typescript', 'jsx'] },
        ]),
      ),
      'type',
    );
  const stock = await instrumentEach(instrumenter, []);
  await installInto(instrumenter);
  const excluded = await instrumentEach(instrumenter, mutatorNames);
  const oneLeftOn = await instrumentEach(
    instrumenter,
    mutatorNames.filter((name) => name !== 'MuirProteusReactTextLiteral'),
  );
  const on = await instrumentEach(instrumenter, []);

  return { instrumenter, parsedType, stock, excluded, oneLeftOn, on };
}

// Placed while the file loads, outside every test, so Stryker runs every test for a mutant it reaches, and an error it
// throws fails every test.
const loadedPlacement = await muirLoaded(placeCorpus());
const placed = (): Promise<Placement> => Promise.resolve(loadedPlacement());

describe('the JSX placement, with every JSX mutator excluded', () => {
  corpus.forEach(({ name }, index) => {
    const file = basename(name);

    it(`gives the stock output once mutant ids are masked, for ${file}`, async () => {
      const { excluded, stock } = await placed();

      assert.equal(
        masked(firstContent(excluded[index])),
        masked(firstContent(stock[index])),
      );
    });

    it(`gives the stock list of built-in mutants (line:col mutator replacement), for ${file}`, async () => {
      const { excluded, stock } = await placed();

      assert.deepEqual(
        builtIns(defined(excluded[index]).mutants),
        builtIns(defined(stock[index]).mutants),
      );
    });
  });

  it('reports each excluded JSX mutant as Ignored', async () => {
    const { excluded } = await placed();
    const ui = excluded.flatMap(({ mutants }) =>
      mutants.filter(({ mutatorName }) => ours.has(mutatorName)),
    );

    assert.ok(ui.length > 0);
    assert.deepEqual(
      new Set(ui.map(({ status }) => status)),
      new Set(['Ignored']),
    );
  });

  it('shows a difference when one JSX mutator is left unexcluded (the negative control)', async () => {
    const { oneLeftOn, stock } = await placed();
    const differing = corpus.filter(
      (_file, index) =>
        masked(firstContent(oneLeftOn[index])) !==
        masked(firstContent(stock[index])),
    );

    assert.ok(differing.length > 0);
  });
});

describe('the JSX placement, with the JSX mutators on', () => {
  muirTestEach(
    corpus.flatMap(({ name }, index) =>
      name.endsWith('.tsx') ? [{ file: basename(name), index }] : [],
    ),
  )('instruments $file to TSX that Babel parses again', async ({ index }) => {
    const { on, parsedType } = await placed();

    assert.equal(parsedType(firstContent(on[index])), 'File');
  });

  it('gives the stock built-in mutants with the JSX mutators on, for each corpus file', async () => {
    const { on, stock } = await placed();

    assert.deepEqual(
      on.map(({ mutants }) => builtIns(mutants)),
      stock.map(({ mutants }) => builtIns(mutants)),
    );
  });

  it('places an attribute mutant inside the attribute value, a text mutant as null, and an element switch among JSX children in braces', async () => {
    const { instrumenter, parsedType } = await placed();
    const { files } = await instrumentFully(instrumenter, [
      {
        name: 'placement.tsx',
        content:
          'export const a = <div><img alt="Logo" /><p>Hello</p><button>Go</button></div>;\n',
      },
    ]);
    const code = defined(files[0]).content;

    assert.match(
      code,
      /<img alt=\{stryMutAct_9fa48\("\d+"\) \? "" : \(stryCov_9fa48\("\d+"\), "Logo"\)\} \/>/,
    );
    assert.match(
      code,
      /<p>\{stryMutAct_9fa48\("\d+"\) \? null : \(stryCov_9fa48\("\d+"\), "Hello"\)\}<\/p>/,
    );
    assert.match(
      code,
      /<\/p>\{stryMutAct_9fa48\("\d+"\) \? <span>Go<\/span> : \(stryCov_9fa48\("\d+"\), <button>/,
    );
    assert.equal(parsedType(code), 'File');
  });

  it('places an attribute, a text and an element switch on one <a href> at once', async () => {
    const { instrumenter, parsedType } = await placed();
    const { files, mutants } = await instrumentFully(instrumenter, [
      {
        name: 'link.tsx',
        content: 'export const a = <p><a href="/x">X</a></p>;\n',
      },
    ]);

    assert.deepEqual(mutants.map(({ mutatorName }) => mutatorName).sort(), [
      'MuirProteusReactElementRole',
      'MuirProteusReactTextLiteral',
      'MuirProteusReactUrlAttribute',
    ]);
    assert.equal(parsedType(defined(files[0]).content), 'File');
  });
});
