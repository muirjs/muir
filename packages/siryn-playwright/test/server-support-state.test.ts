import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { MuirSirynPlaywrightServerMutantsFile } from '../src/server-isolation.ts';
import {
  muirSirynPlaywrightServerSideOf,
  type MuirSirynPlaywrightServerSide,
  type MuirSirynPlaywrightServerSupport,
  muirSirynPlaywrightServerSupportAfterDryRun,
  muirSirynPlaywrightServerSupportAtInit,
  muirSirynPlaywrightServerSupportFromSandbox,
} from '../src/server-support.ts';

const side: MuirSirynPlaywrightServerSide = {
  mutate: 'auto',
  dir: 'server',
  testIdHosts: ['localhost:3000'],
};
const off: MuirSirynPlaywrightServerSupport = { kind: 'off' };
const refused: MuirSirynPlaywrightServerSupport = { kind: 'refused' };
const pending: MuirSirynPlaywrightServerSupport = { kind: 'pending', side };
const unknownOn: MuirSirynPlaywrightServerSupport = {
  kind: 'on',
  side,
  mutants: undefined,
};

const fileOf =
  (...mutants: string[]) =>
  (): MuirSirynPlaywrightServerMutantsFile => ({ mutants: new Set(mutants) });
const unreadable = (): MuirSirynPlaywrightServerMutantsFile => ({
  cause: 'ENOENT',
});
const unread = (): MuirSirynPlaywrightServerMutantsFile => {
  throw new Error('read a file whose decision was already known');
};

describe('serverSupportAtInit', () => {
  it('is off with mutate false, whatever the side', () => {
    assert.deepEqual(muirSirynPlaywrightServerSupportAtInit(false, side), off);
  });

  it('is refused when mutate is on but there is no side, as after an auto refusal', () => {
    assert.deepEqual(
      muirSirynPlaywrightServerSupportAtInit('auto', undefined),
      refused,
    );
  });

  it("is pending with 'auto', and on with mutants unknown with true", () => {
    assert.deepEqual(
      [
        muirSirynPlaywrightServerSupportAtInit('auto', side),
        muirSirynPlaywrightServerSupportAtInit(true, side),
      ],
      [pending, unknownOn],
    );
  });
});

describe('serverSupportAfterDryRun', () => {
  it('turns pending on with the mutants the dry run reached, and off when it reached none', () => {
    assert.deepEqual(
      [
        muirSirynPlaywrightServerSupportAfterDryRun(pending, ['1', '2']),
        muirSirynPlaywrightServerSupportAfterDryRun(pending, []),
      ],
      [{ kind: 'on', side, mutants: new Set(['1', '2']) }, off],
    );
  });

  it('keeps on on, with the mutants the dry run reached, even none', () => {
    assert.deepEqual(
      muirSirynPlaywrightServerSupportAfterDryRun(unknownOn, []),
      {
        kind: 'on',
        side,
        mutants: new Set(),
      },
    );
  });

  it('turns refused and off off', () => {
    assert.deepEqual(
      [
        muirSirynPlaywrightServerSupportAfterDryRun(refused, ['1']),
        muirSirynPlaywrightServerSupportAfterDryRun(off, ['1']),
      ],
      [off, off],
    );
  });
});

describe('serverSupportFromSandbox', () => {
  it("turns pending on with the file's mutants, off when it holds none, and on with mutants unknown when it cannot be read", () => {
    assert.deepEqual(
      [
        muirSirynPlaywrightServerSupportFromSandbox(pending, fileOf('3')),
        muirSirynPlaywrightServerSupportFromSandbox(pending, fileOf()),
        muirSirynPlaywrightServerSupportFromSandbox(pending, unreadable),
      ],
      [{ kind: 'on', side, mutants: new Set(['3']) }, off, unknownOn],
    );
  });

  it('gives an error naming the option when the dry run reached server-side mutants that a refused process cannot run', () => {
    assert.deepEqual(
      muirSirynPlaywrightServerSupportFromSandbox(refused, fileOf('3')),
      {
        error:
          "muirSirynPlaywright.webServer.mutate is 'auto' and the dry run reached server-side mutants, but this process turned server " +
          'support off at init (see its warning), so it cannot run them. Set muirSirynPlaywright.webServer.mutate: true to see the ' +
          'cause as an error.',
      },
    );
  });

  it('turns refused off when the dry run reached none, and keeps it refused when the file cannot be read', () => {
    assert.deepEqual(
      [
        muirSirynPlaywrightServerSupportFromSandbox(refused, fileOf()),
        muirSirynPlaywrightServerSupportFromSandbox(refused, unreadable),
      ],
      [off, refused],
    );
  });

  it('leaves on and off as they are, without reading the file', () => {
    assert.deepEqual(
      [
        muirSirynPlaywrightServerSupportFromSandbox(unknownOn, unread),
        muirSirynPlaywrightServerSupportFromSandbox(off, unread),
      ],
      [unknownOn, off],
    );
  });
});

describe('serverSideOf', () => {
  it('gives the side while server support is pending or on, and none when it is off or refused', () => {
    assert.deepEqual(
      [pending, unknownOn, off, refused].map(muirSirynPlaywrightServerSideOf),
      [side, side, undefined, undefined],
    );
  });
});
