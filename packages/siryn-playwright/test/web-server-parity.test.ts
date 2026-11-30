// The runner's webServer check against the installed Playwright's own decision for the same config file.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

import { muirTestFor } from '@muirjs/madrox-node-test';

import { muirSirynPlaywrightFieldOf } from '../src/is-record.ts';
import { muirSirynPlaywrightLoadPlaywright } from '../src/playwright-internals.ts';
import { muirSirynPlaywrightServerTarget } from '../src/server-checks.ts';
import { tempTree } from './support/doubles.ts';

type Decision =
  | 'refused'
  | readonly (
      | { readonly port: number }
      | { readonly url: string; readonly ignoreHTTPSErrors: boolean }
      | undefined
    )[];

const packageJson = fileURLToPath(new URL('../package.json', import.meta.url));
const playwright = muirSirynPlaywrightLoadPlaywright(packageJson);
const playwrightRequire = createRequire(
  createRequire(packageJson).resolve('@playwright/test'),
);

function writeConfig(t: TestContext, webServer: string): string {
  const dir = tempTree(t, 'muir-web-server-', {
    'playwright.config.cjs': `module.exports = { webServer: ${webServer} };\n`,
  });

  return path.join(dir, 'playwright.config.cjs');
}

async function playwrightDecision(configFile: string): Promise<Decision> {
  const runnerModule: unknown = playwrightRequire('playwright/lib/runner');
  const commonModule: unknown = playwrightRequire('playwright/lib/common');
  const TestRunner = muirSirynPlaywrightFieldOf(
    muirSirynPlaywrightFieldOf(runnerModule, 'testRunner'),
    'TestRunner',
  );
  const configLoader = muirSirynPlaywrightFieldOf(commonModule, 'configLoader');
  const resolveConfigLocation = muirSirynPlaywrightFieldOf(
    configLoader,
    'resolveConfigLocation',
  );
  assert.ok(TestRunner instanceof Function);
  assert.ok(resolveConfigLocation instanceof Function);
  const runner: unknown = Reflect.construct(TestRunner, [
    Reflect.apply(resolveConfigLocation, configLoader, [configFile]),
    {},
  ]);
  const loadConfig = muirSirynPlaywrightFieldOf(runner, 'loadConfig');
  assert.ok(loadConfig instanceof Function);
  let config: unknown;

  try {
    config = await Reflect.apply(loadConfig, runner, []);
  } catch {
    return 'refused';
  }

  const plugins = muirSirynPlaywrightFieldOf(config, 'plugins');
  assert.ok(Array.isArray(plugins));

  // Playwright's WebServerPlugin checks the url's port when checkPortOnly is set, else the url itself.
  return plugins
    .map((plugin: unknown) => muirSirynPlaywrightFieldOf(plugin, 'factory'))
    .filter(
      (factory) =>
        muirSirynPlaywrightFieldOf(factory, 'name') === 'playwright:webserver',
    )
    .map((factory) => {
      const options = muirSirynPlaywrightFieldOf(factory, '_options');
      const url = muirSirynPlaywrightFieldOf(options, 'url');

      if (url === undefined || url === '') {
        return undefined;
      }

      const target = webServerUrl(url);

      return muirSirynPlaywrightFieldOf(factory, '_checkPortOnly') === true
        ? { port: Number(target.port) }
        : {
            url: target.href,
            ignoreHTTPSErrors:
              muirSirynPlaywrightFieldOf(options, 'ignoreHTTPSErrors') === true,
          };
    });
}

function webServerUrl(url: unknown): URL {
  if (typeof url === 'string' || url instanceof URL) {
    return new URL(url);
  }

  throw new TypeError(`Playwright kept a webServer url of type ${typeof url}`);
}

async function runnerDecision(configFile: string): Promise<Decision> {
  let webServers;

  try {
    const runner = await playwright.createTestRunner(configFile, {});
    ({ webServers } = await runner.loadConfig());
  } catch {
    return 'refused';
  }

  return webServers.map((server) => {
    const target = muirSirynPlaywrightServerTarget(server);

    if (target === undefined) {
      return undefined;
    }

    return 'port' in target
      ? { port: target.port }
      : {
          url: new URL(target.url).href,
          ignoreHTTPSErrors: server.ignoreHTTPSErrors,
        };
  });
}

function kindOf(decision: Decision): string {
  if (decision === 'refused') {
    return decision;
  }

  return decision
    .map((check) => {
      if (check === undefined) {
        return 'none';
      }

      return 'port' in check ? 'port' : 'url';
    })
    .join(',');
}

const command = `command: 'node --version'`;
const cases: readonly (readonly [string, string, string])[] = [
  ['a url', `{ ${command}, url: 'http://localhost:3000/health' }`, 'url'],
  [
    'a url with ignoreHTTPSErrors',
    `{ ${command}, url: 'https://localhost:3001/', ignoreHTTPSErrors: true }`,
    'url',
  ],
  [
    'a URL object',
    `{ ${command}, url: new URL('http://localhost:3002/') }`,
    'url',
  ],
  ['a port', `{ ${command}, port: 3003 }`, 'port'],
  ['a port as a string', `{ ${command}, port: '3004' }`, 'port'],
  ['port 0 alone', `{ ${command}, port: 0 }`, 'none'],
  ['neither port nor url', `{ ${command} }`, 'none'],
  ['an empty url beside a port', `{ ${command}, url: '', port: 3005 }`, 'port'],
  ['a null url beside a port', `{ ${command}, url: null, port: 3006 }`, 'port'],
  [
    'port 0 beside a url',
    `{ ${command}, url: 'http://localhost:3007/x', port: 0 }`,
    'port',
  ],
  [
    'port 0 beside a url without a port',
    `{ ${command}, url: 'http://localhost/x', port: 0 }`,
    'port',
  ],
  [
    'a null port beside a url',
    `{ ${command}, url: 'http://localhost:3008/', port: null }`,
    'port',
  ],
  [
    'both a port and a url',
    `{ ${command}, url: 'http://localhost:3009/', port: 3009 }`,
    'refused',
  ],
  [
    'two servers',
    `[{ ${command}, url: 'http://localhost:3010/' }, { ${command}, port: 3011 }]`,
    'url,port',
  ],
];

muirTestFor(cases)(
  'checks the server Playwright checks for %s',
  async ([, webServer, kind], t) => {
    const baseUrl = process.env['PLAYWRIGHT_TEST_BASE_URL'];
    t.after(() => {
      if (baseUrl === undefined) {
        delete process.env['PLAYWRIGHT_TEST_BASE_URL'];
      } else {
        process.env['PLAYWRIGHT_TEST_BASE_URL'] = baseUrl;
      }
    });
    const configFile = writeConfig(t, webServer);

    const expected = await playwrightDecision(configFile);

    assert.equal(kindOf(expected), kind);
    assert.deepEqual(await runnerDecision(configFile), expected);
  },
);
