// Each case must give exactly the JSX mutants it lists, through the real instrumenter with the real install
// (support/installed.ts). The install and the instrumentation run once, in the first case, and every case awaits
// them, so that an error there fails every case instead of the file.
import assert from 'node:assert/strict';
import { join } from 'node:path';

import { muirTestEach } from '@muirjs/madrox-node-test';
import { muirLoaded } from '@muirjs/test-util-mutator-packages';

import { muirProteusReactResolveFromCore } from '../src/install.ts';
import { cases, type Case } from './cases.ts';
import { defined } from './support/defined.ts';
import {
  instrumentFully,
  type InstrumentResult,
} from './support/instrument-result.ts';
import { installInto, ours } from './support/installed.ts';

function source(testCase: Case): string {
  if (testCase.whole) {
    return testCase.jsx;
  }

  return `${testCase.setup ?? ''}\nexport function Case(props: any) {\n  return (${testCase.jsx});\n}\n`;
}

function normalize(code: string): string {
  return code.replace(/\s+/g, ' ').trim();
}

const files = cases.map((testCase) => ({
  name: join(import.meta.dirname, 'out', `${testCase.id}.tsx`),
  content: source(testCase),
}));
async function instrumentAll(): Promise<InstrumentResult> {
  const instrumenter = await installInto(
    await muirProteusReactResolveFromCore(),
  );

  return instrumentFully(instrumenter, files);
}

// Instrumented while the file loads, outside every case, so Stryker runs every case for a mutant it reaches, and an
// error it throws fails every case.
const loadedResult = await muirLoaded(instrumentAll());

// The name goes in as a value: a $title path would cut a title past 40 characters.
muirTestEach(
  cases.map((testCase, index) => [
    `${testCase.id}: ${testCase.title}`,
    testCase,
    index,
  ]),
)('%s', (_name, testCase, index) => {
  const file = defined(files[index]).name;
  const result = loadedResult();
  const actual = result.mutants
    .filter(
      ({ fileName, mutatorName }) => fileName === file && ours.has(mutatorName),
    )
    .map(
      ({ mutatorName, replacement }) =>
        `${mutatorName} ${normalize(replacement)}`,
    )
    .sort();
  const expected = testCase.expect
    .map(([mutator, replacement]) => `${mutator} ${normalize(replacement)}`)
    .sort();

  assert.deepEqual(actual, expected, `origin ${testCase.origin}`);

  // A case without an instrumented text checks only its mutants: every file includes ''.
  const { content } = defined(result.files[index]);

  assert.ok(content.includes(testCase.instrumented ?? ''), content);
});
