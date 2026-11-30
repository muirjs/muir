// Prints, as JSON, the interaction mutant lines of one play body in the given file, instrumented from the working
// directory the parent starts it in, so Stryker reads that directory's Babel config.
import { muirProteusStorybookTestMutators } from '../../src/index.ts';
import { inPlay } from './case.ts';
import { mutantLinesByFile } from './run-cases.ts';

const [file, body] = process.argv.slice(2);

if (file === undefined || body === undefined) {
  throw new TypeError('Pass the file name and the play body');
}

await muirProteusStorybookTestMutators();
const lines = await mutantLinesByFile(
  [{ name: file, content: inPlay(body) }],
  'MuirProteusStorybookTestInteraction',
);

process.stdout.write(`\n${JSON.stringify(lines.get(file) ?? null)}\n`);
