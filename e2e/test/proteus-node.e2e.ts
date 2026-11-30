import assert from 'node:assert/strict';
import { it } from 'node:test';

import {
  muirFixture,
  muirLeftover,
  muirMutants,
  type MuirStrykerRun,
} from '../src/fixture.ts';

const fixture = await muirFixture('proteus-node');
// The README's call that turns on one opt-in and one experimental mutator by name.
const byName = await fixture.stryker();
const everything = await fixture.stryker('stryker.extended.config.mjs');
const misplaced = await fixture.stryker('stryker.misplaced.config.mjs');

/** The Muir mutants and Stryker's call-statement removals, which take each other's place. */
function placed(run: MuirStrykerRun, file: string): string[] {
  return muirMutants(run, file).filter((line) =>
    /^\S+ (?:Muir\w+|CallExpression) /.test(line),
  );
}

/** The mutants of `first()` in `src/items.js`, whose assert statement has no disable comment. */
function isFirst(line: string): boolean {
  return line.startsWith('4:');
}

it('places and kills a MuirProteusNodeEventName mutant', () => {
  assert.deepEqual(placed(byName, 'src/collect.js'), [
    '6:15 MuirProteusNodeEventName "close" Killed',
  ]);
});

it('places and kills a MuirProteusNodeAwaitStatement mutant in place of the call removal', () => {
  assert.deepEqual(placed(byName, 'src/save.js'), [
    '2:3 CallExpression ; Killed',
    '3:3 MuirProteusNodeAwaitStatement ; Killed',
  ]);
});

it('places and kills a MuirProteusNodeReturnAwait mutant', () => {
  assert.deepEqual(placed(byName, 'src/load.js'), [
    '3:12 MuirProteusNodeReturnAwait read() Killed',
  ]);
});

it('reports the MuirProteusNodeExitCode mutant that sets the test file exit code to 1 as a RuntimeError', () => {
  assert.deepEqual(placed(byName, 'src/finish.js'), [
    '3:24 MuirProteusNodeExitCode 1 RuntimeError',
  ]);
});

it('turns on the opt-in and the experimental mutator named in the options, and no other', () => {
  assert.deepEqual(
    [
      ...placed(byName, 'src/items.js').filter(isFirst),
      ...placed(byName, 'src/body.js'),
      ...placed(byName, 'src/collect.js'),
    ],
    [
      '4:3 MuirProteusNodeAssertStatement ; Killed',
      '2:10 MuirProteusNodeByteLength body.length Killed',
      '11:5 CallExpression ; Killed',
      '16:3 CallExpression ; Killed',
      '6:15 MuirProteusNodeEventName "close" Killed',
    ],
  );
});

it('turns on every opt-in and experimental mutator with extended and experimental: true', () => {
  assert.deepEqual(
    [
      ...placed(everything, 'src/items.js').filter(isFirst),
      ...placed(everything, 'src/body.js'),
      ...placed(everything, 'src/collect.js'),
    ],
    [
      '4:3 MuirProteusNodeAssertStatement ; Killed',
      '2:10 MuirProteusNodeByteLength body.length Killed',
      '11:5 MuirProteusNodeCallbackError callback() Killed',
      '16:3 CallExpression ; Killed',
      '5:12 MuirProteusNodeListenerOnce once Killed',
      '6:15 MuirProteusNodeEventName "close" Killed',
    ],
  );
});

it('ignores the mutants a disable comment names and brings the CallExpression removal back', () => {
  assert.deepEqual(placed(byName, 'src/timers.js'), [
    '2:20 MuirProteusNodeTimerDelay 50 + 1 Killed',
    '2:20 MuirProteusNodeTimerDelay 50 - 1 Killed',
    '7:3 CallExpression ; Killed',
    '7:21 MuirProteusNodeTimerDelay 100 + 1 Ignored',
    '7:21 MuirProteusNodeTimerDelay 100 - 1 Ignored',
  ]);
});

it('ignores the removal of an assert statement whose disable comment names CallExpression too', () => {
  assert.deepEqual(placed(byName, 'src/items.js'), [
    '4:3 MuirProteusNodeAssertStatement ; Killed',
    '11:3 CallExpression ; Ignored',
    '11:3 MuirProteusNodeAssertStatement ; Ignored',
  ]);
});

it('stops the run when an option names a mutator in the wrong place, saying where it belongs', () => {
  assert.deepEqual(
    {
      exitCode: misplaced.exitCode,
      reported: misplaced.reported,
      named: misplaced.output.includes(
        '@muirjs/proteus-node: no opt-in mutator is named MuirProteusNodeByteLength; it is experimental, so it ' +
          'goes inside experimental.',
      ),
    },
    { exitCode: 1, reported: false, named: true },
  );
});

it('leaves nothing in its temporary directory after any run', () => {
  assert.deepEqual(
    [
      ...muirLeftover(byName),
      ...muirLeftover(everything),
      ...muirLeftover(misplaced),
    ],
    [],
  );
});
