import { runCases } from './support/run-cases.ts';
import { waitCases } from './wait-cases.ts';

await runCases(waitCases, {
  extended: true,
  experimental: { MuirProteusPlaywrightClock: true },
});
