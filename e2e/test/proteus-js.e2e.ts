import assert from 'node:assert/strict';
import { it } from 'node:test';

import { muirFixture, muirLeftover, muirMutants } from '../src/fixture.ts';

// The README's call, beside proteus-node's defaults, whose mutators take precedence on their sites.
const run = await (await muirFixture('proteus-js')).stryker();

it('moves each integer literal by 1 each way and leaves the indentation of JSON.stringify alone', () => {
  assert.deepEqual(muirMutants(run, 'src/page.js'), [
    '1:33 BlockStatement {} Killed',
    '2:10 MethodExpression rows Killed',
    '2:21 MuirProteusJsNumericLiteral -1 Killed',
    '2:21 MuirProteusJsNumericLiteral 1 Killed',
    '2:24 MuirProteusJsNumericLiteral 39 Killed',
    '2:24 MuirProteusJsNumericLiteral 41 Killed',
    '5:31 BlockStatement {} Killed',
  ]);
});

it('removes an assignment no other mutant shares, and leaves those of true, of a number and to process.env', () => {
  assert.deepEqual(muirMutants(run, 'src/state.js'), [
    '3:27 BlockStatement {} Killed',
    '4:3 MuirProteusJsAssignmentStatement ; Killed',
    '5:17 BooleanLiteral false Killed',
    '6:19 MuirProteusJsNumericLiteral 0 Killed',
    '6:19 MuirProteusJsNumericLiteral 2 Killed',
    '10:28 BlockStatement {} Killed',
    '11:10 ObjectLiteral {} Killed',
    '14:20 BlockStatement {} Killed',
    '15:10 StringLiteral `` Killed',
  ]);
});

it('leaves a timer delay and an exit code to proteus-node, until a disable comment names only its mutator', () => {
  assert.deepEqual(muirMutants(run, 'src/timers.js'), [
    '1:33 BlockStatement {} Killed',
    '2:20 MuirProteusNodeTimerDelay 10 + 1 Killed',
    '2:20 MuirProteusNodeTimerDelay 10 - 1 Killed',
    '5:35 BlockStatement {} Killed',
    '7:21 MuirProteusJsNumericLiteral 101 Killed',
    '7:21 MuirProteusJsNumericLiteral 99 Killed',
    '7:21 MuirProteusNodeTimerDelay 100 + 1 Ignored',
    '7:21 MuirProteusNodeTimerDelay 100 - 1 Ignored',
    '10:24 BlockStatement {} NoCoverage',
    '11:22 MuirProteusNodeExitCode 0 NoCoverage',
  ]);
});

it('leaves nothing in its temporary directory', () => {
  assert.deepEqual(muirLeftover(run), []);
});
