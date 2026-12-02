import base, { reportFiles, source, testCode } from '../../stryker.base.mjs';

export default await testCode({
  ...base,
  mutate: ['packages/siryn-playwright/test/*.test.ts'],
  tsconfigFile: 'packages/siryn-playwright/tsconfig.stryker.json',
  incrementalFile:
    'reports/stryker-incremental/@muirjs/siryn-playwright.test-code.json',
  ...reportFiles('@muirjs/siryn-playwright.test-code'),
  muirSirynNodeTest: {
    testFiles: ['packages/siryn-playwright/test/*.test.ts'],
    nodeArgs: [source],
  },
});
