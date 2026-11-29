import { muirIsRecord } from './stryker-report.ts';

/** What `pattern` first matches in each `||` alternative of a version range. */
function startsOf(range: unknown, pattern: RegExp): string[] {
  return typeof range === 'string'
    ? range
        .split('||')
        .flatMap((alternative) => pattern.exec(alternative)?.[0] ?? [])
    : [];
}

/**
 * The npm dist-tags a release moves to this version of a package, besides `latest`: `stryker-<major>` per StrykerJS
 * major of its peer range, or of `sharedStrykerRanges`, the other packages' peer ranges, for a package of the shared
 * version with no StrykerJS peer, `node-<major>` per Node.js major of its engines when its name has the `node` technology,
 * `playwright-<major>.<minor>` for the Playwright Test release its peer range starts at, and `storybook-<major>`,
 * `vitest-<major>`, `msw-<major>` and `react-<major>` per major of that peer's range.
 */
export function muirDistTags(
  manifest: unknown,
  // Stryker disable next-line ArrayDeclaration: a default range with no digits names no major, as no range does
  sharedStrykerRanges: readonly unknown[] = [],
): string[] {
  if (!muirIsRecord(manifest)) {
    throw new TypeError('The manifest is not an object.');
  }

  const { name, engines, peerDependencies: peers } = manifest;
  const nodeRange =
    typeof name === 'string' &&
    name.split('-').includes('node') &&
    muirIsRecord(engines)
      ? engines['node']
      : undefined;
  const peerRange = (peer: string): unknown =>
    muirIsRecord(peers) ? peers[peer] : undefined;

  const ownStrykerRange = peerRange('@stryker-mutator/core');
  const strykerRanges =
    ownStrykerRange === undefined ? sharedStrykerRanges : [ownStrykerRange];

  // Two ranges, or two alternatives of one, can name the same major.
  return [
    ...new Set([
      ...strykerRanges
        .flatMap((range) => startsOf(range, /\d+/))
        .map((major) => `stryker-${major}`),
      ...startsOf(nodeRange, /\d+/).map((major) => `node-${major}`),
      ...startsOf(peerRange('@playwright/test'), /\d+\.\d+/).map(
        (release) => `playwright-${release}`,
      ),
      ...['storybook', 'vitest', 'msw', 'react'].flatMap((peer) =>
        startsOf(peerRange(peer), /\d+/).map((major) => `${peer}-${major}`),
      ),
    ]),
  ];
}
