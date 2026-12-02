import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { defineConfig } from 'vitest/config';

// The source, not the package: in Stryker's sandbox the package links to the unmutated project.
import { muirPixieStorybookViteMockResetPlugin } from '../../../src/mock-reset.ts';
import { muirPixieStorybookViteStrykerPlugin } from '../../../src/stryker-sandbox.ts';

// Storybook supports both simulated browser environments beside its browser mode.
const environments: readonly ('happy-dom' | 'jsdom')[] = ['happy-dom', 'jsdom'];

export default defineConfig({
  plugins: [
    muirPixieStorybookViteStrykerPlugin(),
    muirPixieStorybookViteMockResetPlugin(),
  ],
  test: {
    projects: environments.map((environment) => ({
      extends: true,
      plugins: [storybookTest({ configDir: '.storybook' })],
      test: { name: environment, environment },
    })),
  },
});
