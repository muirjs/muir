import { globSync, readFileSync } from 'node:fs';
import { join, posix, sep } from 'node:path';

import { muirInputsDigest } from './mutation-inputs.ts';

const [inputsFile, root, mutated] = process.argv.slice(2);

if (inputsFile === undefined || root === undefined || mutated === undefined) {
  throw new Error(
    'Usage: node tools/eslint-rules/mutation-inputs.cli.ts <inputs.json> <root> <mutated>',
  );
}

const workspaceRoot = join(import.meta.dirname, '..', '..');
const nxInputs: unknown = JSON.parse(readFileSync(inputsFile, 'utf8'));

process.stdout.write(
  muirInputsDigest(
    nxInputs,
    { root, mutated },
    {
      read: (file) => readFileSync(join(workspaceRoot, file)),
      glob: (patterns) =>
        globSync([...patterns], { cwd: workspaceRoot }).map((file) =>
          file.split(sep).join(posix.sep),
        ),
    },
  ),
);
