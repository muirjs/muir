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

it('kills the mutants that the table tests reach', () => {
  assert.deepEqual(muirMutants(first, 'src/age.js'), killed);
});

it('reuses every result in the next incremental run, as the table tests keep their names', () => {
  assert.deepEqual(
    {
      // Stryker colours the count where it detects colour support, as on GitHub Actions.
      reused: /\d+ of \d+ mutant result\(s\) are reused/.exec(
        stripVTControlCharacters(second.output),
      )?.[0],
      mutants: muirMutants(second, 'src/age.js'),
    },
    { reused: '5 of 5 mutant result(s) are reused', mutants: killed },
  );
});

it('leaves nothing in its temporary directory after either run', () => {
  assert.deepEqual([...muirLeftover(first), ...muirLeftover(second)], []);
});
