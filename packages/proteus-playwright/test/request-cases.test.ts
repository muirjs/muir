import { requestCases } from './request-cases.ts';
import { runCases } from './support/run-cases.ts';

await runCases(requestCases, { experimental: true });
