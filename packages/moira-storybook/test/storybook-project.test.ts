import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative } from 'node:path';
import { describe, it, type TestContext } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  muirMoiraStorybookIsStoryFile,
  muirMoiraStorybookLoaderError,
  muirMoiraStorybookLoaderTimeoutMs,
  muirMoiraStorybookParseLoaderResult,
  muirMoiraStorybookStoryFilePaths,
  muirMoiraStorybookProject,
} from '../src/storybook-project.ts';

const fixtures = fileURLToPath(new URL('fixtures/', import.meta.url));
const packageName = '@muirjs/calling-plugin';

/** A temporary root with a project `broken` whose `storybook` and `vitest/node` imports run `module`. */
function brokenStorybook(t: TestContext, module: string): string {
  const root = mkdtempSync(join(tmpdir(), 'muir-broken-storybook-'));
  t.after(() => {
    rmSync(root, { recursive: true, force: true });
  });
  const files: Readonly<Record<string, string>> = {
    'broken/package.json': '{"type":"module"}',
    'broken/.storybook/main.js': 'export default { stories: [] };\n',
    'broken/node_modules/storybook/package.json': JSON.stringify({
      name: 'storybook',
      type: 'module',
      exports: {
        './internal/core-server': './broken.js',
        './internal/server-errors': './broken.js',
      },
    }),
    'broken/node_modules/storybook/broken.js': module,
    'broken/node_modules/vitest/package.json': JSON.stringify({
      name: 'vitest',
      type: 'module',
      exports: { './node': './broken.js' },
    }),
    'broken/node_modules/vitest/broken.js': module,
  };
  Object.entries(files).forEach(([file, text]) => {
    mkdirSync(join(root, file, '..'), { recursive: true });
    writeFileSync(join(root, file), text);
  });

  return root;
}

function setup(fixture: string, root = fixtures) {
  const lines: string[] = [];
  const log = {
    info: (message: string) => lines.push(`info: ${message}`),
    warn: (message: string) => lines.push(`warn: ${message}`),
  };
  const project = muirMoiraStorybookProject(
    packageName,
    join(root, fixture, '.storybook'),
    log,
  );

  return {
    lines,
    project,
    file: (...segments: readonly string[]) =>
      join(fixtures, fixture, ...segments),
  };
}

function freshSetup(t: TestContext, fixture: string) {
  const root = mkdtempSync(join(tmpdir(), 'muir-storybook-project-'));
  t.after(() => {
    rmSync(root, { recursive: true, force: true });
  });
  cpSync(join(fixtures, fixture), join(root, fixture), { recursive: true });
  cpSync(join(fixtures, 'framework'), join(root, 'framework'), {
    recursive: true,
  });

  return setup(fixture, root);
}

function importInLoader(t: TestContext, fixture: string): void {
  const nodeOptions = process.env['NODE_OPTIONS'];
  t.after(() => {
    if (nodeOptions === undefined) {
      delete process.env['NODE_OPTIONS'];
    } else {
      process.env['NODE_OPTIONS'] = nodeOptions;
    }
  });
  process.env['NODE_OPTIONS'] = [
    nodeOptions,
    `--import=${pathToFileURL(join(fixtures, fixture, 'register.mjs')).href}`,
  ]
    .filter(Boolean)
    .join(' ');
}

describe('storybookProject', () => {
  describe('with no main file in the config folder', () => {
    it('counts a *.stories.* file as a story file', () => {
      const { project, file } = setup('no-main');

      assert.equal(
        muirMoiraStorybookIsStoryFile(
          project,
          file('src', 'Button.stories.tsx'),
        ),
        true,
      );
    });

    it('counts a *.story.* file as a story file', () => {
      const { project, file } = setup('no-main');

      assert.equal(
        muirMoiraStorybookIsStoryFile(project, file('src', 'Button.story.ts')),
        true,
      );
    });

    it('does not count a file without .stories. or .story. in its name', () => {
      const { project, file } = setup('no-main');

      assert.equal(
        muirMoiraStorybookIsStoryFile(project, file('src', 'Button.tsx')),
        false,
      );
    });

    it("does not count a *.stories.* file that Storybook's CSF indexer does not read", () => {
      const { project, file } = setup('no-main');

      assert.equal(
        muirMoiraStorybookIsStoryFile(
          project,
          file('src', 'Button.stories.cts'),
        ),
        false,
      );
    });

    it('lists the story files under the working directory, outside node_modules, as absolute paths', (t) => {
      const { project } = setup('no-main');
      const root = mkdtempSync(join(tmpdir(), 'muir-story-file-paths-'));
      t.after(() => {
        rmSync(root, { recursive: true, force: true });
      });
      for (const file of [
        ['src', 'A.stories.tsx'],
        ['src', 'A.tsx'],
        ['node_modules', 'lib', 'B.stories.tsx'],
      ]) {
        mkdirSync(join(root, ...file.slice(0, -1)), { recursive: true });
        writeFileSync(join(root, ...file), '');
      }
      const stdout = execFileSync(
        process.execPath,
        [
          ...process.execArgv,
          join(import.meta.dirname, 'support', 'story-file-paths.child.ts'),
          project.configDir,
        ],
        { cwd: root, encoding: 'utf8', windowsHide: true },
      );
      const paths: unknown = JSON.parse(
        stdout.trimEnd().split('\n').at(-1) ?? '',
      );
      assert.ok(Array.isArray(paths));

      assert.deepEqual(
        paths.map((path: unknown) => [
          typeof path === 'string' && isAbsolute(path),
          typeof path === 'string' ? relative(root, path) : path,
        ]),
        [[true, join('src', 'A.stories.tsx')]],
      );
    });

    it('names the config folder as an absolute path when given a relative one', () => {
      const { project } = setup('no-main');
      const relativeProject = muirMoiraStorybookProject(
        packageName,
        relative(process.cwd(), project.configDir),
        { info: () => undefined, warn: () => undefined },
      );

      assert.equal(relativeProject.configDir, project.configDir);
    });

    it('says once that it uses the file names', (t) => {
      const { lines, project } = freshSetup(t, 'no-main');

      assert.deepEqual(lines, [
        `info: @muirjs/calling-plugin: no Storybook main file in ${project.configDir}, so story files are guessed by the name pattern of Storybook's CSF indexer: names ending in stories or story with a .js, .jsx, .mjs, .mjsx, .ts or .tsx extension`,
      ]);
    });
  });

  it('warns, naming the error, when Storybook and its error module fail to import, and ends a loader that keeps a timer running', (t) => {
    const root = brokenStorybook(
      t,
      "setInterval(() => {}, 60_000);\nthrow new Error('broken storybook');\n",
    );

    const { lines } = setup('broken', root);

    assert.match(
      lines.find((line) => line.includes('Storybook could not load')) ?? '',
      /^warn: @muirjs\/calling-plugin: Storybook could not load .+: Error: broken storybook$/,
    );
  });

  it('throws, naming the package, the config folder, the exit code and what the loader wrote, when the loader exits early', (t) => {
    const root = brokenStorybook(
      t,
      "process.stderr.write('out of memory\\n');\nprocess.exit(3);\n",
    );

    assert.throws(() => setup('broken', root), {
      message: `${packageName}: the Storybook loader for ${join(root, 'broken', '.storybook')} exited with code 3: out of memory`,
    });
  });

  it('gives the same project for the same config folder', () => {
    const { project } = setup('globs');

    assert.equal(setup('globs').project, project);
  });

  describe('with a preview file in the config folder', () => {
    it("reads the preview's parameters.test", () => {
      const { project } = setup('preview-off');

      assert.deepEqual(project.previewTest, { restoreMocks: false });
    });

    it("reads the preview's tags", () => {
      const { project } = setup('preview-tags');

      assert.deepEqual(project.testTags.previewTags, ['!test', 'smoke']);
    });
  });

  it('reads a preview it cannot parse as unreadable, with no tags', (t) => {
    const root = mkdtempSync(join(tmpdir(), 'muir-storybook-project-'));
    t.after(() => {
      rmSync(root, { recursive: true, force: true });
    });
    mkdirSync(join(root, '.storybook'));
    writeFileSync(join(root, '.storybook', 'preview.ts'), 'export const = ;\n');

    const project = muirMoiraStorybookProject(
      packageName,
      join(root, '.storybook'),
      {
        info: () => undefined,
        warn: () => undefined,
      },
    );

    assert.deepEqual(
      [project.previewTest, project.testTags.previewTags],
      [
        {
          mockReset: 'unreadable',
          clearMocks: 'unreadable',
          restoreMocks: 'unreadable',
        },
        [],
      ],
    );
  });

  it('reads a preview it cannot read as unreadable, with no tags', (t) => {
    const root = mkdtempSync(join(tmpdir(), 'muir-storybook-project-'));
    t.after(() => {
      rmSync(root, { recursive: true, force: true });
    });
    mkdirSync(join(root, '.storybook', 'preview.ts'), { recursive: true });

    const project = muirMoiraStorybookProject(
      packageName,
      join(root, '.storybook'),
      {
        info: () => undefined,
        warn: () => undefined,
      },
    );

    assert.deepEqual(
      [project.previewTest, project.testTags.previewTags],
      [
        {
          mockReset: 'unreadable',
          clearMocks: 'unreadable',
          restoreMocks: 'unreadable',
        },
        [],
      ],
    );
  });

  it('warns once, naming a preview it cannot parse and the error', (t) => {
    const root = mkdtempSync(join(tmpdir(), 'muir-storybook-project-'));
    t.after(() => {
      rmSync(root, { recursive: true, force: true });
    });
    mkdirSync(join(root, '.storybook'));
    const preview = join(root, '.storybook', 'preview.ts');
    writeFileSync(preview, 'export const = ;\n');
    const lines: string[] = [];

    muirMoiraStorybookProject(packageName, join(root, '.storybook'), {
      info: () => undefined,
      warn: (message: string) => lines.push(message),
    });

    assert.equal(lines.length, 1);
    assert.ok(
      lines[0]?.startsWith(
        `@muirjs/calling-plugin: could not parse ${preview}, so its parameters.test is unknown and its tags are left out: SyntaxError: `,
      ),
      lines[0],
    );
  });

  describe('with a main file that lists story globs', () => {
    it('logs nothing', (t) => {
      const { lines } = freshSetup(t, 'globs');

      assert.deepEqual(lines, []);
    });

    it('counts a file the globs match as a story file', () => {
      const { project, file } = setup('globs');

      assert.equal(
        muirMoiraStorybookIsStoryFile(
          project,
          file('src', 'Button.stories.tsx'),
        ),
        true,
      );
    });

    it('matches a path whose drive letter is lower case', () => {
      const { project, file } = setup('globs');
      const path = file('src', 'Button.stories.tsx');

      assert.equal(
        muirMoiraStorybookIsStoryFile(
          project,
          path.charAt(0).toLowerCase() + path.slice(1),
        ),
        true,
      );
    });

    it('does not see the mock transformer among other plugins', () => {
      const { project } = setup('globs');

      assert.equal(project.transformer, 'not-seen');
    });

    it("reads the preview's parameters.test", () => {
      const { project } = setup('globs');

      assert.deepEqual(project.previewTest, { clearMocks: true });
    });

    it('lists only the story files that the globs match', () => {
      const { project } = setup('scan');

      assert.deepEqual(
        muirMoiraStorybookStoryFilePaths(project).map((fileName) =>
          fileName.split('/').slice(-2).join('/'),
        ),
        ['src/Listed.stories.tsx'],
      );
    });

    it('does not count a *.stories.* file outside the globs', () => {
      const { project, file } = setup('globs');

      assert.equal(
        muirMoiraStorybookIsStoryFile(
          project,
          file('other', 'Outside.stories.tsx'),
        ),
        false,
      );
    });
  });

  describe('with a main file whose globs match .mdx and .stories.cts files', () => {
    it('counts a matched .stories.cts file as a story file', () => {
      const { project, file } = setup('main-cts');

      assert.equal(
        muirMoiraStorybookIsStoryFile(
          project,
          file('src', 'Button.stories.cts'),
        ),
        true,
      );
    });

    it('does not count a matched .mdx file as a story file', () => {
      const { project, file } = setup('main-cts');

      assert.equal(
        muirMoiraStorybookIsStoryFile(project, file('src', 'Docs.mdx')),
        false,
      );
    });
  });

  describe('with the mock transformer in viteFinal', () => {
    it('sees the transformer', () => {
      const { project } = setup('transformer');

      assert.equal(project.transformer, 'seen');
    });

    it('sees the transformer inside nested plugin arrays', () => {
      const { project } = setup('transformer-nested');

      assert.equal(project.transformer, 'seen');
    });

    it('has no preview settings without a preview file', () => {
      const { project } = setup('transformer');

      assert.deepEqual(project.previewTest, {});
    });
  });

  describe('with a main.js file', () => {
    it('loads it like a main.ts file and logs nothing', (t) => {
      const { lines } = freshSetup(t, 'main-js');

      assert.deepEqual(lines, []);
    });

    it("reads a preview.js file's parameters.test", () => {
      const { project } = setup('main-js');

      assert.deepEqual(project.previewTest, { mockReset: true });
    });
  });

  describe('with a Storybook installed in the project', () => {
    it("loads the project's Storybook instead of the plugin's", () => {
      const { project, file } = setup('own-storybook');

      assert.equal(
        muirMoiraStorybookIsStoryFile(project, file('src', 'Picked.ts')),
        true,
      );
    });
  });

  describe('with a Vitest config that runs the stories', () => {
    function vitestSetup(fixture: string, configFile: string) {
      const lines: string[] = [];
      const project = muirMoiraStorybookProject(
        packageName,
        join(fixtures, fixture, '.storybook'),
        {
          info: (message: string) => lines.push(`info: ${message}`),
          warn: (message: string) => lines.push(`warn: ${message}`),
        },
        join(fixtures, fixture, configFile),
      );

      return { lines, project };
    }

    it("reads the tag filter of the config's storybookTest plugin", () => {
      const { project } = vitestSetup('vitest-tags', 'vitest.config.ts');

      assert.deepEqual(
        [
          project.testTags.include,
          project.testTags.exclude,
          project.testTags.skip,
        ],
        [['test', 'smoke'], ['flaky'], ['slow']],
      );
    });

    it('reads whether the project that runs the stories shuffles their tests', () => {
      const { project } = vitestSetup(
        'vitest-tags',
        'vitest.shuffle.config.ts',
      );

      assert.equal(project.shufflesTests, true);
    });

    it('reads that a project that sets no sequence.shuffle runs the tests in story order', () => {
      const { project } = vitestSetup('vitest-tags', 'vitest.config.ts');

      assert.equal(project.shufflesTests, false);
    });

    it('reads an empty include as no include filter', () => {
      const { project } = vitestSetup(
        'vitest-tags',
        'vitest.empty-include.config.ts',
      );

      assert.deepEqual(project.testTags.include, []);
    });

    it('counts the stories tagged test and logs nothing when no project runs storybookTest', () => {
      const { lines, project } = vitestSetup(
        'vitest-tags',
        'vitest.plain.config.ts',
      );

      assert.deepEqual(
        [
          project.testTags.include,
          project.testTags.exclude,
          project.testTags.skip,
          lines,
        ],
        [['test'], [], [], []],
      );
    });

    it('counts the stories tagged test and warns once when a tag value is not a string', () => {
      const { lines, project } = vitestSetup(
        'vitest-tags',
        'vitest.odd-tags.config.mjs',
      );

      assert.deepEqual(
        [project.testTags.include, lines],
        [
          ['test'],
          [
            'warn: @muirjs/calling-plugin: the Storybook loader wrote a tag filter of an unknown shape, so the tested stories are the stories tagged test',
          ],
        ],
      );
    });

    it('reads the tag filter of the Storybook project in test.projects', () => {
      const { project } = vitestSetup(
        'vitest-tags',
        'vitest.projects.config.ts',
      );

      assert.deepEqual(
        [
          project.testTags.include,
          project.testTags.exclude,
          project.testTags.skip,
        ],
        [['test'], ['flaky'], []],
      );
    });

    it('reads the tag filter of the Storybook project that tests the story files', () => {
      const { project } = vitestSetup(
        'vitest-tags',
        'vitest.several.config.ts',
      );

      assert.deepEqual(project.testTags.exclude, ['flaky']);
    });

    it('reads the tag filter of the Storybook project that tests the story files through a path that is not their real one', () => {
      // Storybook found no story file through a junction in the temp folder, which can be on another drive than the working directory.
      const tmp = fileURLToPath(new URL('../../../tmp/', import.meta.url));
      mkdirSync(tmp, { recursive: true });
      const root = mkdtempSync(join(tmp, 'muir-storybook-link-'));
      const linked = join(root, 'vitest-tags');

      try {
        symlinkSync(join(fixtures, 'vitest-tags'), linked, 'junction');

        const project = muirMoiraStorybookProject(
          packageName,
          join(linked, '.storybook'),
          { info: () => undefined, warn: () => undefined },
          join(linked, 'vitest.several.config.ts'),
        );

        assert.deepEqual(project.testTags.exclude, ['flaky']);
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    });

    it('reads the tag filter of the Storybook project when Storybook lists no story file', () => {
      const project = muirMoiraStorybookProject(
        packageName,
        join(fixtures, 'no-main', '.storybook'),
        { info: () => undefined, warn: () => undefined },
        join(fixtures, 'vitest-tags', 'vitest.config.ts'),
      );

      assert.deepEqual(project.testTags.exclude, ['flaky']);
    });
  });

  describe('with a Vitest config that fails to load', () => {
    it('counts the stories tagged test and warns once, naming the config and the error', () => {
      const lines: string[] = [];
      const configFile = join(
        fixtures,
        'vitest-tags',
        'vitest.broken.config.ts',
      );

      const project = muirMoiraStorybookProject(
        packageName,
        join(fixtures, 'vitest-tags', '.storybook'),
        {
          info: (message: string) => lines.push(`info: ${message}`),
          warn: (message: string) => lines.push(`warn: ${message}`),
        },
        configFile,
      );

      assert.deepEqual(
        [
          project.testTags.include,
          project.testTags.exclude,
          project.testTags.skip,
          project.shufflesTests,
        ],
        [['test'], [], [], false],
      );
      assert.equal(lines.length, 1);
      assert.ok(
        lines[0]?.startsWith(
          `warn: @muirjs/calling-plugin: Vitest could not load ${configFile}, so the tested stories are the stories tagged test: `,
        ),
        lines[0],
      );
      assert.ok(
        lines[0]?.includes(
          'vitest.broken.config.ts of the vitest-tags fixture',
        ),
        lines[0],
      );
    });

    it('counts the stories tagged test and warns once when the config file is missing', () => {
      const lines: string[] = [];
      const configFile = join(
        fixtures,
        'vitest-tags',
        'vitest.missing.config.ts',
      );

      const project = muirMoiraStorybookProject(
        packageName,
        join(fixtures, 'vitest-tags', '.storybook'),
        {
          info: (message: string) => lines.push(`info: ${message}`),
          warn: (message: string) => lines.push(`warn: ${message}`),
        },
        configFile,
      );

      assert.deepEqual(project.testTags.include, ['test']);
      assert.deepEqual(
        lines.map((line) => line.split(', so ')[0]),
        [`warn: @muirjs/calling-plugin: Vitest could not load ${configFile}`],
      );
    });
  });

  describe('without Vitest installed', () => {
    it('counts the stories tagged test and warns once that Vitest is not installed', (t) => {
      importInLoader(t, 'no-vitest');
      const lines: string[] = [];

      const project = muirMoiraStorybookProject(
        packageName,
        join(fixtures, 'no-main', '.storybook'),
        {
          info: () => undefined,
          warn: (message: string) => lines.push(`warn: ${message}`),
        },
        join(fixtures, 'vitest-tags', 'vitest.plain.config.ts'),
      );

      assert.deepEqual(
        [project.testTags.include, lines],
        [
          ['test'],
          [
            'warn: @muirjs/calling-plugin: Vitest is not installed, so the tested stories are the stories tagged test',
          ],
        ],
      );
    });
  });

  describe('with a Vitest import that fails for another reason', () => {
    it('counts the stories tagged test and warns once, naming the config and the error', (t) => {
      importInLoader(t, 'broken-vitest');
      const lines: string[] = [];
      const configFile = join(
        fixtures,
        'vitest-tags',
        'vitest.plain.config.ts',
      );

      const project = muirMoiraStorybookProject(
        packageName,
        join(fixtures, 'broken-vitest', '.storybook'),
        {
          info: () => undefined,
          warn: (message: string) => lines.push(`warn: ${message}`),
        },
        configFile,
      );

      assert.deepEqual(
        [project.testTags.include, lines],
        [
          ['test'],
          [
            `warn: @muirjs/calling-plugin: Vitest could not load ${configFile}, so the tested stories are the stories tagged test: Error: vitest/node of the broken-vitest fixture`,
          ],
        ],
      );
    });

    it('names the working folder when no Vitest config file is given', (t) => {
      importInLoader(t, 'broken-vitest');
      const lines: string[] = [];

      muirMoiraStorybookProject(
        packageName,
        join(fixtures, 'broken-vitest', '.storybook'),
        {
          info: () => undefined,
          warn: (message: string) => lines.push(`warn: ${message}`),
        },
      );

      assert.deepEqual(lines, [
        `warn: @muirjs/calling-plugin: Vitest could not load its config from ${process.cwd()}, so the tested stories are the stories tagged test: Error: vitest/node of the broken-vitest fixture`,
      ]);
    });
  });

  describe('parseLoaderResult', () => {
    it('reads a tag filter of an unknown kind as unreadable', () => {
      const { vitestTags } = muirMoiraStorybookParseLoaderResult(
        {
          kind: 'no-main',
          testTags: { kind: 'other' },
        },
        packageName,
      );

      assert.deepEqual(vitestTags, { kind: 'unreadable' });
    });

    it('reads a failed tag filter without an error message as unreadable', () => {
      const { vitestTags } = muirMoiraStorybookParseLoaderResult(
        {
          kind: 'no-main',
          testTags: { kind: 'failed' },
        },
        packageName,
      );

      assert.deepEqual(vitestTags, { kind: 'unreadable' });
    });

    it('reads a resolved shuffle that is not true as tests in story order', () => {
      const shufflesTests = [undefined, 'true', { tests: true }].map(
        (shuffle) => {
          const { vitestTags } = muirMoiraStorybookParseLoaderResult(
            {
              kind: 'no-main',
              testTags: { kind: 'resolved', shuffle },
            },
            packageName,
          );

          return vitestTags.kind === 'resolved' && vitestTags.shufflesTests;
        },
      );

      assert.deepEqual(shufflesTests, [false, false, false]);
    });

    it('throws on a result of an unknown kind', () => {
      assert.throws(
        () =>
          muirMoiraStorybookParseLoaderResult({ kind: 'other' }, packageName),
        {
          message:
            '@muirjs/calling-plugin: the Storybook loader wrote a result of an unknown shape',
        },
      );
    });
  });

  describe('with a main file that fails to load', () => {
    it('counts a *.stories.* file as a story file', () => {
      const { project, file } = setup('failing');

      assert.equal(
        muirMoiraStorybookIsStoryFile(
          project,
          file('src', 'Button.stories.tsx'),
        ),
        true,
      );
    });

    it('warns once, naming the folder and the error', (t) => {
      const { lines, project } = freshSetup(t, 'failing');

      assert.equal(lines.length, 1);
      assert.ok(
        lines[0]?.startsWith(
          `warn: @muirjs/calling-plugin: Storybook could not load ${project.configDir}, so story files are guessed by the name pattern of Storybook's CSF indexer: names ending in stories or story with a .js, .jsx, .mjs, .mjsx, .ts or .tsx extension: `,
        ),
        lines[0],
      );
      assert.ok(
        lines[0]?.includes('Error: main.ts of the failing fixture'),
        lines[0],
      );
    });

    it('leaves the stack trace out of the warning', (t) => {
      const { lines } = freshSetup(t, 'failing');

      assert.doesNotMatch(lines.join('\n'), /^\s+at /m);
    });
  });
});

describe('muirMoiraStorybookLoaderError', () => {
  it('names the time limit for a loader that timed out, and keeps the error as its cause', () => {
    const error = Object.assign(new Error('spawnSync ETIMEDOUT'), {
      code: 'ETIMEDOUT',
      status: null,
    });

    const thrown = muirMoiraStorybookLoaderError(
      packageName,
      'D:/p/.storybook',
      error,
      '',
    );

    assert.deepEqual(
      { message: thrown.message, cause: thrown.cause },
      {
        message: `${packageName}: the Storybook loader for D:/p/.storybook did not finish within ${muirMoiraStorybookLoaderTimeoutMs / 1000} s`,
        cause: error,
      },
    );
  });

  it('ends at the exit code when the loader wrote nothing but whitespace', () => {
    assert.equal(
      muirMoiraStorybookLoaderError(
        packageName,
        'D:/p/.storybook',
        { status: 1 },
        '\n',
      ).message,
      `${packageName}: the Storybook loader for D:/p/.storybook exited with code 1`,
    );
  });
});
