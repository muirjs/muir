import { muirIsRecord } from './stryker-report.ts';

export interface MuirPackage {
  readonly name: string;
  readonly version: string;
}

export interface MuirReleasedPackage extends MuirPackage {
  readonly changelog: string;
}

/** The name and version of a package's manifest. */
export function muirPackageOf(manifest: unknown): MuirPackage {
  const name = muirIsRecord(manifest) ? manifest['name'] : undefined;
  const version = muirIsRecord(manifest) ? manifest['version'] : undefined;

  if (typeof name !== 'string' || typeof version !== 'string') {
    throw new TypeError('The manifest names no package and version.');
  }

  return { name, version };
}

/** The name and version of a package's manifest, with the text of its CHANGELOG.md. */
export function muirReleasedPackage(
  manifest: unknown,
  changelog: string,
): MuirReleasedPackage {
  return { ...muirPackageOf(manifest), changelog };
}

/** The entry Nx writes in nx.json's `release.changelog.projectChangelogs.entryWhenNoChanges` for a package with no changes. */
export function muirNoChangesEntry(nxJson: unknown): string {
  let value: unknown = nxJson;

  for (const key of [
    'release',
    'changelog',
    'projectChangelogs',
    'entryWhenNoChanges',
  ]) {
    value = muirIsRecord(value) ? value[key] : undefined;
  }

  if (typeof value !== 'string') {
    throw new TypeError(
      'nx.json sets no release.changelog.projectChangelogs.entryWhenNoChanges text.',
    );
  }

  // Nx fills in `{projectName}` and the other placeholders per package, so the text would match no section.
  if (value.includes('{')) {
    throw new Error(
      'The entryWhenNoChanges text in nx.json holds a placeholder, which the release notes cannot match.',
    );
  }

  return value;
}

const versionHeading = /^#{1,2} (\S+)(?: \(.*\))?$/;

/**
 * The body of a changelog's section for `version`: what follows its `# <version>` or `## <version>` heading, with an
 * optional ` (<date>)`, up to the next `#` or `##` heading.
 */
export function muirChangelogSection(
  changelog: string,
  version: string,
): string | undefined {
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex(
    (line) => versionHeading.exec(line)?.[1] === version,
  );

  if (start === -1) {
    return undefined;
  }

  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^#{1,2} /.test(line));

  return (end === -1 ? rest : rest.slice(0, end)).join('\n').trim();
}

/**
 * The GitHub release notes of a release: each package's changelog section for its version under a heading that links
 * the version on npm, leaving out a package whose section is missing or is only `noChanges`.
 */
export function muirReleaseNotes(
  packages: readonly MuirReleasedPackage[],
  noChanges: string,
): string {
  const sections = packages.flatMap(({ name, version, changelog }) => {
    const body = muirChangelogSection(changelog, version);

    return body === undefined || body === noChanges
      ? []
      : [
          `## [${name}](https://www.npmjs.com/package/${name}/v/${version})\n\n${body}\n`,
        ];
  });

  return sections.length === 0
    ? 'No package changed apart from its version.\n'
    : sections.join('\n');
}
