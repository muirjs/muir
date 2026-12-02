import { muirIsRecord } from './stryker-report.ts';

/** The npm override key that pins every `@babel/traverse` 8 and leaves Babel 7's copies alone. */
const traverseKey = '@babel/traverse@^8';

/** The version that a `package.json`'s npm overrides pin every `@babel/traverse` 8 to. */
export function traverseOverride(manifest: unknown): string | undefined {
  const overrides = muirIsRecord(manifest) ? manifest['overrides'] : undefined;
  const version = muirIsRecord(overrides) ? overrides[traverseKey] : undefined;

  return typeof version === 'string' ? version : undefined;
}

/** The override as the READMEs and the plugins' error messages write it. */
export function traverseOverrideSnippet(version: string): string {
  return `"overrides": { "${traverseKey}": "${version}" }`;
}
