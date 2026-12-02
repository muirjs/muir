import type { Meta, StoryObj } from '@storybook/react-vite';
import { createElement } from 'react';
import { expect, mocked } from 'storybook/test';

import { greeting } from './greeting.ts';

const meta: Meta = { render: () => createElement('p', null, greeting()) };

export default meta;

// Storybook's own reset only clears a module mock spy, so this stub would still be there in the story after it.
export const Stubbed: StoryObj = {
  play: async () => {
    mocked(greeting).mockReturnValue('stubbed');
    await expect(greeting()).toBe('stubbed');
  },
};

export const Original: StoryObj = {
  play: async () => {
    await expect(greeting()).toBe('hello');
  },
};
