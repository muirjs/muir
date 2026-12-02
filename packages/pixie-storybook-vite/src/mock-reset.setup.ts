import { beforeEach } from 'vitest';

import { muirPixieStorybookViteResetModuleMockSpies } from './module-mock-spies.ts';

// Stryker disable next-line CallExpression: untested here, not equivalent: only a Vitest run loads this setup file (outside one, beforeEach throws that Vitest failed to find the runner), and no Vitest run in this repository renders two stories with a module mock; mock-reset.test.ts checks only that the plugin adds the file
beforeEach(muirPixieStorybookViteResetModuleMockSpies);
