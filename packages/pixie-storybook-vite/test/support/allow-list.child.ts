// Prints, as JSON, the allow list the sandbox config gives for the Vite config the parent passes as JSON, resolved
// from the working directory the parent starts it in.
import { muirPixieStorybookViteSandboxConfig } from '../../src/stryker-sandbox.ts';

const [configJson] = process.argv.slice(2);

if (configJson === undefined) {
  throw new TypeError('Pass the Vite config as JSON');
}

const config: unknown = JSON.parse(configJson);

if (typeof config !== 'object' || config === null) {
  throw new TypeError('The Vite config is no object');
}

const sandbox = await muirPixieStorybookViteSandboxConfig(config);

process.stdout.write(`\n${JSON.stringify(sandbox?.server?.fs?.allow ?? [])}\n`);
