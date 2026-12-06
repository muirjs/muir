import { muirIsRecord } from './stryker-report.ts';

const publishedFields = Object.freeze([
  'dependencies',
  'peerDependencies',
  'optionalDependencies',
]);

function stringField(
  manifest: Readonly<Record<string, unknown>>,
  key: string,
): string | undefined {
  const value = manifest[key];

  return typeof value === 'string' ? value : undefined;
}

/**
 * Nx release rewrites an exact version of a workspace package to the released one but keeps a range the new
 * version satisfies, so a published range such as `*` would install any later release.
 */
export function muirLooseInternalRanges(
  manifests: readonly unknown[],
): string[] {
  const records = manifests.filter(muirIsRecord);
  const versions = new Map(
    records.map((manifest) => [
      stringField(manifest, 'name'),
      stringField(manifest, 'version'),
    ]),
  );

  // npm never publishes a private package, so its ranges reach no user.
  const published = records.filter((manifest) => manifest['private'] !== true);

  return published.flatMap((manifest) =>
    publishedFields.flatMap((field) => {
      const ranges = manifest[field];

      return muirIsRecord(ranges)
        ? Object.entries(ranges).flatMap(([name, range]) => {
            const version = versions.get(name);

            return version === undefined || range === version
              ? []
              : [
                  `${String(manifest['name'])} ${field}: "${name}": "${String(range)}" must be "${version}"`,
                ];
          })
        : [];
    }),
  );
}
