import assert from 'node:assert/strict';
import { readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { it } from 'node:test';

import {
  muirSirynPlaywrightAnyHooked,
  muirSirynPlaywrightControlFile,
  muirSirynPlaywrightForgetHooked,
  muirSirynPlaywrightHookedPrefix,
  muirSirynPlaywrightHostKey,
  muirSirynPlaywrightParseServerControl,
  muirSirynPlaywrightReadServerControl,
  muirSirynPlaywrightUntaggedArrival,
  muirSirynPlaywrightUntaggedKey,
  muirSirynPlaywrightUntaggedPrefix,
  muirSirynPlaywrightWriteServerControl,
} from '../src/server-protocol.ts';
import { tempTree } from './support/doubles.ts';

it('a control file written by the runner reads back whole, and its temp file is gone', (t) => {
  const dir = tempTree(t, 'server-control-');
  const control = {
    outDir: 'runs/3',
    perTest: false,
    activeMutant: '7',
    hitLimit: 40,
    issuedTestIds: ['a1b2-c3', 'd4e5-f6'],
  };

  muirSirynPlaywrightWriteServerControl(dir, control);
  muirSirynPlaywrightWriteServerControl(dir, { ...control, outDir: 'runs/4' });

  assert.deepEqual(muirSirynPlaywrightReadServerControl(dir), {
    ...control,
    outDir: 'runs/4',
  });
  assert.deepEqual(readdirSync(dir), [muirSirynPlaywrightControlFile]);
});

it('a missing or invalid control file reads as none', (t) => {
  const dir = tempTree(t, 'server-control-');

  assert.equal(muirSirynPlaywrightReadServerControl(dir), undefined);

  const refused = [
    '{"outDir":"o"',
    'null',
    '[]',
    '{"perTest":true}',
    '{"outDir":"o","perTest":"yes"}',
    '{"outDir":"o","perTest":true,"activeMutant":7}',
    '{"outDir":"o","perTest":true,"hitLimit":"9"}',
    '{"outDir":"o","perTest":true,"issuedTestIds":"a"}',
    '{"outDir":"o","perTest":true,"issuedTestIds":["a",1]}',
    '{"outDir":"o","perTest":true,"testIdHosts":"localhost:4820"}',
    '{"outDir":"o","perTest":true,"testIdHosts":["localhost:4820",1]}',
  ];

  assert.deepEqual(
    refused.map((raw) => {
      writeFileSync(path.join(dir, muirSirynPlaywrightControlFile), raw);

      return [raw, muirSirynPlaywrightReadServerControl(dir)];
    }),
    refused.map((raw) => [raw, undefined]),
  );
  assert.deepEqual(
    muirSirynPlaywrightParseServerControl('{"outDir":"o","perTest":true}'),
    {
      outDir: 'o',
      perTest: true,
      activeMutant: undefined,
      hitLimit: undefined,
    },
  );
});

it('hooked marks are found and forgotten, and nothing else in the folder is touched', (t) => {
  const dir = tempTree(t, 'server-hooked-', {
    [muirSirynPlaywrightControlFile]: '{}',
  });

  assert.equal(muirSirynPlaywrightAnyHooked(dir), false);

  writeFileSync(path.join(dir, `${muirSirynPlaywrightHookedPrefix}12`), '');

  assert.equal(muirSirynPlaywrightAnyHooked(dir), true);

  muirSirynPlaywrightForgetHooked(dir);

  assert.equal(muirSirynPlaywrightAnyHooked(dir), false);
  assert.deepEqual(readdirSync(dir), [muirSirynPlaywrightControlFile]);
});

it('a host key names every loopback host as localhost and fills in the default port', () => {
  assert.equal(
    muirSirynPlaywrightHostKey(new URL('http://localhost:4820/a')),
    'localhost:4820',
  );
  assert.equal(
    muirSirynPlaywrightHostKey(new URL('http://127.0.0.1:4820')),
    'localhost:4820',
  );
  assert.equal(
    muirSirynPlaywrightHostKey(new URL('http://[::1]:4820')),
    'localhost:4820',
  );
  assert.equal(
    muirSirynPlaywrightHostKey(new URL('http://app.test/x')),
    'app.test:80',
  );
  assert.equal(
    muirSirynPlaywrightHostKey(new URL('https://app.test/x')),
    'app.test:443',
  );
});

it('a host key names the any-addresses 0.0.0.0 and [::] as localhost, like the loopback hosts', () => {
  assert.equal(
    muirSirynPlaywrightHostKey(new URL('http://0.0.0.0:4820/a')),
    'localhost:4820',
  );
  assert.equal(
    muirSirynPlaywrightHostKey(new URL('http://[::]:4820/a')),
    'localhost:4820',
  );
});

it('an untagged key carries its arrival time, and no other key reads as untagged', () => {
  assert.equal(
    muirSirynPlaywrightUntaggedArrival(
      muirSirynPlaywrightUntaggedKey(1700000000123),
    ),
    1700000000123,
  );
  assert.equal(muirSirynPlaywrightUntaggedArrival('a1b2-c3'), undefined);
  assert.equal(
    muirSirynPlaywrightUntaggedArrival(
      muirSirynPlaywrightUntaggedKey(1).slice(0, -1),
    ),
    undefined,
  );
  assert.equal(
    muirSirynPlaywrightUntaggedArrival(`${muirSirynPlaywrightUntaggedKey(1)}x`),
    undefined,
  );
  assert.equal(
    muirSirynPlaywrightUntaggedArrival(
      `${muirSirynPlaywrightUntaggedPrefix}x1`,
    ),
    undefined,
  );
  assert.equal(
    muirSirynPlaywrightUntaggedArrival(
      '1'.repeat(muirSirynPlaywrightUntaggedPrefix.length + 1),
    ),
    undefined,
  );
});
