import { existsSync, mkdirSync, realpathSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

import type { Plugin, UserConfig } from 'vite';

export function muirPixieStorybookViteStrykerPlugin(): Plugin {
  return {
    name: 'muir-pixie-storybook-vite-stryker',
    config: muirPixieStorybookViteSandboxConfig,
  };
}

/**
 * In Stryker's sandbox, `node_modules` links to the project's. Vitest resolves a setup file such as Storybook's
 * through that link to its real path, which `server.fs.allow` refuses, so a Stryker worker allows the real folders.
 * A plugin's list replaces Vite's default, the workspace root, so the workspace root stays in it.
 * In the sandbox it also moves the worker's temporary folder into the sandbox (`moveTempIntoSandbox`).
 */
export async function muirPixieStorybookViteSandboxConfig(
  config: UserConfig,
): Promise<UserConfig | undefined> {
  if (process.env['STRYKER_MUTATOR_WORKER'] === undefined) {
    return undefined;
  }

  moveTempIntoSandbox(process.cwd());
  const resolvedRoot = resolve(config.root ?? process.cwd());
  const root = config.resolve?.preserveSymlinks
    ? resolvedRoot
    : realpathSync(resolvedRoot);
  const { searchForWorkspaceRoot } = await import('vite');
  const workspaceRoot = searchForWorkspaceRoot(root);
  const installed = foldersUpTo(root, workspaceRoot)
    .map((folder) => join(folder, 'node_modules'))
    .filter((nodeModules) => existsSync(nodeModules))
    .map((nodeModules) => realpathSync(nodeModules));

  return { server: { fs: { allow: [workspaceRoot, ...installed] } } };
}

// Stryker makes its sandbox with mkdtemp: `sandbox-` and six characters.
const strykerSandboxName = /^sandbox-\w{6}$/;

/**
 * Stryker kills a worker whose test runner takes over 4 s to close, before Playwright removes the browser's temporary
 * folders. In Stryker's sandbox (`sandbox-` and six characters, never in-place mode), the worker's temporary folder
 * moves into the sandbox, which Stryker deletes when the run ends.
 */
function moveTempIntoSandbox(workingDirectory: string): void {
  if (!strykerSandboxName.test(basename(workingDirectory))) {
    return;
  }

  const temp = join(workingDirectory, '.muir-tmp');
  mkdirSync(temp, { recursive: true });
  process.env['TMPDIR'] = temp;
  process.env['TEMP'] = temp;
  process.env['TMP'] = temp;
}

// Vite's workspace root is the folder itself or one that dirname reaches from it.
function foldersUpTo(folder: string, top: string): string[] {
  return folder === top
    ? [folder]
    : [folder, ...foldersUpTo(dirname(folder), top)];
}
