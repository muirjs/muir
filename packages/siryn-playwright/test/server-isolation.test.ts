import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { it } from 'node:test';

import {
  muirSirynPlaywrightReadServerMutantsFile,
  muirSirynPlaywrightRestartsToIsolate,
  type MuirSirynPlaywrightRunKind,
  type MuirSirynPlaywrightServerMutants,
  muirSirynPlaywrightStartupMutantFor,
  muirSirynPlaywrightWriteServerMutantsFile,
} from '../src/server-isolation.ts';
import { dryRequest, mutantRequest, tempTree } from './support/doubles.ts';

it('the webServer starts with the mutant of a statically activated mutant run, and with none otherwise', () => {
  const unknown = (): MuirSirynPlaywrightServerMutants => 'unknown';

  assert.equal(
    muirSirynPlaywrightStartupMutantFor(
      mutantRequest({ activeMutant: '7', mutantActivation: 'static' }),
      unknown,
    ),
    '7',
  );
  assert.equal(
    muirSirynPlaywrightStartupMutantFor(
      mutantRequest({ activeMutant: '7', mutantActivation: 'runtime' }),
      unknown,
    ),
    undefined,
  );
  assert.equal(
    muirSirynPlaywrightStartupMutantFor(dryRequest(), unknown),
    undefined,
  );
});

it('the webServer starts with a static mutant only when the dry run saw the server reach it', () => {
  const run = (activeMutant: string) =>
    muirSirynPlaywrightStartupMutantFor(
      mutantRequest({ activeMutant, mutantActivation: 'static' }),
      () => new Set(['2']),
    );

  assert.deepEqual([run('2'), run('3')], ['2', undefined]);
});

it('a run that is not a server run, after another such run, keeps the webServer', () => {
  assert.equal(
    muirSirynPlaywrightRestartsToIsolate(true, 'other', 'other'),
    false,
  );
});

it('a server run restarts the webServer after a run that is not one', () => {
  assert.equal(
    muirSirynPlaywrightRestartsToIsolate(true, 'other', 'server'),
    true,
  );
});

it('a run after a server run restarts the webServer, so the server run leaves no state behind', () => {
  assert.equal(
    muirSirynPlaywrightRestartsToIsolate(true, 'server', 'other'),
    true,
  );
});

it('a server run after a server run restarts the webServer', () => {
  assert.equal(
    muirSirynPlaywrightRestartsToIsolate(true, 'server', 'server'),
    true,
  );
});

it('isolate false never restarts the webServer to isolate a run', () => {
  const kinds: MuirSirynPlaywrightRunKind[] = ['server', 'other'];

  assert.deepEqual(
    kinds.flatMap((previous) =>
      kinds.map((next) =>
        muirSirynPlaywrightRestartsToIsolate(false, previous, next),
      ),
    ),
    [false, false, false, false],
  );
});

it('another process reads the server mutants the dry run process wrote to the shared folder', (t) => {
  const dir = tempTree(t, 'server-mutants-');

  muirSirynPlaywrightWriteServerMutantsFile(dir, ['2', '4']);

  assert.deepEqual(muirSirynPlaywrightReadServerMutantsFile(dir), {
    mutants: new Set(['2', '4']),
  });
});

it('a dry run whose server ran no mutant leaves an empty set', (t) => {
  const dir = tempTree(t, 'server-mutants-');

  muirSirynPlaywrightWriteServerMutantsFile(dir, []);

  assert.deepEqual(muirSirynPlaywrightReadServerMutantsFile(dir), {
    mutants: new Set(),
  });
});

it('a write leaves only the finished file, so a reader never sees it half written', (t) => {
  const dir = tempTree(t, 'server-mutants-');

  muirSirynPlaywrightWriteServerMutantsFile(dir, ['2']);
  muirSirynPlaywrightWriteServerMutantsFile(dir, ['4']);

  assert.deepEqual(readdirSync(dir), ['.muir-playwright-server-mutants']);
  assert.deepEqual(muirSirynPlaywrightReadServerMutantsFile(dir), {
    mutants: new Set(['4']),
  });
});

it('a write that never finished is not read', (t) => {
  const dir = tempTree(t, 'server-mutants-', {
    '.muir-playwright-server-mutants.0b1c': '2\n',
  });

  assert.ok('cause' in muirSirynPlaywrightReadServerMutantsFile(dir));
});

it('a folder without the file gives the cause instead of server mutants', (t) => {
  const dir = tempTree(t, 'server-mutants-');

  const result = muirSirynPlaywrightReadServerMutantsFile(dir);

  assert.ok('cause' in result);
  assert.match(result.cause, /ENOENT.*\.muir-playwright-server-mutants/);
});
