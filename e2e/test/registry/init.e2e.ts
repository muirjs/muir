import assert from 'node:assert/strict';
import { fork, spawn } from 'node:child_process';
import { once } from 'node:events';
import type { TestContext } from 'node:test';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';

import { muirExec } from '../../src/exec.ts';
import { muirNpmCli } from '../../src/fixture.ts';
import { muirInitKeys, type MuirInitStep } from '../../src/init-driver.ts';
import { muirPackedFiles } from '../../src/packed-files.ts';
import { muirIsRecord } from '../../src/report.ts';

const workspaceDir = join(import.meta.dirname, '..', '..', '..');
const packagesDir = join(workspaceDir, 'packages');
const configFile = join(workspaceDir, 'e2e', 'verdaccio', 'config.yml');
const npmCli = muirNpmCli(process.env, process.execPath);
const initTimeoutMs = 5 * 60_000;

/** Ends `pid` and the processes it started: on Windows a kill ends npm alone and leaves `create-stryker` running. */
function killTree(pid: number | undefined): void {
  if (pid === undefined) {
    return;
  }

  if (process.platform === 'win32') {
    spawn('taskkill', ['/T', '/F', '/PID', String(pid)], { stdio: 'ignore' });
  } else {
    process.kill(-pid);
  }
}

/** The packages `npm init stryker` installs for the two runners: each name it lists and the package that name stands for. */
const published = [
  'siryn-node-test',
  'siryn-playwright',
  'muirsiryn-nodetest',
  'muirsiryn-playwright',
];

function readManifest(packageDir: string): Record<string, unknown> {
  const manifest: unknown = JSON.parse(
    readFileSync(join(packageDir, 'package.json'), 'utf8'),
  );
  assert.ok(muirIsRecord(manifest), join(packageDir, 'package.json'));

  return manifest;
}

const strykerVersion = (() => {
  const devDependencies = readManifest(workspaceDir)['devDependencies'];
  const version = muirIsRecord(devDependencies)
    ? devDependencies['@stryker-mutator/core']
    : undefined;
  assert.equal(typeof version, 'string');

  return String(version);
})();

async function freePort(): Promise<number> {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  server.close();

  if (address === null || typeof address === 'string') {
    throw new Error(`No TCP port to listen on: ${String(address)}`);
  }

  return address.port;
}

/** Whether the registry answers its ping within a minute. */
async function answers(registry: string): Promise<boolean> {
  for (let tries = 0; tries < 120; tries += 1) {
    const ok = await fetch(`${registry}-/ping`).then(
      (response) => response.ok,
      () => false,
    );

    if (ok) {
      return true;
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  return false;
}

/** Starts a Verdaccio with the workspace's packages published to it, stopped when `t` ends, and gives back the npm environment that uses it. */
async function startRegistry(t: TestContext): Promise<{
  readonly root: string;
  readonly env: NodeJS.ProcessEnv;
}> {
  const root = mkdtempSync(join(tmpdir(), 'muir-init-e2e-'));
  const port = await freePort();
  const registry = `http://127.0.0.1:${port}/`;
  const verdaccioDir = dirname(
    createRequire(import.meta.url).resolve('verdaccio/package.json'),
  );
  const verdaccio = fork(
    join(verdaccioDir, 'bin', 'verdaccio'),
    ['--config', configFile, '--listen', `127.0.0.1:${port}`],
    {
      env: {
        ...process.env,
        VERDACCIO_STORAGE_PATH: join(root, 'storage'),
        VERDACCIO_HANDLE_KILL_SIGNALS: 'true',
      },
      stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
    },
  );
  t.after(() => {
    verdaccio.kill();
    rmSync(root, { recursive: true, force: true });
  });

  const npmrc = join(root, 'npmrc');
  // Any token: the config lets everyone publish, and npm publishes only with one.
  writeFileSync(
    npmrc,
    `registry=${registry}\n//127.0.0.1:${port}/:_authToken=muir-e2e\n`,
  );
  const env = {
    ...process.env,
    npm_config_userconfig: npmrc,
    npm_config_registry: registry,
    npm_config_cache: join(root, 'npm-cache'),
  };

  assert.ok(await answers(registry), `Verdaccio did not answer on ${registry}`);

  for (const name of published) {
    await publish(name, root, env);
  }

  return { root, env };
}

/** Publishes a copy of `packages/<name>` without `private`, which keeps the workspace's packages off npmjs until a release. */
async function publish(
  name: string,
  root: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  const source = join(packagesDir, name);
  const copy = join(root, 'publish', name);

  for (const file of await muirPackedFiles(source)) {
    mkdirSync(dirname(join(copy, file)), { recursive: true });
    cpSync(join(source, file), join(copy, file));
  }

  const manifest = Object.entries(readManifest(copy)).filter(
    ([key]) => key !== 'private',
  );
  writeFileSync(
    join(copy, 'package.json'),
    JSON.stringify(Object.fromEntries(manifest), null, 2),
  );
  const { exitCode, stderr } = await muirExec(
    process.execPath,
    [npmCli, 'publish', '--ignore-scripts'],
    { cwd: copy, env },
  );
  assert.equal(exitCode, 0, `npm publish ${name}:\n${stderr}`);
}

/** Runs `npm init stryker` in `projectDir`, answering each of `steps` as its prompt shows, and gives back what it printed. */
async function init(
  projectDir: string,
  steps: readonly MuirInitStep[],
  env: NodeJS.ProcessEnv,
): Promise<{ readonly exitCode: number | null; readonly printed: string }> {
  const child = spawn(
    process.execPath,
    [npmCli, 'init', `stryker@${strykerVersion}`, '--yes'],
    {
      cwd: projectDir,
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
      // Its own process group on POSIX, so killTree can end what it starts.
      detached: process.platform !== 'win32',
      windowsHide: true,
    },
  );
  let printed = '';
  let since = 0;
  let stepIndex = 0;
  // An arrow key waits for the prompt to redraw, or for a quiet second at the end of a list that does not wrap, so a
  // press is never counted twice.
  let pressedAt: number | undefined;
  let presses = 0;
  const maxPresses = 60;

  const answer = (): void => {
    const step = steps[stepIndex];

    if (
      step === undefined ||
      (pressedAt !== undefined && Date.now() - pressedAt < 1000)
    ) {
      return;
    }

    const keys = muirInitKeys(printed.slice(since), step);

    if (keys === undefined) {
      return;
    }

    if (keys === '\r') {
      since = printed.length;
      stepIndex += 1;
      presses = 0;
      pressedAt = undefined;
    } else if (presses === maxPresses) {
      // A choice the list does not hold would keep the cursor moving.
      killTree(child.pid);

      return;
    } else {
      presses += 1;
      pressedAt = Date.now();
    }

    child.stdin.write(keys);
  };
  const onOutput = (chunk: Buffer): void => {
    printed += chunk.toString();
    pressedAt = undefined;
    answer();
  };

  child.stdout.on('data', onOutput);
  child.stderr.on('data', onOutput);
  const poll = setInterval(answer, 250);
  const timer = setTimeout(() => {
    killTree(child.pid);
  }, initTimeoutMs);
  const exitCode = await new Promise<number | null>((resolve) => {
    child.on('exit', resolve);
  });
  clearInterval(poll);
  clearTimeout(timer);

  return {
    exitCode,
    printed: `${printed}\n[answered ${stepIndex} of ${steps.length} prompts]`,
  };
}

/**
 * Runs `npm init stryker` against the registry and picks the runner `alias` names. Gives back the config keys the
 * alias's `initStrykerConfig` sets and whether the alias and Stryker were installed, beside what they should be.
 */
async function initWith(
  alias: string,
  { root, env }: { readonly root: string; readonly env: NodeJS.ProcessEnv },
): Promise<{
  readonly projectDir: string;
  readonly actual: unknown;
  readonly expected: unknown;
}> {
  const manifest = readManifest(join(packagesDir, alias));
  const aliasName = String(manifest['name']);
  const initConfig = manifest['initStrykerConfig'];
  assert.ok(muirIsRecord(initConfig), `${alias} has an initStrykerConfig`);
  const projectDir = join(root, alias);
  mkdirSync(projectDir);
  writeFileSync(
    join(projectDir, 'package.json'),
    JSON.stringify({ name: 'init-e2e', version: '1.0.0', private: true }),
  );

  const { exitCode, printed } = await init(
    projectDir,
    [
      {
        prompt: 'Are you using one of these frameworks?',
        select: 'None/other',
      },
      {
        prompt: 'Which test runner do you want to use?',
        select: aliasName,
      },
      { prompt: 'What build command should be executed', enter: true },
      { prompt: 'Which reporter(s) do you want to use?', enter: true },
      {
        prompt: 'Which package manager do you want to use?',
        select: 'npm',
      },
      {
        prompt: 'What file type do you want for your config file?',
        select: 'JSON',
      },
    ],
    env,
  );
  assert.equal(exitCode, 0, printed);

  const config = readManifest(projectDir);
  const strykerConfig: unknown = JSON.parse(
    readFileSync(join(projectDir, 'stryker.config.json'), 'utf8'),
  );
  const devDependencies = config['devDependencies'];
  assert.ok(muirIsRecord(strykerConfig));
  assert.ok(muirIsRecord(devDependencies));

  return {
    projectDir,
    actual: {
      config: Object.fromEntries(
        Object.keys(initConfig).map((key) => [key, strykerConfig[key]]),
      ),
      installed: [aliasName, '@stryker-mutator/core'].map(
        (name) => name in devDependencies,
      ),
    },
    expected: { config: initConfig, installed: [true, true] },
  };
}

/**
 * Adds a function with a test that kills each of its mutants to the project in `projectDir`, runs Stryker there with
 * the config init wrote, unedited, and gives back its exit code and the score its clear-text table shows.
 */
async function runWithInitConfig(
  projectDir: string,
  env: NodeJS.ProcessEnv,
): Promise<{ readonly exitCode: number | null; readonly score: string }> {
  mkdirSync(join(projectDir, 'src'));
  mkdirSync(join(projectDir, 'test'));
  writeFileSync(
    join(projectDir, 'src', 'sum.mjs'),
    'export function sum(a, b) {\n  return a + b;\n}\n',
  );
  writeFileSync(
    join(projectDir, 'test', 'sum.test.mjs'),
    [
      "import assert from 'node:assert/strict';",
      "import { test } from 'node:test';",
      "import { sum } from '../src/sum.mjs';",
      '',
      "test('sum', () => {",
      '  assert.equal(sum(1, 2), 3);',
      '});',
      '',
    ].join('\n'),
  );
  const { exitCode, stdout, stderr } = await muirExec(
    process.execPath,
    [npmCli, 'exec', '--', 'stryker', 'run'],
    {
      cwd: projectDir,
      // Plain text, so the score reads from the table.
      env: { ...env, NO_COLOR: '1', FORCE_COLOR: '0' },
      timeoutMs: initTimeoutMs,
    },
  );

  return {
    exitCode,
    score:
      /All files\s*\|\s*([\d.]+)/.exec(stdout)?.[1] ?? `${stdout}\n${stderr}`,
  };
}

describe('npm init stryker with the workspace packages in a registry', () => {
  // One registry for both runners: publishing takes most of the time.
  it('lists each runner and writes an init config that runs unedited', async (t) => {
    const registry = await startRegistry(t);
    const nodeTest = await initWith('muirsiryn-nodetest', registry);
    const playwright = await initWith('muirsiryn-playwright', registry);
    // The Playwright runner needs a browser and a web app to run; the node:test one runs here.
    const run = await runWithInitConfig(nodeTest.projectDir, registry.env);

    assert.deepEqual(
      [nodeTest.actual, playwright.actual],
      [nodeTest.expected, playwright.expected],
    );
    assert.deepEqual(run, { exitCode: 0, score: '100.00' });
  });
});
