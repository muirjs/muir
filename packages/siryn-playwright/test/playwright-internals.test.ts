import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { it } from 'node:test';

import { muirTestEach } from '@muirjs/madrox-node-test';

import {
  muirSirynPlaywrightInstrumentationOf,
  muirSirynPlaywrightIsSerialSuite,
  muirSirynPlaywrightVersion,
  muirSirynPlaywrightProbeInternals,
  muirSirynPlaywrightRaiseRetries,
  muirSirynPlaywrightRunningSlotOf,
  muirSirynPlaywrightSupportsPlaywright,
  muirSirynPlaywrightTestRunnerMethods,
  muirSirynPlaywrightWorkerEntry,
} from '../src/playwright-internals.ts';
import { muirSirynPlaywrightMoveWebServers } from '../src/server-ports.ts';
import { thrownMessage } from './support/doubles.ts';

const src = new URL('../src/', import.meta.url);
const noServer = {
  url: undefined,
  port: undefined,
  ignoreHTTPSErrors: false,
  reuseExistingServer: false,
  setsNodeOptions: false,
};

function fakeModules(
  methods: readonly string[] = muirSirynPlaywrightTestRunnerMethods,
  answers: Readonly<Record<string, unknown>> = {},
  keepsOverrides = true,
) {
  class TestRunner {
    readonly _configCLIOverrides: unknown;

    constructor(_location: unknown, overrides: unknown) {
      this._configCLIOverrides = keepsOverrides ? overrides : undefined;
    }
  }
  Object.assign(
    TestRunner.prototype,
    Object.fromEntries(
      methods.map((method) => [method, () => Promise.resolve(answers[method])]),
    ),
  );

  return {
    runner: {
      testRunner: { TestRunner },
      projectUtils: {
        filterProjects: () => [],
        buildProjectsClosure: () => new Map(),
      },
    },
    common: {
      configLoader: { resolveConfigLocation: () => ({}) },
    },
    coreBundle: {
      utils: { isURLAvailable: () => Promise.resolve(true) },
    },
  };
}

it('the runner supports Playwright 1.63 and later 1.x releases', () => {
  assert.equal(muirSirynPlaywrightSupportsPlaywright('1.62.9'), false);
  assert.equal(muirSirynPlaywrightSupportsPlaywright('1.63.0'), true);
  assert.equal(muirSirynPlaywrightSupportsPlaywright('1.99.0'), true);
  assert.equal(muirSirynPlaywrightSupportsPlaywright('2.0.0'), false);
  assert.equal(muirSirynPlaywrightSupportsPlaywright('0.70.0'), false);
  assert.equal(muirSirynPlaywrightSupportsPlaywright('1'), false);
});

it("Playwright's version is read from its package.json, and one that is no string fails loudly", () => {
  const requireManifest =
    (manifest: unknown) =>
    (id: string): unknown => {
      assert.equal(id, 'playwright/package.json');

      return manifest;
    };

  assert.equal(
    muirSirynPlaywrightVersion(requireManifest({ version: '1.64.1' })),
    '1.64.1',
  );
  const malformed = [{ version: 1 }, {}, null];

  assert.deepEqual(
    malformed.map((manifest) =>
      thrownMessage(() =>
        muirSirynPlaywrightVersion(requireManifest(manifest)),
      ),
    ),
    malformed.map(
      () =>
        'Playwright changed the internals this runner calls (playwright/package.json with a string version).',
    ),
  );
});

it("the worker entry is Playwright's workerProcessEntry.js, by either path separator", () => {
  assert.equal(
    muirSirynPlaywrightWorkerEntry.test(
      '/app/node_modules/playwright/lib/worker/workerProcessEntry.js',
    ),
    true,
  );
  assert.equal(
    muirSirynPlaywrightWorkerEntry.test(
      'C:\\app\\node_modules\\playwright\\lib\\worker\\workerProcessEntry.js',
    ),
    true,
  );
  assert.equal(
    muirSirynPlaywrightWorkerEntry.test(
      '/app/node_modules/playwright/lib/worker/workerProcessEntry.js.map',
    ),
    false,
  );
});

it('the probe accepts the internals the runner calls', () => {
  const playwright = muirSirynPlaywrightProbeInternals('1.63.0', fakeModules());

  assert.equal(playwright.version, '1.63.0');
  assert.equal(typeof playwright.createTestRunner, 'function');
});

it('the probe names every internal when one is missing', () => {
  const missingMethod = fakeModules(
    muirSirynPlaywrightTestRunnerMethods.filter(
      (method) => method !== 'stopTests',
    ),
  );
  const missingLoader = { ...fakeModules(), common: {} };
  const missingUtil = {
    ...fakeModules(),
    coreBundle: { utils: {} },
  };
  const missingRunner = { ...fakeModules(), runner: {} };
  const missingProjectUtil = (name: string) => {
    const modules = fakeModules();

    return {
      ...modules,
      runner: {
        ...modules.runner,
        projectUtils: { ...modules.runner.projectUtils, [name]: undefined },
      },
    };
  };

  const messages = [
    missingMethod,
    missingLoader,
    missingUtil,
    missingRunner,
    missingProjectUtil('filterProjects'),
    missingProjectUtil('buildProjectsClosure'),
  ].map((modules) =>
    thrownMessage(() => muirSirynPlaywrightProbeInternals('1.99.0', modules)),
  );

  assert.deepEqual(
    messages.filter(
      (message) =>
        !/^Playwright 1\.99\.0 changed the internals this runner calls \(playwright\/lib\/runner TestRunner with initialize, .*stopTests, and projectUtils filterProjects and buildProjectsClosure; playwright\/lib\/common configLoader; playwright-core coreBundle isURLAvailable\)\.$/.test(
          message ?? '',
        ),
    ),
    [],
  );
});

it('the probe names every internal when a module or a step on the path to an internal is not an object', () => {
  const arrowRunner = () => undefined;

  const messages = [
    { ...fakeModules(), runner: undefined },
    { ...fakeModules(), common: undefined },
    { ...fakeModules(), coreBundle: undefined },
    { ...fakeModules(), coreBundle: {} },
    { ...fakeModules(), runner: { testRunner: { TestRunner: arrowRunner } } },
  ].map((modules) =>
    thrownMessage(() => muirSirynPlaywrightProbeInternals('1.99.0', modules)),
  );

  assert.deepEqual(
    messages.filter(
      (message) =>
        !/^Playwright 1\.99\.0 changed the internals this runner calls \(playwright\/lib\/runner TestRunner with initialize, /.test(
          message ?? '',
        ),
    ),
    [],
  );
});

it("the probe's URL check passes the URL and the HTTPS flag on, and counts only true as available", async () => {
  const calls: unknown[][] = [];
  const answering = (answer: unknown) => ({
    ...fakeModules(),
    coreBundle: {
      utils: {
        isURLAvailable: (...args: unknown[]) => {
          calls.push(args);

          return Promise.resolve(answer);
        },
      },
    },
  });
  const url = new URL('http://localhost:3000');

  assert.equal(
    await muirSirynPlaywrightProbeInternals(
      '1.63.0',
      answering(true),
    ).isURLAvailable(url, true),
    true,
  );
  assert.equal(
    await muirSirynPlaywrightProbeInternals(
      '1.63.0',
      answering('yes'),
    ).isURLAvailable(url, false),
    false,
  );
  assert.deepEqual(calls, [
    [url, true],
    [url, false],
  ]);
});

function testRunnerAnswering(answers: Readonly<Record<string, unknown>>) {
  return muirSirynPlaywrightProbeInternals(
    '1.99.0',
    fakeModules(muirSirynPlaywrightTestRunnerMethods, answers),
  ).createTestRunner(undefined, {});
}

function statusCalls(runner: Awaited<ReturnType<typeof testRunnerAnswering>>) {
  return {
    listTests: () => runner.listTests({}, {}),
    runGlobalSetup: () => runner.runGlobalSetup([]),
    runTests: () => runner.runTests({}, { locations: [] }),
  };
}

it('the test runner resolves loadConfig to the project and web server fields the runner reads', async () => {
  const runner = await testRunnerAnswering({
    loadConfig: {
      projects: [
        {
          default: true,
          expect: { timeout: 5, toPass: {} },
          project: { name: 'a', timeout: 1, retries: 2 },
          deps: [],
        },
        {
          default: false,
          expect: {},
          project: { name: 'b', timeout: 0, retries: 0 },
        },
        { default: true, project: { name: 'c', timeout: 2, retries: 0 } },
      ],
      webServers: [
        {
          url: 'http://localhost:3000',
          port: 3000,
          ignoreHTTPSErrors: true,
          reuseExistingServer: true,
          env: { NODE_OPTIONS: '--inspect' },
          command: 'serve',
        },
        {},
      ],
      workers: 1,
    },
  });

  assert.deepEqual(await runner.loadConfig(), {
    projects: [
      {
        default: true,
        expect: { timeout: 5 },
        project: { name: 'a', timeout: 1, retries: 2 },
      },
      {
        default: false,
        expect: { timeout: undefined },
        project: { name: 'b', timeout: 0, retries: 0 },
      },
      {
        default: true,
        expect: undefined,
        project: { name: 'c', timeout: 2, retries: 0 },
      },
    ],
    webServers: [
      {
        url: 'http://localhost:3000',
        port: 3000,
        ignoreHTTPSErrors: true,
        reuseExistingServer: true,
        setsNodeOptions: true,
      },
      { ...noServer, url: undefined, port: undefined },
    ],
  });
});

it("the test runner reads each project's use.baseURL", async () => {
  const runner = await testRunnerAnswering({
    loadConfig: {
      projects: [
        {
          default: true,
          project: {
            name: 'a',
            timeout: 1,
            retries: 0,
            use: { baseURL: 'http://localhost:3000', headless: true },
          },
        },
        { default: true, project: { name: 'b', timeout: 1, retries: 0 } },
      ],
      webServers: [],
    },
  });

  const { projects } = await runner.loadConfig();

  assert.deepEqual(
    projects.map(({ baseURL }) => baseURL),
    ['http://localhost:3000', undefined],
  );
});

it('a use.baseURL that is no string counts as unset', async () => {
  const runner = await testRunnerAnswering({
    loadConfig: {
      projects: [
        {
          default: true,
          project: {
            name: 'a',
            timeout: 1,
            retries: 0,
            use: { baseURL: null },
          },
        },
      ],
      webServers: [],
    },
  });

  const { projects } = await runner.loadConfig();

  assert.deepEqual(
    projects.map(({ baseURL }) => baseURL),
    [undefined],
  );
});

it('the test runner reads loaded config values the way Playwright does: a numeric string port, and default and ignoreHTTPSErrors by truthiness', async () => {
  const runner = await testRunnerAnswering({
    loadConfig: {
      projects: [
        { default: 'yes', project: { name: 'a', timeout: 1, retries: 0 } },
        { default: 0, project: { name: 'b', timeout: 1, retries: 0 } },
      ],
      webServers: [
        {
          port: '3000',
          ignoreHTTPSErrors: 1,
          reuseExistingServer: 'yes',
          env: { PORT: '3000', NODE_OPTIONS: undefined },
        },
        { port: 4000, ignoreHTTPSErrors: '', reuseExistingServer: 0, env: 1 },
      ],
    },
  });

  assert.deepEqual(await runner.loadConfig(), {
    projects: [
      {
        default: true,
        expect: undefined,
        project: { name: 'a', timeout: 1, retries: 0 },
      },
      {
        default: false,
        expect: undefined,
        project: { name: 'b', timeout: 1, retries: 0 },
      },
    ],
    webServers: [
      {
        ...noServer,
        port: 3000,
        ignoreHTTPSErrors: true,
        reuseExistingServer: true,
      },
      { ...noServer, port: 4000 },
    ],
  });
});

it('the test runner reads what Playwright runs though its types refuse it: a falsy port or url as none, any port next to a url as the port of that url, a URL object as its string, a null expect.timeout as none', async () => {
  const runner = await testRunnerAnswering({
    loadConfig: {
      projects: [
        {
          default: true,
          expect: { timeout: null },
          project: { name: 'a', timeout: 1, retries: 0 },
        },
      ],
      webServers: [
        { port: '' },
        { port: null },
        { port: false },
        { port: 0 },
        { url: null },
        { url: new URL('http://127.0.0.1:41234/') },
        { url: 'http://localhost:3000/health', port: null },
        { url: 'http://localhost/health', port: false },
      ],
    },
  });

  assert.deepEqual(await runner.loadConfig(), {
    projects: [
      {
        default: true,
        expect: { timeout: undefined },
        project: { name: 'a', timeout: 1, retries: 0 },
      },
    ],
    webServers: [
      noServer,
      noServer,
      noServer,
      noServer,
      noServer,
      { ...noServer, url: 'http://127.0.0.1:41234/' },
      { ...noServer, url: 'http://localhost:3000/health', port: 3000 },
      { ...noServer, url: 'http://localhost/health', port: 0 },
    ],
  });
});

function testRunnerSelecting(
  projectUtils: Readonly<Record<string, (...args: unknown[]) => unknown>>,
  projects: readonly unknown[],
) {
  const modules = fakeModules(muirSirynPlaywrightTestRunnerMethods, {
    loadConfig: { projects, webServers: [] },
  });

  return muirSirynPlaywrightProbeInternals('1.99.0', {
    ...modules,
    runner: { ...modules.runner, projectUtils },
  }).createTestRunner(undefined, {});
}

it("the projects a run runs are the loaded projects in Playwright's closure of its filterProjects, given no names for an empty list as runTests gives it", async () => {
  const projects = ['a', 'b', 'c'].map((name) => ({
    default: true,
    project: { name, timeout: 1, retries: 0 },
  }));
  const [a, , c] = projects;
  const calls: unknown[][] = [];
  const runner = await testRunnerSelecting(
    {
      filterProjects: (...args) => {
        calls.push(['filterProjects', ...args]);

        return ['selected'];
      },
      buildProjectsClosure: (...args) => {
        calls.push(['buildProjectsClosure', ...args]);

        return new Map([
          [c, 'dependency'],
          [a, 'top-level'],
        ]);
      },
    },
    projects,
  );
  await runner.loadConfig();

  assert.deepEqual(
    runner.projectsRun(['A*']).map(({ project }) => project.name),
    ['a', 'c'],
  );
  runner.projectsRun([]);
  runner.projectsRun(undefined);
  assert.deepEqual(calls, [
    ['filterProjects', projects, ['A*']],
    ['buildProjectsClosure', ['selected']],
    ['filterProjects', projects, undefined],
    ['buildProjectsClosure', ['selected']],
    ['filterProjects', projects, undefined],
    ['buildProjectsClosure', ['selected']],
  ]);
});

it('the projects a run runs fail loudly before a loaded config, and when buildProjectsClosure resolves to no Map', async () => {
  const selected: unknown[] = [];
  const runner = await testRunnerSelecting(
    {
      filterProjects: (...args) => {
        selected.push(args);

        return [];
      },
      buildProjectsClosure: () => [],
    },
    [],
  );
  const changed = {
    message:
      /^Playwright 1\.99\.0 changed the internals this runner calls \(playwright\/lib\/runner TestRunner with .*projectUtils filterProjects and buildProjectsClosure;/,
  };

  assert.throws(() => runner.projectsRun(undefined), {
    message:
      'The runner asked for the projects a run runs before it loaded the Playwright config.',
  });
  assert.deepEqual(selected, []);
  await runner.loadConfig();
  assert.throws(() => runner.projectsRun(undefined), changed);
});

const validProject = {
  default: true,
  expect: { timeout: 5 },
  project: { name: 'a', timeout: 1, retries: 0 },
};
const validServer = {
  url: 'http://localhost',
  port: 1,
  ignoreHTTPSErrors: true,
};

const refusedConfigs: readonly (readonly [string, unknown])[] = [
  ['is no object', null],
  ['has no projects array', { projects: {}, webServers: [] }],
  ['has no webServers array', { projects: [], webServers: {} }],
  ['has a project that is no object', { projects: [null], webServers: [] }],
  [
    'has a project with no project object',
    { projects: [{ ...validProject, project: null }], webServers: [] },
  ],
  [
    'has a project with no string project.name',
    {
      projects: [
        { ...validProject, project: { name: 1, timeout: 1, retries: 0 } },
      ],
      webServers: [],
    },
  ],
  [
    'has a project with no number project.timeout',
    {
      projects: [
        { ...validProject, project: { name: 'a', timeout: '1', retries: 0 } },
      ],
      webServers: [],
    },
  ],
  [
    'has a project with no project.retries',
    {
      projects: [{ ...validProject, project: { name: 'a', timeout: 1 } }],
      webServers: [],
    },
  ],
  [
    'has a project with a project.retries that is no number',
    {
      projects: [
        { ...validProject, project: { name: 'a', timeout: 1, retries: '1' } },
      ],
      webServers: [],
    },
  ],
  [
    'has a project whose expect is no object',
    { projects: [{ ...validProject, expect: 5 }], webServers: [] },
  ],
  [
    'has a project with no number expect.timeout',
    {
      projects: [{ ...validProject, expect: { timeout: '5' } }],
      webServers: [],
    },
  ],
];

// Playwright passes webServer entries on unread, so these are mistakes in the consumer's config.
const misconfiguredServers: readonly (readonly [string, unknown, string])[] = [
  [
    'that is no object',
    1,
    "The Playwright config's webServer must be an object, got 1.",
  ],
  [
    'with no string url',
    { ...validServer, url: 1 },
    "The Playwright config's webServer.url must be a string or a URL, got 1.",
  ],
  [
    'whose port is a string of no digits',
    { ...validServer, port: 'auto' },
    "The Playwright config's webServer.port must be a number or a string of digits, got 'auto'.",
  ],
  [
    'whose port is a string that only starts with digits',
    { ...validServer, port: '3000x' },
    "The Playwright config's webServer.port must be a number or a string of digits, got '3000x'.",
  ],
  [
    'whose port is a string that only ends with digits',
    { ...validServer, port: 'x3000' },
    "The Playwright config's webServer.port must be a number or a string of digits, got 'x3000'.",
  ],
  [
    'whose port is no number or string',
    { ...validServer, port: [3000] },
    "The Playwright config's webServer.port must be a number or a string of digits, got [ 3000 ].",
  ],
  [
    'whose port is a bigint',
    { ...validServer, port: 3000n },
    "The Playwright config's webServer.port must be a number or a string of digits, got 3000n.",
  ],
];

muirTestEach(misconfiguredServers)(
  "the test runner names the config's mistake for a web server %s",
  async (_title, server, message) => {
    const runner = await testRunnerAnswering({
      loadConfig: { projects: [], webServers: [server] },
    });

    await assert.rejects(runner.loadConfig(), { message });
  },
);

muirTestEach(refusedConfigs)(
  'the test runner refuses a loaded config that %s',
  async (_title, config) => {
    const runner = await testRunnerAnswering({ loadConfig: config });

    await assert.rejects(runner.loadConfig(), {
      message:
        'Playwright 1.99.0 changed the internals this runner calls (TestRunner.loadConfig() resolving to projects[].default, ' +
        'project.name, project.timeout, project.retries and expect.timeout, and webServers[].url, port and ignoreHTTPSErrors).',
    });
  },
);

it('the test runner resolves listTests, runGlobalSetup and runTests to their status alone, and listTests also to undefined', async () => {
  const runner = await testRunnerAnswering({
    listTests: { status: 'passed', suite: {} },
    runGlobalSetup: { status: 'failed' },
    runTests: { status: 'timedout' },
  });
  const interrupted = await testRunnerAnswering({
    runTests: { status: 'interrupted' },
  });

  const calls = statusCalls(runner);
  const interruptedCalls = statusCalls(interrupted);

  assert.deepEqual(
    [
      await calls.listTests(),
      await calls.runGlobalSetup(),
      await calls.runTests(),
      await interruptedCalls.runTests(),
      await interruptedCalls.listTests(),
    ],
    [
      { status: 'passed' },
      { status: 'failed' },
      { status: 'timedout' },
      { status: 'interrupted' },
      undefined,
    ],
  );
});

const statusMethods: readonly ('listTests' | 'runGlobalSetup' | 'runTests')[] =
  ['listTests', 'runGlobalSetup', 'runTests'];

statusMethods.forEach((method) => {
  [null, {}, { status: 'done' }].forEach((answer) => {
    it(`the test runner refuses a ${method} that resolves to ${JSON.stringify(answer)}`, async () => {
      const runner = await testRunnerAnswering({ [method]: answer });

      await assert.rejects(statusCalls(runner)[method](), {
        message: `Playwright 1.99.0 changed the internals this runner calls (TestRunner.${method}() resolving to a status of passed, failed, timedout or interrupted).`,
      });
    });
  });
});

it('the test runner moves the webServer plugins the last load returned, by their order among the webServer plugins', async () => {
  const gitCommitInfo = {
    factory: { name: 'playwright:gitCommitInfo', _options: { port: 3001 } },
  };
  const first = {
    name: 'playwright:webserver',
    _options: { url: 'http://localhost:3000/', command: 'serve --port 3000' },
  };
  const second = {
    name: 'playwright:webserver',
    _options: { port: 3001, command: 'api', env: { PORT: '3001' } },
  };
  const runner = await testRunnerAnswering({
    loadConfig: {
      projects: [],
      webServers: [],
      plugins: [{ factory: first }, gitCommitInfo, { factory: second }],
    },
  });
  await runner.loadConfig();

  muirSirynPlaywrightMoveWebServers(
    runner,
    [
      { index: 0, from: 3000, to: 50_010 },
      { index: 1, from: 3001, to: 50_011 },
    ],
    undefined,
  );

  assert.deepEqual(first._options, {
    url: 'http://localhost:50010/',
    command: 'serve --port 50010',
  });
  assert.deepEqual(second._options, {
    port: 3001,
    command: 'api',
    env: { PORT: '50011' },
  });
  assert.deepEqual(gitCommitInfo, {
    factory: { name: 'playwright:gitCommitInfo', _options: { port: 3001 } },
  });
});

const webServerPluginsChanged =
  'Playwright 1.99.0 changed the internals this runner calls (TestRunner._configCLIOverrides and loadConfig() ' +
  'resolving to plugins[].factory named playwright:webserver with _options).';

it('a move with no webServer plugin at its index means Playwright changed', async () => {
  const runner = await testRunnerAnswering({
    loadConfig: {
      projects: [],
      webServers: [],
      plugins: [
        { factory: { name: 'playwright:webserver', _options: { port: 1 } } },
      ],
    },
  });
  await runner.loadConfig();

  assert.throws(
    () => {
      muirSirynPlaywrightMoveWebServers(
        runner,
        [{ index: 1, from: 1, to: 2 }],
        undefined,
      );
    },
    { message: webServerPluginsChanged },
  );
});

it('a move before the first load, or after a load without plugins, means Playwright changed', async () => {
  const unloaded = await testRunnerAnswering({});
  const withoutPlugins = await testRunnerAnswering({
    loadConfig: { projects: [], webServers: [] },
  });
  await withoutPlugins.loadConfig();

  assert.deepEqual(
    [unloaded, withoutPlugins].map((runner) =>
      thrownMessage(() => {
        muirSirynPlaywrightMoveWebServers(
          runner,
          [{ index: 0, from: 1, to: 2 }],
          undefined,
        );
      }),
    ),
    [webServerPluginsChanged, webServerPluginsChanged],
  );
});

it("the test runner moves every project to the baseURL through the CLI overrides Playwright merges over each project's use", async () => {
  const overrides = { workers: 1, use: { trace: 'off' } };
  const runner = await muirSirynPlaywrightProbeInternals(
    '1.99.0',
    fakeModules(muirSirynPlaywrightTestRunnerMethods, {
      loadConfig: { projects: [], webServers: [], plugins: [] },
    }),
  ).createTestRunner(undefined, overrides);
  await runner.loadConfig();

  muirSirynPlaywrightMoveWebServers(runner, [], 'http://localhost:50030/');

  assert.deepEqual(overrides, {
    workers: 1,
    use: { trace: 'off', baseURL: 'http://localhost:50030/' },
  });
});

it('a move without a baseURL leaves the CLI overrides as they were', async () => {
  const overrides = { workers: 1, use: { trace: 'off' } };
  const runner = await muirSirynPlaywrightProbeInternals(
    '1.99.0',
    fakeModules(muirSirynPlaywrightTestRunnerMethods, {
      loadConfig: { projects: [], webServers: [], plugins: [] },
    }),
  ).createTestRunner(undefined, overrides);
  await runner.loadConfig();

  muirSirynPlaywrightMoveWebServers(runner, [], undefined);

  assert.deepEqual(overrides, { workers: 1, use: { trace: 'off' } });
});

it('a TestRunner that keeps no CLI overrides means Playwright changed', async () => {
  const runner = await muirSirynPlaywrightProbeInternals(
    '1.99.0',
    fakeModules(
      muirSirynPlaywrightTestRunnerMethods,
      { loadConfig: { projects: [], webServers: [], plugins: [] } },
      false,
    ),
  ).createTestRunner(undefined, {});
  await runner.loadConfig();

  assert.throws(
    () => {
      muirSirynPlaywrightMoveWebServers(runner, [], 'http://localhost:50031/');
    },
    {
      message: webServerPluginsChanged,
    },
  );
});

it('the test runner calls each method on the instance Playwright constructed, with the arguments it was given', async () => {
  const seen: unknown[][] = [];

  class TestRunner {
    readonly args: unknown[];

    constructor(...args: unknown[]) {
      this.args = args;
    }
  }

  muirSirynPlaywrightTestRunnerMethods.forEach((method) => {
    Object.assign(TestRunner.prototype, {
      [method](this: unknown, ...args: unknown[]) {
        seen.push([method, this, ...args]);

        return Promise.resolve(
          method === 'loadConfig'
            ? { projects: [], webServers: [] }
            : { status: 'passed' },
        );
      },
    });
  });

  const reporter = {};
  const modules = fakeModules();
  const runner = await muirSirynPlaywrightProbeInternals('1.99.0', {
    ...modules,
    common: { configLoader: { resolveConfigLocation: () => 'location' } },
    runner: { ...modules.runner, testRunner: { TestRunner } },
  }).createTestRunner('playwright.config.ts', { workers: 1 });
  await runner.loadConfig();
  await runner.listTests(reporter, { projects: ['a'] });
  await runner.runGlobalSetup([reporter]);
  await runner.runTests(reporter, { locations: [] });
  await runner.stopTests();
  await runner.runGlobalTeardown();

  const [first] = seen;
  assert.ok(first);
  const [, instance] = first;
  assert.ok(instance instanceof TestRunner);
  assert.deepEqual(instance.args, ['location', { workers: 1 }]);
  assert.deepEqual(seen, [
    ['initialize', instance, {}],
    ['loadConfig', instance],
    ['listTests', instance, reporter, { projects: ['a'] }],
    ['runGlobalSetup', instance, [reporter]],
    ['runTests', instance, reporter, { locations: [] }],
    ['stopTests', instance],
    ['runGlobalTeardown', instance],
  ]);
});

it('the test runner calls the methods the probe read, not ones put on the prototype later', async () => {
  const modules = fakeModules();
  const playwright = muirSirynPlaywrightProbeInternals('1.99.0', modules);
  const { TestRunner } = modules.runner.testRunner;
  const later: string[] = [];
  muirSirynPlaywrightTestRunnerMethods.forEach((method) => {
    Object.assign(TestRunner.prototype, {
      [method]: () => {
        later.push(method);

        return Promise.resolve();
      },
    });
  });

  const runner = await playwright.createTestRunner(undefined, {});
  await runner.stopTests();

  assert.deepEqual(later, []);
});

it('the instrumentation is the one playwright-core exports, and its absence fails loudly', () => {
  const listeners: unknown[] = [];
  const core = {
    _instrumentation: {
      listeners,
      addListener(listener: unknown) {
        this.listeners.push(listener);
      },
    },
  };
  const listener = {};

  muirSirynPlaywrightInstrumentationOf(core, '1.99.0').addListener(listener);

  assert.equal(listeners.length, 1);
  assert.equal(listeners[0], listener);

  assert.deepEqual(
    [undefined, {}, { _instrumentation: {} }].map((missing) =>
      thrownMessage(() =>
        muirSirynPlaywrightInstrumentationOf(missing, '1.99.0'),
      ),
    ),
    Array.from(
      { length: 3 },
      () =>
        'Playwright 1.99.0 changed the internals this runner calls (playwright-core _instrumentation.addListener).',
    ),
  );
});

function rootSuite(projects: Readonly<Record<string, readonly unknown[]>>) {
  return {
    suites: Object.entries(projects).map(([title, tests]) => ({
      title,
      allTests: () => tests,
    })),
  };
}

it("the retries of each test that has none are raised to its project's", () => {
  const plain = { retries: 0 };
  const configured = { retries: 3 };
  const other = { retries: 0 };

  muirSirynPlaywrightRaiseRetries(
    rootSuite({ chromium: [plain, configured], firefox: [other] }),
    new Map([
      ['chromium', 2],
      ['firefox', 0],
    ]),
  );

  assert.deepEqual(
    [plain, configured, other],
    [{ retries: 2 }, { retries: 3 }, { retries: 0 }],
  );
});

it('a root suite without project suites titled by a config project, or without numeric retries, fails loudly', () => {
  const messages = [
    {},
    { suites: [{ title: 'a' }] },
    rootSuite({ b: [{ retries: 0 }] }),
    rootSuite({ a: [{}] }),
    { suites: [{ title: 'a', allTests: () => 'tests' }] },
  ].map((suite) =>
    thrownMessage(() => {
      muirSirynPlaywrightRaiseRetries(suite, new Map([['a', 1]]));
    }),
  );

  assert.deepEqual(
    messages.filter((message) => !/TestCase\.retries/.test(message ?? '')),
    [],
  );
});

it('the describe mode is read from the suite, and its absence fails loudly', () => {
  assert.equal(
    muirSirynPlaywrightIsSerialSuite({ _parallelMode: 'serial' }, '1.99.0'),
    true,
  );
  assert.equal(
    muirSirynPlaywrightIsSerialSuite({ _parallelMode: 'none' }, '1.99.0'),
    false,
  );
  assert.deepEqual(
    [{}, undefined].map((suite) =>
      thrownMessage(() => muirSirynPlaywrightIsSerialSuite(suite, '1.99.0')),
    ),
    Array.from(
      { length: 2 },
      () =>
        'Playwright 1.99.0 changed the internals this runner calls (Suite._parallelMode, which keeps describe.serial groups together).',
    ),
  );
});

it("the running slot is read from the TestInfo's timeout manager", () => {
  const info = (runnable: unknown) => ({
    _timeoutManager: { _running: { runnable } },
  });

  assert.deepEqual(
    muirSirynPlaywrightRunningSlotOf(info({ type: 'beforeAll' }), '1.64.1'),
    {
      type: 'beforeAll',
      inFixture: false,
    },
  );
  assert.deepEqual(
    muirSirynPlaywrightRunningSlotOf(
      info({ type: 'test', fixture: { title: 'server' } }),
      '1.64.1',
    ),
    { type: 'test', inFixture: true },
  );
});

it("every runnable type of Playwright's timeout manager is a slot", () => {
  const types = [
    'test',
    'beforeEach',
    'afterEach',
    'beforeAll',
    'afterAll',
    'teardown',
    'skip',
    'slow',
    'fail',
    'fixme',
  ];

  assert.deepEqual(
    types.map((type) =>
      muirSirynPlaywrightRunningSlotOf(
        { _timeoutManager: { _running: { runnable: { type } } } },
        '1.64.1',
      ),
    ),
    types.map((type) => ({ type, inFixture: false })),
  );
});

it('no TestInfo, or a timeout manager that runs nothing, has no running slot', () => {
  const idle = [
    undefined,
    null,
    { _timeoutManager: {} },
    { _timeoutManager: { _running: null } },
    { _timeoutManager: { _running: {} } },
    { _timeoutManager: { _running: { runnable: null } } },
  ];

  assert.deepEqual(
    idle.filter(
      (testInfo) =>
        muirSirynPlaywrightRunningSlotOf(testInfo, '1.64.1') !== undefined,
    ),
    [],
  );
});

it('a TestInfo without an object timeout manager, or running an unknown slot type, fails loudly, naming the internal and the version', () => {
  const malformed = [
    {},
    { _timeoutManager: null },
    { _timeoutManager: 'manager' },
    { _timeoutManager: { _running: { runnable: {} } } },
    { _timeoutManager: { _running: { runnable: { type: 1 } } } },
    { _timeoutManager: { _running: { runnable: { type: 'beforeSome' } } } },
  ];

  assert.deepEqual(
    malformed.filter(
      (testInfo) =>
        !/^Playwright 1\.99\.0 changed the internals this runner calls \(TestInfo\._timeoutManager, /.test(
          thrownMessage(() =>
            muirSirynPlaywrightRunningSlotOf(testInfo, '1.99.0'),
          ) ?? '',
        ),
    ),
    [],
  );
});

it('only playwright-internals.ts names a Playwright internal', () => {
  const internals =
    /lib\/runner|lib\/common|coreBundle|_instrumentation|_parallelMode|_timeoutManager|workerProcessEntry|PLAYWRIGHT_NO_COPY_PROMPT/;
  const offenders = readdirSync(src)
    .filter((file) => file !== 'playwright-internals.ts')
    .filter((file) => internals.test(readFileSync(new URL(file, src), 'utf8')));

  assert.deepEqual(offenders, []);
});

it('playwright-internals.ts imports no runner code at run time', () => {
  const source = readFileSync(new URL('playwright-internals.ts', src), 'utf8');
  const runtimeImports = [
    ...source.matchAll(
      /^(?:import|export) (?!type )(?:[^;]*? from )?'([^']+)'/gms,
    ),
  ].map(([, specifier]) => specifier);

  assert.deepEqual(runtimeImports, [
    'node:module',
    'node:util',
    './is-record.ts',
  ]);
});
