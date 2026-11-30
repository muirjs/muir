// The worker hook's init script, which every page runs before its own scripts, in a fake page.
import assert from 'node:assert/strict';
import { it, type TestContext } from 'node:test';

import type { MuirSirynPlaywrightPageSettings } from '../src/protocol.ts';
import type { MuirSirynPlaywrightStrykerNamespace } from '../src/namespace.ts';

// The hook installs at import when its gate opens, so a mutant that breaks the gate fails this file.
const hook = await import('../src/worker-hook.ts');

interface FakePage {
  readonly top?: boolean;
  readonly carried?: string | null;
  readonly storageThrows?: boolean;
  readonly prepare?: (ns: string) => void;
}

/** Runs the init script with the page globals it uses, and returns the namespace and storage it left. */
function pageRun(
  t: TestContext,
  settings: Omit<MuirSirynPlaywrightPageSettings, 'ns'>,
  { top = true, carried = null, storageThrows = false, prepare }: FakePage = {},
) {
  const ns = `__pageTest${Math.random().toString(36).slice(2)}__`;
  const stored = new Map<string, string>();
  const listeners: [string, () => void][] = [];

  if (carried !== null) {
    stored.set(`${ns}:carry`, carried);
  }

  const win: { top?: unknown } = {};
  win.top = top ? win : {};
  const globals: Record<string, unknown> = {
    window: win,
    sessionStorage: {
      getItem: (key: string) => {
        if (storageThrows) {
          throw new Error('SecurityError');
        }

        return stored.get(key) ?? null;
      },
      setItem: (key: string, value: string) => stored.set(key, value),
    },
    addEventListener: (event: string, listener: () => void) =>
      listeners.push([event, listener]),
  };
  const saved = Object.keys(globals).map(
    (name): readonly [string, PropertyDescriptor | undefined] => [
      name,
      Object.getOwnPropertyDescriptor(globalThis, name),
    ],
  );
  const scope: Record<string, unknown> = globalThis;
  t.after(() => {
    Reflect.deleteProperty(scope, ns);
  });
  prepare?.(ns);

  // The page globals exist only while page code runs, so nothing else in this process sees them.
  function inPage(run: () => void) {
    Object.entries(globals).forEach(([name, value]) => {
      Object.defineProperty(globalThis, name, {
        value,
        configurable: true,
        writable: true,
      });
    });

    try {
      run();
    } finally {
      saved.forEach(([name, descriptor]) => {
        if (descriptor) {
          Object.defineProperty(globalThis, name, descriptor);
        } else {
          Reflect.deleteProperty(scope, name);
        }
      });
    }
  }

  inPage(() => {
    hook.muirSirynPlaywrightInitPage({ ns, ...settings });
  });
  const found = scope[ns];
  assert.ok(found instanceof Object, 'a page namespace');
  const s: MuirSirynPlaywrightStrykerNamespace = found;

  return {
    ns,
    s,
    stored,
    listeners,
    fire: (event: string) => {
      inPage(() => {
        listeners
          .filter(([name]) => name === event)
          .forEach(([, listener]) => {
            listener();
          });
      });
    },
  };
}

it('the init script sets the mutant, the test and a zeroed hit count in the page namespace', (t) => {
  const { s } = pageRun(t, { activeMutant: '3', testId: 't1', hitLimit: 7 });

  assert.deepEqual(
    { ...s },
    {
      activeMutant: '3',
      hitLimit: 7,
      hitCount: 0,
      currentTestId: 't1',
    },
  );
});

it('the init script sets nothing it was not given', (t) => {
  const { s } = pageRun(t, {});

  assert.deepEqual({ ...s }, {});
});

// Stryker's header reads activeMutant as each instrumented file loads.
it('outside a mutant run a read of the active mutant marks the page instrumented, and a write does not', (t) => {
  const { s } = pageRun(t, {});

  s.activeMutant = '5';

  assert.equal(s.instrumented, undefined);
  assert.equal(s.activeMutant, '5');
  assert.equal(s.instrumented, true);
});

it('a window that kept the namespace of an earlier document starts this document unmarked', (t) => {
  const { s } = pageRun(
    t,
    {},
    {
      prepare: (ns) => {
        runEarlierDocument(t, ns);
      },
    },
  );

  assert.equal(s.instrumented, undefined);
});

/** Runs the init script for a document whose window the next document reuses, as a same-origin about:blank is. */
function runEarlierDocument(t: TestContext, ns: string) {
  const { s } = pageRun(t, {});
  const scope: Record<string, unknown> = globalThis;
  scope[ns] = s;
}

it('the init script keeps a namespace the page already has', (t) => {
  const existing = { kept: true };
  const { s } = pageRun(
    t,
    { testId: 't1' },
    {
      top: false,
      prepare: (ns) => {
        const scope: Record<string, unknown> = globalThis;
        scope[ns] = existing;
      },
    },
  );

  assert.equal(s, existing);
  assert.deepEqual(existing, { kept: true, currentTestId: 't1' });
});

it('the init script replaces a namespace that is null with its own', (t) => {
  const { s } = pageRun(
    t,
    { testId: 't1' },
    {
      top: false,
      prepare: (ns) => {
        const scope: Record<string, unknown> = globalThis;
        scope[ns] = null;
      },
    },
  );

  assert.deepEqual(s, { currentTestId: 't1' });
});

it('a carried value that is not an object carries nothing in, and the page still stores its own', (t) => {
  const carriedValues = ['5', '"text"', 'null'];
  const runs = carriedValues.map((carried) => {
    const { s, listeners } = pageRun(t, { hitLimit: 7 }, { carried });

    return {
      carried,
      s: { ...s },
      events: listeners.map(([event]) => event),
    };
  });

  assert.deepEqual(
    runs,
    carriedValues.map((carried) => ({
      carried,
      s: { hitLimit: 7, hitCount: 0 },
      events: ['pagehide'],
    })),
  );
});

it('a child frame carries nothing across navigations', (t) => {
  const { s, listeners } = pageRun(
    t,
    { hitLimit: 7 },
    {
      top: false,
      carried: '{"mutantCoverage":{"static":{"1":1}},"hitCount":4}',
    },
  );

  assert.deepEqual({ ...s }, { hitLimit: 7, hitCount: 0 });
  assert.deepEqual(listeners, []);
});

it('the top frame takes over the coverage and hit count the last page left', (t) => {
  const { s } = pageRun(
    t,
    { hitLimit: 7 },
    { carried: '{"mutantCoverage":{"static":{"1":1}},"hitCount":4}' },
  );

  assert.deepEqual(
    { ...s },
    {
      hitLimit: 7,
      hitCount: 4,
      mutantCoverage: { static: { '1': 1 } },
    },
  );
});

it('a carried page without a hit count starts from zero, and without a hit limit counts nothing', (t) => {
  const limited = pageRun(
    t,
    { hitLimit: 7 },
    { carried: '{"mutantCoverage":{}}' },
  );
  const unlimited = pageRun(
    t,
    {},
    { carried: '{"mutantCoverage":{},"hitCount":4}' },
  );

  assert.equal(limited.s.hitCount, 0);
  assert.equal(unlimited.s.hitCount, undefined);
  assert.equal(Object.hasOwn(unlimited.s, 'hitCount'), false);
});

it('a first page carries nothing in', (t) => {
  const { s } = pageRun(t, {});

  assert.equal(Object.hasOwn(s, 'mutantCoverage'), false);
});

it('the top frame stores its coverage and hit count when the page goes away', (t) => {
  const { ns, s, stored, listeners, fire } = pageRun(t, { hitLimit: 7 });
  s.mutantCoverage = { static: { '2': 1 } };
  s.hitCount = 3;

  assert.deepEqual(
    listeners.map(([event]) => event),
    ['pagehide'],
  );

  fire('pagehide');

  assert.equal(
    stored.get(`${ns}:carry`),
    '{"mutantCoverage":{"static":{"2":1}},"hitCount":3}',
  );
});

it('the top frame stores that it loaded instrumented code when the page goes away', (t) => {
  const { ns, s, stored, fire } = pageRun(t, {});
  assert.equal(s.activeMutant, undefined);

  fire('pagehide');

  assert.equal(stored.get(`${ns}:carry`), '{"instrumented":true}');
});

it('the top frame takes over the mark of a page that loaded instrumented code', (t) => {
  const { s } = pageRun(t, {}, { carried: '{"instrumented":true}' });

  assert.equal(s.instrumented, true);
});

it('a page without session storage still gets its namespace', (t) => {
  const { s } = pageRun(t, { testId: 't1' }, { storageThrows: true });

  assert.deepEqual({ ...s }, { currentTestId: 't1' });
});
