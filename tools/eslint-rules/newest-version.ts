import { lt } from 'semver';

import type { MuirPackage } from './release-notes.ts';
import { muirIsRecord } from './stryker-report.ts';

export interface MuirReleasedVersion extends MuirPackage {
  readonly latest: string | undefined;
}

export function muirLatestOf(packument: unknown): string | undefined {
  if (!muirIsRecord(packument)) {
    throw new TypeError('The registry answered with no package document.');
  }

  const distTags = packument['dist-tags'];
  const latest = muirIsRecord(distTags) ? distTags['latest'] : undefined;

  return typeof latest === 'string' ? latest : undefined;
}

export function muirVersionsBelowLatest(
  releases: readonly MuirReleasedVersion[],
): string[] {
  return releases.flatMap(({ name, version, latest }) =>
    latest !== undefined && lt(version, latest)
      ? [
          `${name}@${version} is lower than its npm latest, ${latest}. Release only the newest version of a group.`,
        ]
      : [],
  );
}
