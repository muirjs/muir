import { describe } from 'node:test';

import { crashCases, fallbackCases } from './fallback-cases.ts';
import { runCaseAlone, runCases } from './support/run-cases.ts';

await runCases(fallbackCases);
describe('cases whose lookup could run without end', () => {
  crashCases.forEach((crashCase) => {
    describe(crashCase.id, () => {
      runCaseAlone(crashCase);
    });
  });
});
