import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, type TestContext } from 'node:test';

import { muirLatestOf, muirVersionsBelowLatest } from './newest-version.ts';

describe('muirVersionsBelowLatest', () => {
  it('refuses a version lower than npm latest', () => {
    assert.deepEqual(
      muirVersionsBelowLatest([
        { name: '@muirjs/proteus-js', version: '0.0.2', latest: '0.0.3' },
      ]),
      [
        '@muirjs/proteus-js@0.0.2 is lower than its npm latest, 0.0.3. Release only the newest version of a group.',
      ],
    );
  });

  it('accepts the version npm latest already names, as the run of the second tag of a release finds it', () => {
    assert.deepEqual(
      muirVersionsBelowLatest([
        { name: '@muirjs/proteus-js', version: '0.0.3', latest: '0.0.3' },
      ]),
      [],
    );
  });

  it('accepts a version higher than npm latest', () => {
    assert.deepEqual(
      muirVersionsBelowLatest([
        { name: '@muirjs/proteus-js', version: '0.1.0', latest: '0.0.3' },
      ]),
      [],
    );
  });

  it('accepts a package that npm has no latest for', () => {
    assert.deepEqual(
      muirVersionsBelowLatest([
        { name: '@muirjs/new-package', version: '0.0.3', latest: undefined },
      ]),
      [],
    );
  });

  it('compares by SemVer, not as text', () => {
    assert.deepEqual(
      muirVersionsBelowLatest([
        { name: '@muirjs/proteus-js', version: '0.0.9', latest: '0.0.10' },
        { name: '@muirjs/proteus-node', version: '0.0.10', latest: '0.0.9' },
      ]),
      [
        '@muirjs/proteus-js@0.0.9 is lower than its npm latest, 0.0.10. Release only the newest version of a group.',
      ],
    );
  });
});

describe('muirLatestOf', () => {
  it('reads latest from the dist-tags of a packument', () => {
    assert.equal(
      muirLatestOf({ 'dist-tags': { latest: '0.0.3', 'stryker-10': '0.0.3' } }),
      '0.0.3',
    );
  });

  it('gives no latest for a packument without dist-tags or a latest tag', () => {
    assert.equal(muirLatestOf({}), undefined);
    assert.equal(muirLatestOf({ 'dist-tags': { next: '0.1.0' } }), undefined);
  });

  it('fails on an answer that is no packument', () => {
    assert.throws(() => muirLatestOf('not a packument'), {
      name: 'TypeError',
      message: 'The registry answered with no package document.',
    });
  });
});

interface Registry {
  readonly url: string;
  readonly paths: readonly string[];
}

async function registry(
  t: TestContext,
  packuments: Readonly<
    Record<string, { readonly status: number; readonly body: unknown }>
  >,
): Promise<Registry> {
  const paths: string[] = [];
  const server = createServer((request, response) => {
    const path = request.url ?? '';
    paths.push(path);
    const answer = packuments[path] ?? { status: 404, body: {} };
    response.writeHead(answer.status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(answer.body));
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  t.after(() => {
    server.close();
  });
  const address = server.address();

  if (address === null || typeof address === 'string') {
    throw new TypeError('The registry listens on no TCP port.');
  }

  return { url: `http://127.0.0.1:${String(address.port)}`, paths };
}

async function projectRoot(t: TestContext, manifest: unknown): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'muir-newest-version-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, 'package.json'), JSON.stringify(manifest));

  return dir;
}

function runCli(
  args: readonly string[],
  registryUrl: string | undefined,
): Promise<{
  readonly code: number | string | null;
  readonly stdout: string;
  readonly stderr: string;
}> {
  const env = { ...process.env };
  delete env['npm_config_registry'];

  if (registryUrl !== undefined) {
    env['npm_config_registry'] = registryUrl;
  }

  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [join(import.meta.dirname, 'newest-version.cli.ts'), ...args],
      { encoding: 'utf8', windowsHide: true, env },
      (error, stdout, stderr) => {
        resolve({
          code: error === null ? 0 : (error.code ?? null),
          stdout,
          stderr: thrownMessageOf(stderr),
        });
      },
    );
  });
}

function thrownMessageOf(stderr: string): string {
  const lines = stderr.split(/\r?\n/);
  const start = lines.findIndex((line) => /^\w*Error: /.test(line));
  const end = lines.findIndex(
    (line, index) => index > start && line.startsWith('    at '),
  );

  return start < 0 ? stderr : lines.slice(start, end).join('\n');
}

describe('newest-version.cli.ts', () => {
  it('passes when no package is lower than its npm latest, and reads each packument once', async (t) => {
    const npm = await registry(t, {
      '/@muirjs%2fproteus-js': {
        status: 200,
        body: { 'dist-tags': { latest: '0.0.3' } },
      },
    });
    const root = await projectRoot(t, {
      name: '@muirjs/proteus-js',
      version: '0.0.3',
    });

    const { code, stderr } = await runCli([root], `${npm.url}/`);

    assert.equal(code, 0, stderr);
    assert.deepEqual(npm.paths, ['/@muirjs%2fproteus-js']);
  });

  it('fails with one line per package lower than its npm latest', async (t) => {
    const npm = await registry(t, {
      '/@muirjs%2fproteus-js': {
        status: 200,
        body: { 'dist-tags': { latest: '0.0.3' } },
      },
      '/@muirjs%2fproteus-node': {
        status: 200,
        body: { 'dist-tags': { latest: '0.0.3' } },
      },
      '/@muirjs%2fsiryn-node-test': {
        status: 200,
        body: { 'dist-tags': { latest: '0.0.2' } },
      },
    });
    const roots = await Promise.all(
      [
        ['@muirjs/proteus-js', '0.0.2'],
        ['@muirjs/proteus-node', '0.0.1'],
        ['@muirjs/siryn-node-test', '0.0.2'],
      ].map(([name, version]) => projectRoot(t, { name, version })),
    );

    const { code, stderr } = await runCli(roots, npm.url);

    assert.equal(code, 1);
    assert.equal(
      stderr,
      [
        'Error: @muirjs/proteus-js@0.0.2 is lower than its npm latest, 0.0.3. Release only the newest version of a group.',
        '@muirjs/proteus-node@0.0.1 is lower than its npm latest, 0.0.3. Release only the newest version of a group.',
      ].join('\n'),
    );
  });

  it('fails when one package is lower than its npm latest', async (t) => {
    const npm = await registry(t, {
      '/@muirjs%2fproteus-js': {
        status: 200,
        body: { 'dist-tags': { latest: '0.0.3' } },
      },
    });
    const root = await projectRoot(t, {
      name: '@muirjs/proteus-js',
      version: '0.0.2',
    });

    const { code } = await runCli([root], npm.url);

    assert.equal(code, 1);
  });

  it('fails when npm_config_registry is not set', async (t) => {
    const root = await projectRoot(t, {
      name: '@muirjs/proteus-js',
      version: '0.0.3',
    });

    const { code, stderr } = await runCli([root], undefined);

    assert.equal(code, 1);
    assert.equal(
      stderr,
      'Error: Set npm_config_registry to the registry to read.',
    );
  });

  it('passes a package that npm does not have', async (t) => {
    const npm = await registry(t, {});
    const root = await projectRoot(t, {
      name: '@muirjs/new-package',
      version: '0.0.3',
    });

    const { code, stderr } = await runCli([root], npm.url);

    assert.equal(code, 0, stderr);
  });

  it('fails when the registry answers with an error', async (t) => {
    const npm = await registry(t, {
      '/@muirjs%2fproteus-js': { status: 500, body: {} },
    });
    const root = await projectRoot(t, {
      name: '@muirjs/proteus-js',
      version: '0.0.3',
    });

    const { code, stderr } = await runCli([root], npm.url);

    assert.equal(code, 1);
    assert.equal(
      stderr,
      'Error: Reading @muirjs/proteus-js from the registry failed with 500.',
    );
  });

  it('fails when the registry answers with no package document', async (t) => {
    const npm = await registry(t, {
      '/@muirjs%2fproteus-js': { status: 200, body: null },
    });
    const root = await projectRoot(t, {
      name: '@muirjs/proteus-js',
      version: '0.0.3',
    });

    const { code, stderr } = await runCli([root], npm.url);

    assert.equal(code, 1);
    assert.equal(
      stderr,
      'TypeError: The registry answered with no package document.',
    );
  });

  it('fails on a manifest with no name or version', async (t) => {
    const npm = await registry(t, {});
    const root = await projectRoot(t, { name: '@muirjs/proteus-js' });

    const { code, stderr } = await runCli([root], npm.url);

    assert.equal(code, 1);
    assert.equal(
      stderr,
      'TypeError: The manifest names no package and version.',
    );
  });

  it('prints its usage when no project root is given', async () => {
    const { code, stderr } = await runCli([], 'http://127.0.0.1:9/');

    assert.equal(code, 1);
    assert.equal(
      stderr,
      'Error: Usage: node tools/eslint-rules/newest-version.cli.ts <project root>...',
    );
  });
});
