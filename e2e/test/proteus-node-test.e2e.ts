import assert from 'node:assert/strict';
import { it } from 'node:test';

import { muirFixture, muirLeftover, muirMutants } from '../src/fixture.ts';

// The README's test-code configuration as written, with appendPlugins.
const run = await (await muirFixture('proteus-node-test')).stryker();
const mutants = muirMutants(run, 'test/id.test.js');
const reached = 'throw new Error("Stryker: assertion reached"); }';

/** The mutants that start on one of `lines` of the test file. */
function on(...lines: readonly number[]): string[] {
  return mutants.filter((mutant) =>
    lines.some((line) => mutant.startsWith(`${line}:`)),
  );
}

it('places only the Muir mutators in a test file', () => {
  assert.deepEqual(
    mutants.filter((mutant) => !/^\S+ MuirProteusNodeTest/.test(mutant)),
    [],
  );
});

it('kills an assertion made to fail', () => {
  assert.deepEqual(on(7), [
    `7:3 MuirProteusNodeTestAssertCall { assert.equal(parseId('7'), 7); ${reached} Killed`,
  ]);
});

it('makes the code that assert.throws and assert.rejects check throw an unrelated error, which the validator kills', () => {
  assert.deepEqual(on(11, 15), [
    `11:3 MuirProteusNodeTestAssertCall { assert.throws(() => parseId(''), /empty id/); ${reached} Killed`,
    '11:17 MuirProteusNodeTestAssertValidator () => { throw new Error("Stryker"); } Killed',
    `15:3 MuirProteusNodeTestAssertCall { await assert.rejects(() => loadId(''), /empty id/); ${reached} Killed`,
    '15:24 MuirProteusNodeTestAssertValidator Promise.reject(new Error("Stryker")) Killed',
  ]);
});

it('empties the try block of a catch that asserts, which survives as the test passes once nothing throws', () => {
  assert.deepEqual(on(20, 23), [
    '20:7 MuirProteusNodeTestCatchAssert {} Survived',
    `23:5 MuirProteusNodeTestAssertCall { assert.match(error.message, /empty id/); ${reached} Killed`,
  ]);
});

it('reports a check that never runs as not covered', () => {
  assert.deepEqual(on(28), [
    `28:3 MuirProteusNodeTestAssertCall { assert.equal(parseId(' 7 '), 7); ${reached} NoCoverage`,
  ]);
});

it('ignores the mutant of an assertion whose disable comment names the mutator', () => {
  assert.deepEqual(on(33), [
    '33:3 MuirProteusNodeTestAssertCall { // Stryker disable next-line MuirProteusNodeTestAssertCall: the e2e run ' +
      `shows a disable comment by name assert.equal(parseId('-1'), -1); ${reached} Ignored`,
  ]);
});

it('leaves nothing in its temporary directory', () => {
  assert.deepEqual(muirLeftover(run), []);
});
