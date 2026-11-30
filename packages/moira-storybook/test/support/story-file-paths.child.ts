// Prints, as JSON, the story file paths of the project whose config folder the parent passes, listed from the working
// directory the parent starts it in.
import {
  muirMoiraStorybookProject,
  muirMoiraStorybookStoryFilePaths,
} from '../../src/storybook-project.ts';

const [configDir] = process.argv.slice(2);

if (configDir === undefined) {
  throw new TypeError('Pass the config folder');
}

const project = muirMoiraStorybookProject('@muirjs/calling-plugin', configDir, {
  info: () => undefined,
  warn: () => undefined,
});

process.stdout.write(
  `\n${JSON.stringify(muirMoiraStorybookStoryFilePaths(project))}\n`,
);
