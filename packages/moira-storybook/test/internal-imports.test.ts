import assert from 'node:assert/strict';
import { describe } from 'node:test';

import { muirTestEach } from '@muirjs/madrox-node-test';
import {
  experimental_loadStorybook,
  getStoriesPathsFromConfig,
} from 'storybook/internal/core-server';
import { MainFileMissingError } from 'storybook/internal/server-errors';

describe('storybook/internal exports the loader child uses', () => {
  muirTestEach([
    ['core-server experimental_loadStorybook', experimental_loadStorybook],
    ['core-server getStoriesPathsFromConfig', getStoriesPathsFromConfig],
    ['server-errors MainFileMissingError', MainFileMissingError],
  ])('exports %s', (_name, value) => {
    assert.equal(typeof value, 'function');
  });
});
