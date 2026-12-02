import type { StorybookConfig } from '@storybook/react-vite';

const config: StorybookConfig = {
  stories: ['../*.stories.ts'],
  framework: '@storybook/react-vite',
  addons: ['@storybook/addon-vitest'],
  // A test run sends Storybook no usage data.
  core: { disableTelemetry: true },
};

export default config;
