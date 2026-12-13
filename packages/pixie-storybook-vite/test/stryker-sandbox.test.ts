import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { type TestContext, describe, it } from 'node:test';

import { normalizePath, resolveConfig } from 'vite';

import {
  muirPixieStorybookViteSandboxConfig,
  muirPixieStorybookViteStrykerPlugin,
} from '../src/stryker-sandbox.ts';

const workerVariable = 'STRYKER_MUTATOR_WORKER';

/**
 * Sets the worker variable for one test. A Stryker run of this package starts the tests in its own sandbox, where the
 * sandbox config also moves the temporary folder, so the temporary folder variables are put back too.
 */
function setWorker(t: TestContext, value: string | undefined): void {
  const names = [workerVariable, 'TMPDIR', 'TEMP', 'TMP'];
  const previous = names.map((name): [string, string | undefined] => [
    name,
    process.env[name],
  ]);

  if (value === undefined) {
    Reflect.deleteProperty(process.env, workerVariable);
  } else {
    process.env[workerVariable] = value;
  }

  t.after(() => {
    for (const [name, before] of previous) {
      if (before === undefined) {
        Reflect.deleteProperty(process.env, name);
      } else {
        process.env[name] = before;
      }
    }
  });
}

/**
 * A workspace like Stryker's sandbox: its `node_modules` links to another folder, the project's own.
 */
function linkedWorkspace(t: TestContext): {
  workspace: string;
  installed: string;
} {
  const workspace = folderIn(t, 'sandbox');
  const installed = join(dirname(workspace), 'project', 'node_modules');
  mkdirSync(installed, { recursive: true });
  writeFileSync(join(workspace, 'package.json'), '{ "workspaces": [] }');
  symlinkSync(installed, join(workspace, 'node_modules'), 'junction');

  return { workspace, installed };
}

function allowList(
  config: Awaited<ReturnType<typeof muirPixieStorybookViteSandboxConfig>>,
): string[] {
  return config?.server?.fs?.allow ?? [];
}

/** The last line a child script in `support` prints when it runs in `cwd`, with `env` added to this process's. */
function childOutput(
  script: string,
  cwd: string,
  env: NodeJS.ProcessEnv,
  args: string[] = [],
): string {
  const stdout = execFileSync(
    process.execPath,
    [
      ...process.execArgv,
      join(import.meta.dirname, 'support', script),
      ...args,
    ],
    {
      cwd,
      encoding: 'utf8',
      env: { ...process.env, ...env },
      windowsHide: true,
    },
  );

  return stdout.trimEnd().split('\n').at(-1) ?? '';
}

/** The allow list of a Stryker worker that runs in `cwd` with the given Vite config. */
function allowListIn(cwd: string, config: object): unknown {
  return JSON.parse(
    childOutput('allow-list.child.ts', cwd, { [workerVariable]: '1' }, [
      JSON.stringify(config),
    ]),
  );
}

/** The temporary folder variables of a process that runs the sandbox config in `cwd`, with `env` added to its own. */
function tempVariablesIn(cwd: string, env: NodeJS.ProcessEnv): unknown {
  return JSON.parse(childOutput('temp-dir.child.ts', cwd, env));
}

/** A folder with the given name, in a folder of its own. */
function folderIn(t: TestContext, name: string): string {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'muir-stryker-')));
  t.after(() => {
    rmSync(folder, { recursive: true, force: true });
  });
  const sandbox = join(folder, name);
  mkdirSync(sandbox);

  return sandbox;
}

describe('muirPixieStorybookViteStrykerPlugin', () => {
  it('is named muir-pixie-storybook-vite-stryker', () => {
    assert.equal(
      muirPixieStorybookViteStrykerPlugin().name,
      'muir-pixie-storybook-vite-stryker',
    );
  });

  it('sets the sandbox config as Vite resolves its config', () => {
    assert.equal(
      muirPixieStorybookViteStrykerPlugin().config,
      muirPixieStorybookViteSandboxConfig,
    );
  });

  it("adds its folders to the user's own allow list in a Stryker worker", async (t) => {
    setWorker(t, '1');
    const { workspace, installed } = linkedWorkspace(t);

    const { server } = await resolveConfig(
      {
        root: workspace,
        configFile: false,
        logLevel: 'silent',
        plugins: [muirPixieStorybookViteStrykerPlugin()],
        server: { fs: { allow: ['src'] } },
      },
      'serve',
    );

    assert.deepEqual(
      server.fs.allow.slice(0, 3),
      [join(workspace, 'src'), workspace, installed].map(normalizePath),
    );
  });
});

describe('sandboxConfig', () => {
  it("moves a Stryker worker's temporary folder into Stryker's sandbox", (t) => {
    const sandbox = folderIn(t, 'sandbox-a1B2c3');
    const temp = join(sandbox, '.muir-tmp');

    assert.deepEqual(
      {
        variables: tempVariablesIn(sandbox, { [workerVariable]: '1' }),
        exists: existsSync(temp),
      },
      { variables: { TMPDIR: temp, TEMP: temp, TMP: temp }, exists: true },
    );
  });

  for (const { name, reason } of [
    { name: 'project', reason: "as in Stryker's in-place mode" },
    { name: 'my-sandbox-a1B2c3', reason: 'which only ends like a sandbox' },
    { name: 'sandbox-a1B2c3x', reason: 'which only starts like a sandbox' },
  ]) {
    it(`keeps a Stryker worker's temporary folder in a folder named ${name}, ${reason}`, (t) => {
      const project = folderIn(t, name);
      const temp = folderIn(t, 'temp');
      const variables = { TMPDIR: temp, TEMP: temp, TMP: temp };

      assert.deepEqual(
        {
          variables: tempVariablesIn(project, {
            [workerVariable]: '1',
            ...variables,
          }),
          created: existsSync(join(project, '.muir-tmp')),
        },
        { variables, created: false },
      );
    });
  }

  it('changes nothing outside a Stryker worker', async (t) => {
    setWorker(t, undefined);

    assert.equal(
      await muirPixieStorybookViteSandboxConfig({ root: process.cwd() }),
      undefined,
    );
  });

  it("allows the real folder of the workspace's linked node_modules in a Stryker worker", async (t) => {
    setWorker(t, '1');
    const { workspace, installed } = linkedWorkspace(t);

    const allow = allowList(
      await muirPixieStorybookViteSandboxConfig({ root: workspace }),
    );

    assert.ok(allow.includes(installed), `${installed} in ${allow.join(', ')}`);
  });

  it('keeps the workspace root, which Vite allows only while no plugin sets an allow list', async (t) => {
    setWorker(t, '1');
    const { workspace } = linkedWorkspace(t);

    const allow = allowList(
      await muirPixieStorybookViteSandboxConfig({ root: workspace }),
    );

    assert.ok(allow.includes(workspace), `${workspace} in ${allow.join(', ')}`);
  });

  it('keeps the workspace root when the Vite root is a package inside it', async (t) => {
    setWorker(t, '1');
    const { workspace } = linkedWorkspace(t);
    const packageRoot = join(workspace, 'packages', 'app');
    mkdirSync(join(packageRoot, 'node_modules'), { recursive: true });
    writeFileSync(join(packageRoot, 'package.json'), '{}');

    const allow = allowList(
      await muirPixieStorybookViteSandboxConfig({ root: packageRoot }),
    );

    assert.ok(allow.includes(workspace), `${workspace} in ${allow.join(', ')}`);
  });

  it('allows no node_modules above the workspace root', async (t) => {
    setWorker(t, '1');
    const { workspace, installed } = linkedWorkspace(t);
    mkdirSync(join(workspace, '..', 'node_modules'));

    const allow = allowList(
      await muirPixieStorybookViteSandboxConfig({ root: workspace }),
    );

    assert.deepEqual(allow, [workspace, installed]);
  });

  it('takes the working directory as the root when the config names none', (t) => {
    const { workspace, installed } = linkedWorkspace(t);

    assert.deepEqual(allowListIn(workspace, {}), [workspace, installed]);
  });

  it('resolves a relative Vite root from the working directory, as Vite does', (t) => {
    const { workspace, installed } = linkedWorkspace(t);
    mkdirSync(join(workspace, 'packages', 'app'), { recursive: true });
    writeFileSync(join(workspace, 'packages', 'app', 'package.json'), '{}');

    assert.deepEqual(allowListIn(workspace, { root: 'packages/app' }), [
      workspace,
      installed,
    ]);
  });

  it('takes the real path of a Vite root that is a link, as Vite does', async (t) => {
    setWorker(t, '1');
    const { workspace, installed } = linkedWorkspace(t);
    const link = join(dirname(workspace), 'link');
    symlinkSync(workspace, link, 'junction');

    const allow = allowList(
      await muirPixieStorybookViteSandboxConfig({ root: link }),
    );

    assert.deepEqual(allow, [workspace, installed]);
  });

  it('keeps a Vite root that is a link when the config preserves symlinks, as Vite does', async (t) => {
    setWorker(t, '1');
    const { workspace, installed } = linkedWorkspace(t);
    const link = join(dirname(workspace), 'link');
    symlinkSync(workspace, link, 'junction');

    const allow = allowList(
      await muirPixieStorybookViteSandboxConfig({
        root: link,
        resolve: { preserveSymlinks: true },
      }),
    );

    assert.deepEqual(allow, [link, installed]);
  });

  it("allows the workspace's linked node_modules when the Vite root is a package with none of its own", async (t) => {
    setWorker(t, '1');
    const { workspace, installed } = linkedWorkspace(t);
    const packageRoot = join(workspace, 'packages', 'app');
    mkdirSync(packageRoot, { recursive: true });
    writeFileSync(join(packageRoot, 'package.json'), '{}');

    const allow = allowList(
      await muirPixieStorybookViteSandboxConfig({ root: packageRoot }),
    );

    assert.ok(allow.includes(installed), `${installed} in ${allow.join(', ')}`);
  });
});
