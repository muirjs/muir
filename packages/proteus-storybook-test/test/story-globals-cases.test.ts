import { describe } from 'node:test';

import { runCaseAlone, runCases } from './support/run-cases.ts';
import {
  storyGlobalsCases,
  storyGlobalsCrashCases,
} from './story-globals-cases.ts';

await runCases('MuirProteusStorybookTestStoryGlobals', storyGlobalsCases, {
  experimental: { MuirProteusStorybookTestStoryGlobals: true },
});
// One instrumentation per case, so that a crash fails only its own case.
storyGlobalsCrashCases.forEach((crashCase) => {
  describe(crashCase.id, () => {
    runCaseAlone('MuirProteusStorybookTestStoryGlobals', crashCase, {
      experimental: { MuirProteusStorybookTestStoryGlobals: true },
    });
  });
});
