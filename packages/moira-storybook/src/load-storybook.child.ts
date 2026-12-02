import { realpathSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { muirMoiraStorybookIsRecord } from './is-record.ts';
import type {
  MuirMoiraStorybookLoaderResult,
  MuirMoiraStorybookLoaderTestTags,
  MuirMoiraStorybookLoadResult,
} from './loader-result.ts';
import { muirMoiraStorybookField } from './node-field.ts';

const [configDir, resultFile, vitestConfigFile] = process.argv.slice(2);

if (configDir === undefined || resultFile === undefined) {
  throw new Error(
    // Stryker disable next-line StringLiteral: storybook-project.ts always passes both arguments and ignores the child's output, so no package user sees this message
    'Usage: load-storybook.child <configDir> <resultFile> [vitestConfigFile]',
  );
}

const projectDir = resolve(configDir, '..');
const child = import.meta.url;
const project = pathToFileURL(join(projectDir, 'package.json')).href;

// Not module.register(), which Node.js 26 deprecates (DEP0205).
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL === child) {
      try {
        return nextResolve(specifier, { ...context, parentURL: project });
      } catch {
        return nextResolve(specifier, { ...context, parentURL: child });
      }
    }

    return nextResolve(specifier, context);
  },
});

const storybook = await load(configDir, projectDir);
const result: MuirMoiraStorybookLoaderResult = {
  ...storybook,
  testTags: await testTags(
    vitestConfigFile,
    storybook.kind === 'loaded' ? storybook.storyFiles : [],
  ),
};

writeFileSync(resultFile, JSON.stringify(result));
// A timer or socket that main.ts, a preset or Vitest leaves open would keep the process alive. An exit while the
// process still finishes work hung at times, so it gets that time to end by itself first.
// Stryker disable next-line MuirProteusNodeTimerDelay: the delay only gives the process time to end; 1 ms more or less changes no result
setTimeout(() => process.exit(0), 2000).unref();

/** Storybook 10.6.5 addon-vitest: storybookTest() puts the tag filter in its project's test.env (vitest-plugin/index.ts 424-426). */
async function testTags(
  configFile: string | undefined,
  storyFiles: readonly string[],
): Promise<MuirMoiraStorybookLoaderTestTags> {
  // Only the Vitest CLI sets VITEST, and storybookTest() returns no plugins without it.
  process.env['VITEST'] = 'true';
  process.env['STORYBOOK_DISABLE_TELEMETRY'] = '1';

  try {
    const vitestNode = await import('vitest/node').catch((error: unknown) => {
      if (isMissingModule(error)) {
        return undefined;
      }

      throw error;
    });

    if (vitestNode === undefined) {
      return { kind: 'no-vitest' };
    }

    const vitest = await vitestNode.createVitest({
      config: configFile,
      watch: false,
    });

    try {
      // Storybook 10.6.5 addon-vitest vitest-manager.ts 612 finds its projects by this key.
      const storybookProjects = vitest.projects.filter(
        (project) =>
          muirMoiraStorybookField(project.config.env, '__STORYBOOK_URL__') !==
          undefined,
      );
      // Not realpathSync.native, which throws on a RAM disk and gives a mapped drive's UNC path (Vite 8.3.5 utils.ts safeRealpathSync).
      const realStoryFiles = storyFiles.map((file) => realpathSync(file));
      const config = (
        storybookProjects.find((project) =>
          realStoryFiles.some((file) => project.matchesTestGlob(file)),
        ) ?? storybookProjects[0]
      )?.config;
      const env: unknown = config?.env;

      return {
        kind: 'resolved',
        // Vitest 5.1.0 resolveConfig.ts 850-853 resolves `sequence.shuffle` to whether it shuffles tests.
        shuffle: config?.sequence.shuffle,
        include: muirMoiraStorybookField(env, '__VITEST_INCLUDE_TAGS__'),
        exclude: muirMoiraStorybookField(env, '__VITEST_EXCLUDE_TAGS__'),
        skip: muirMoiraStorybookField(env, '__VITEST_SKIP_TAGS__'),
      };
    } finally {
      await vitest.close();
    }
  } catch (error) {
    return { kind: 'failed', error: withoutStack(error) };
  }
}

function isMissingModule(error: unknown): boolean {
  return (
    error instanceof Error &&
    'code' in error &&
    error.code === 'ERR_MODULE_NOT_FOUND'
  );
}

function withoutStack(error: unknown): string {
  return String(error)
    .split('\n')
    .filter((line) => !/^\s+at /.test(line))
    .join('\n');
}

async function load(
  configDir: string,
  projectDir: string,
): Promise<MuirMoiraStorybookLoadResult> {
  try {
    const { experimental_loadStorybook, getStoriesPathsFromConfig } =
      await import('storybook/internal/core-server');
    const { presets } = await experimental_loadStorybook({
      configDir,
      packageJson: {},
    });
    const storyFiles = await getStoriesPathsFromConfig({
      stories: await presets.apply('stories', []),
      configDir,
      workingDir: process.cwd(),
    });
    const viteConfig: unknown = await presets.apply('viteFinal', {
      root: projectDir,
    });
    const plugins =
      muirMoiraStorybookIsRecord(viteConfig) &&
      Array.isArray(viteConfig['plugins'])
        ? viteConfig['plugins'].flat(Infinity)
        : [];
    const pluginNames = plugins.flatMap((plugin: unknown) =>
      muirMoiraStorybookIsRecord(plugin) && typeof plugin['name'] === 'string'
        ? [plugin['name']]
        : [],
    );

    return { kind: 'loaded', storyFiles, pluginNames };
  } catch (error) {
    // The import fails too when Storybook itself does not import.
    const serverErrors = await import('storybook/internal/server-errors').catch(
      () => undefined,
    );

    return serverErrors !== undefined &&
      error instanceof serverErrors.MainFileMissingError
      ? { kind: 'no-main' }
      : { kind: 'failed', error: withoutStack(error) };
  }
}
