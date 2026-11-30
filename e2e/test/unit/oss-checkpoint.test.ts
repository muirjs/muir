import assert from 'node:assert/strict';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, type TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';

import {
  muirCheckpointArgs,
  muirCheckpointKey,
  type MuirCheckpointKeyInputs,
  muirCheckpointMutants,
  muirCheckpointReporterFile,
  muirCheckpointReporterName,
  muirEndCheckpoint,
  muirInstalledVersions,
  muirStartCheckpoint,
} from '../../src/oss/checkpoint.ts';
import { muirIsRecord } from '../../src/report.ts';

/** A mutation report with one killed mutant per id, in the file each id names. */
function report(mutants: readonly (readonly [string, string])[]): string {
  const files: Record<string, { mutants: object[] }> = {};

  mutants.forEach(([file, id]) => {
    (files[file] ??= { mutants: [] }).mutants.push({
      id,
      mutatorName: 'BooleanLiteral',
      replacement: 'false',
      location: { start: { line: 2, column: 5 }, end: { line: 2, column: 9 } },
      status: 'Killed',
    });
  });

  return JSON.stringify({
    schemaVersion: '1.0',
    thresholds: { high: 80, low: 60 },
    files: Object.fromEntries(
      Object.entries(files).map(([file, entry]) => [
        file,
        { language: 'javascript', source: '', ...entry },
      ]),
    ),
  });
}

function setup(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), 'muir-oss-checkpoint-'));

  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  return dir;
}

describe('muirStartCheckpoint', () => {
  function checkpoint(dir: string): string {
    const file = join(dir, 'muir.checkpoint.json');

    writeFileSync(file, report([['a.js', '1']]));

    return file;
  }

  it('keeps a checkpoint written under the same key, and returns how many mutants it holds', (t) => {
    const file = checkpoint(setup(t));

    writeFileSync(`${file}.key`, 'key A');

    assert.equal(muirStartCheckpoint(file, 'key A'), 1);
    assert.equal(muirCheckpointMutants(file), 1);
  });

  it('removes a checkpoint written under another key, and records the new key', (t) => {
    const file = checkpoint(setup(t));

    writeFileSync(`${file}.key`, 'key A');

    assert.equal(muirStartCheckpoint(file, 'key B'), 0);
    assert.equal(existsSync(file), false);
    assert.equal(readFileSync(`${file}.key`, 'utf8'), 'key B');
  });

  it('removes a checkpoint that has no key beside it', (t) => {
    const file = checkpoint(setup(t));

    assert.equal(muirStartCheckpoint(file, 'key A'), 0);
    assert.equal(readFileSync(`${file}.key`, 'utf8'), 'key A');
  });

  it('says it discarded a checkpoint written under another key, and says nothing when there was none', (t) => {
    const dir = setup(t);
    const file = checkpoint(dir);
    const write = t.mock.method(process.stdout, 'write', () => true);

    muirStartCheckpoint(file, 'key A');
    muirStartCheckpoint(join(dir, 'none.json'), 'key A');
    write.mock.restore();

    assert.deepEqual(
      write.mock.calls.map(({ arguments: [text] }) => text),
      [
        `Discarded ${file}: it was written by a run with other options, tarballs or project.\n`,
      ],
    );
  });

  it('starts afresh when neither a checkpoint nor its key exists', (t) => {
    const file = join(setup(t), 'muir.checkpoint.json');

    assert.equal(muirStartCheckpoint(file, 'key A'), 0);
    assert.equal(readFileSync(`${file}.key`, 'utf8'), 'key A');
  });
});

describe('muirEndCheckpoint', () => {
  it('removes the checkpoint, its key and a write cut short, so a later run of the part starts afresh', (t) => {
    const dir = setup(t);
    const file = join(dir, 'muir.checkpoint.json');

    writeFileSync(file, '{}');
    writeFileSync(`${file}.key`, 'key A');
    writeFileSync(`${file}.tmp`, '{"fi');
    writeFileSync(join(dir, 'muir.mutation.json'), '{}');

    muirEndCheckpoint(file);

    assert.deepEqual(readdirSync(dir), ['muir.mutation.json']);
  });

  it('does nothing when there is nothing to remove', (t) => {
    const dir = setup(t);

    muirEndCheckpoint(join(dir, 'muir.checkpoint.json'));

    assert.deepEqual(readdirSync(dir), []);
  });
});

describe('muirCheckpointArgs', () => {
  it("has Stryker read and write the checkpoint as its incremental file, and load the workspace's reporter", () => {
    assert.deepEqual(muirCheckpointArgs('out/muir.checkpoint.json'), [
      '--incremental',
      '--incrementalFile',
      'out/muir.checkpoint.json',
      '--appendPlugins',
      muirCheckpointReporterFile,
    ]);
  });

  it('loads a file that declares a reporter under the name the driver passes in --reporters', async () => {
    const reporterModule: unknown = await import(
      pathToFileURL(muirCheckpointReporterFile).href
    );

    assert.ok(muirIsRecord(reporterModule));
    const plugins = reporterModule['strykerPlugins'];

    assert.ok(Array.isArray(plugins));
    assert.deepEqual(
      plugins.map((plugin: unknown) =>
        muirIsRecord(plugin) ? plugin['name'] : undefined,
      ),
      [muirCheckpointReporterName],
    );
  });
});

describe('muirCheckpointMutants', () => {
  it('counts the mutants of every file', (t) => {
    const file = join(setup(t), 'muir.checkpoint.json');

    writeFileSync(
      file,
      report([
        ['a.js', '1'],
        ['b.js', '2'],
      ]),
    );
    assert.equal(muirCheckpointMutants(file), 2);
  });

  it('throws for a file that holds no report', (t) => {
    const file = join(setup(t), 'muir.checkpoint.json');

    writeFileSync(file, '{"files": 3}');

    assert.throws(() => muirCheckpointMutants(file), /not a mutation report/);
  });
});

describe('muirInstalledVersions', () => {
  it("lists each installed package's path and version, sorted, whatever the order npm wrote them in", () => {
    const lockfile = JSON.stringify({
      name: 'p',
      packages: {
        'node_modules/b': { version: '2.0.0' },
        'node_modules/a': { version: '1.0.0', dev: true },
      },
    });

    assert.deepEqual(muirInstalledVersions(lockfile), [
      'node_modules/a@1.0.0',
      'node_modules/b@2.0.0',
    ]);
  });

  it('lists a package with no version, such as the root, with an empty one', () => {
    const lockfile = JSON.stringify({
      packages: { '': { name: 'p' }, 'node_modules/a': true },
    });

    assert.deepEqual(muirInstalledVersions(lockfile), ['@', 'node_modules/a@']);
  });

  it('refuses a file that lists no packages', () => {
    assert.throws(
      () => muirInstalledVersions('{"name": "p"}'),
      /lists no "packages"/,
    );
  });
});

describe('muirCheckpointKey', () => {
  const inputs: MuirCheckpointKeyInputs = {
    project: 'p',
    sourceCommit: 'c1',
    node: 'v22.23.1',
    platform: 'win32-arm64',
    mutantTimeoutMs: 30_000,
    installedVersions: ['node_modules/a@1.0.0'],
    tarballDigests: ['a', 'b'],
    projectSetup: {
      mutate: ['index.js'],
      testFiles: ['test/*.js'],
      patches: [],
    },
    mutate: ['index.js:1-10'],
    strykerConfig: 'export default {};\n',
  };

  it('differs when any input differs', () => {
    const changed: readonly MuirCheckpointKeyInputs[] = [
      { ...inputs, project: 'q' },
      { ...inputs, sourceCommit: 'c2' },
      { ...inputs, node: 'v24.18.1' },
      { ...inputs, platform: 'linux-arm64' },
      { ...inputs, mutantTimeoutMs: null },
      { ...inputs, installedVersions: ['node_modules/a@1.1.0'] },
      { ...inputs, tarballDigests: ['a', 'c'] },
      {
        ...inputs,
        projectSetup: {
          ...inputs.projectSetup,
          patches: [{ file: 'a.js', from: 'a', to: 'b' }],
        },
      },
      { ...inputs, mutate: ['index.js:1-11'] },
      { ...inputs, strykerConfig: 'export default { a: 1 };\n' },
    ];

    assert.deepEqual(
      changed.map(
        (other) => muirCheckpointKey(other) === muirCheckpointKey(inputs),
      ),
      changed.map(() => false),
    );
  });
});
