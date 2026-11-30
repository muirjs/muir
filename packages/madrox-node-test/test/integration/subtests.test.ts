/* eslint-disable node-test/no-nested-tests, node-test/require-assertion -- each it() in a t.assert.reports case is the top-level test of the file that t.assert.reports writes, which reports what it found */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { report } from '../reported.fixtures.ts';
import { muirTestEach } from '../../src/test-each.ts';
import { muirTestFor } from '../../src/test-for.ts';

describe('subtest tables', () => {
  it('run each case as a subtest of the parent option, named by the name template', async (t) => {
    await t.assert.reports(() => {
      it('parent', async (t) => {
        await muirTestEach([[1, 2]])('%s and %s', { parent: t }, (a, b) =>
          report(a, b),
        );
      });
    }, [
      { name: '1 and 2', outcome: 'fail', error: JSON.stringify([1, 2]) },
      { name: 'parent', outcome: 'fail', error: '1 subtest failed' },
    ]);
  });

  it("pass a muirTestFor subtest's case whole with the subtest's own context", async (t) => {
    await t.assert.reports(() => {
      it('parent', async (t) => {
        await muirTestFor([[1, 2]])('%s and %s', { parent: t }, (row, t) =>
          report(row, t.name, t.fullName),
        );
      });
    }, [
      {
        name: '1 and 2',
        outcome: 'fail',
        error: JSON.stringify([[1, 2], '1 and 2', 'parent > 1 and 2']),
      },
      { name: 'parent', outcome: 'fail', error: '1 subtest failed' },
    ]);
  });

  it('settle only once every case has run, in order, so the parent can await them', async (t) => {
    await t.assert.reports(() => {
      it('parent', async (t) => {
        const ran: number[] = [];
        await muirTestEach([30, 0])(
          'waits %s ms',
          { parent: t },
          async (ms) => {
            await new Promise((resolve) => setTimeout(resolve, ms));
            ran.push(ms);
          },
        );
        report(ran);
      });
    }, [
      { name: 'waits 30 ms', outcome: 'pass' },
      { name: 'waits 0 ms', outcome: 'pass' },
      { name: 'parent', outcome: 'fail', error: JSON.stringify([[30, 0]]) },
    ]);
  });

  it('register the cases on the parent option, not on the test that runs them', async (t) => {
    const test = t.mock.method(t, 'test');

    await muirTestEach([1, 2])('case %s', { parent: t }, () => {});

    assert.deepEqual(
      test.mock.calls.map(({ arguments: [name] }) => name),
      ['case 1', 'case 2'],
    );
  });

  it('take the modifiers and the other options beside the parent', async (t) => {
    await t.assert.reports(() => {
      it('parent', async (t) => {
        await muirTestEach.skip([1])('skip %s', { parent: t }, () => {});
        await muirTestFor.fails([1])('fails %s', { parent: t }, () => {});
        await muirTestEach([1])('todo %s', { parent: t, todo: true }, () => {});
      });
    }, [
      { name: 'skip 1', outcome: 'pass', skip: true },
      {
        name: 'fails 1',
        outcome: 'fail',
        error: 'The test passed, but it is marked to fail.',
      },
      { name: 'todo 1', outcome: 'pass', todo: true },
      { name: 'parent', outcome: 'fail', error: '1 subtest failed' },
    ]);
  });
});
