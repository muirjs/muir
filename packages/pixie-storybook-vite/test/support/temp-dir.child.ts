// Prints, as JSON, the temporary folder variables after the sandbox config ran in the working directory the parent
// starts it in.
import { muirPixieStorybookViteSandboxConfig } from '../../src/stryker-sandbox.ts';

await muirPixieStorybookViteSandboxConfig({});

const { TMPDIR, TEMP, TMP } = process.env;
process.stdout.write(`\n${JSON.stringify({ TMPDIR, TEMP, TMP })}\n`);
