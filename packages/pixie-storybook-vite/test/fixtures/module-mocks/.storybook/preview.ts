import { sb } from 'storybook/test';

sb.mock(import('../greeting.ts'), { spy: true });
