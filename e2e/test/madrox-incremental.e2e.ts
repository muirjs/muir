import assert from 'node:assert/strict';
import { it } from 'node:test';
import { stripVTControlCharacters } from 'node:util';

import { muirFixture, muirLeftover, muirMutants } from '../src/fixture.ts';

// The configuration turns on Stryker's incremental mode, so the second run reads the first one's results.
const fixture = await muirFixture('madrox-incremental');
const first = await fixture.stryker();
const second = await fixture.stryker();
const killed = [
  '1:30 BlockStatement {} Killed',
  '2:10 ConditionalExpression false Killed',
  '2:10 ConditionalExpression true Killed',
  '2:10 EqualityOperator age < 18 Killed',
  '2:10 EqualityOperator age > 18 Killed',
];
// src/plural.js is tested by rows that call it, so a mutant of it renames the test that kills it.
const computed = muirMutants(first, 'src/plural.js');
// Stryker colours the count where it detects colour support, as on GitHub Actions.
const reused = /\d+ of \d+ mutant result\(s\) are reused/.exec(
  stripVTControlCharacters(second.output),
)?.[0];

it('kills the mutants that the table tests reach', () => {
  assert.deepEqual(muirMutants(first, 'src/age.js'), killed);
});

it('kills every mutant of the code that a row calls, though the mutant renames the test', () => {
  assert.ok(computed.length > 0);
  assert.deepEqual(
    computed.filter((mutant) => !mutant.endsWith(' Killed')),
    [],
  );
});

it('reuses the results of the rows with stable names and runs the renamed ones again, with the same results', () => {
  assert.deepEqual(
    {
      reused,
      stable: muirMutants(second, 'src/age.js'),
      renamed: muirMutants(second, 'src/plural.js'),
    },
    {
      reused: `5 of ${String(5 + computed.length)} mutant result(s) are reused`,
      stable: killed,
      renamed: computed,
    },
  );
});

it('leaves nothing in its temporary directory after either run', () => {
  assert.deepEqual([...muirLeftover(first), ...muirLeftover(second)], []);
});
