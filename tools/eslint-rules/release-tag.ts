import { muirIsRecord } from './stryker-report.ts';

/** The release a Git tag starts: its release group in `nx.json`, the version, and the group's project patterns. */
export interface MuirRelease {
  readonly group: string;
  readonly version: string;
  readonly projects: string;
}

const versionToken = '{version}';

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** What `tag` holds in the place of `{version}` in `pattern`, such as `v{version}`. */
function versionIn(tag: string, pattern: string): string | undefined {
  const at = pattern.indexOf(versionToken);

  if (at === -1) {
    return undefined;
  }

  const prefix = escapeRegExp(pattern.slice(0, at));
  const suffix = escapeRegExp(pattern.slice(at + versionToken.length));

  return new RegExp(`^${prefix}(.+)${suffix}$`).exec(tag)?.[1];
}

function releaseGroupsOf(nxJson: unknown): {
  readonly group: string;
  readonly pattern: string;
  readonly projects: string;
}[] {
  const release = muirIsRecord(nxJson) ? nxJson['release'] : undefined;
  const groups = muirIsRecord(release) ? release['groups'] : undefined;

  if (!muirIsRecord(groups)) {
    throw new TypeError('nx.json has no release groups.');
  }

  return Object.entries(groups).map(([group, config]) => {
    const releaseTag = muirIsRecord(config) ? config['releaseTag'] : undefined;
    const pattern = muirIsRecord(releaseTag)
      ? releaseTag['pattern']
      : undefined;
    const projects = muirIsRecord(config) ? config['projects'] : undefined;

    if (
      typeof pattern !== 'string' ||
      !Array.isArray(projects) ||
      !projects.every(
        (project: unknown): project is string => typeof project === 'string',
      )
    ) {
      throw new TypeError(
        `The release group ${group} in nx.json needs a releaseTag.pattern and a projects list.`,
      );
    }

    return { group, pattern, projects: projects.join(',') };
  });
}

/**
 * The release that `tag` starts, found by matching it against each release group's `releaseTag.pattern` in
 * `nxJson`, such as `v{version}` or `madrox-node-test@{version}`.
 */
export function muirReleaseOfTag(tag: string, nxJson: unknown): MuirRelease {
  for (const { group, pattern, projects } of releaseGroupsOf(nxJson)) {
    const version = versionIn(tag, pattern);

    if (version !== undefined) {
      return { group, version, projects };
    }
  }

  throw new Error(
    `${tag} matches the release tag pattern of no release group in nx.json.`,
  );
}

/** The project patterns of each release group in `nxJson`; `nx release publish` publishes the projects of all of them. */
export function muirReleaseGroupProjects(nxJson: unknown): string[] {
  return releaseGroupsOf(nxJson).map(({ projects }) => projects);
}

/** The project names that `nx show projects --json` printed. */
export function muirProjectNames(printed: unknown): string[] {
  if (
    !Array.isArray(printed) ||
    !printed.every(
      (project: unknown): project is string => typeof project === 'string',
    )
  ) {
    throw new TypeError('nx show projects printed no list of project names.');
  }

  return printed;
}

/** The root folder of each of `projects`, read from the nodes of the Nx project graph. */
export function muirProjectRoots(
  projects: readonly string[],
  nodes: Readonly<
    Record<string, { readonly data: { readonly root: string } } | undefined>
  >,
): string[] {
  return projects.map((project) => {
    const node = nodes[project];

    if (node === undefined) {
      throw new Error(`The project graph has no project ${project}.`);
    }

    return node.data.root;
  });
}

/** Throws, with a line per package, when a `package.json` holds a version other than the one the release tag names. */
export function muirCheckReleaseVersions(
  tag: string,
  version: string,
  manifests: readonly { readonly root: string; readonly manifest: unknown }[],
): void {
  const errors = manifests.flatMap(({ root, manifest }) => {
    const actual = muirIsRecord(manifest) ? manifest['version'] : undefined;

    return actual === version
      ? []
      : [
          `${root}/package.json is at ${String(actual)}, but the tag ${tag} says ${version}.`,
        ];
  });

  if (errors.length > 0) {
    throw new Error(errors.join('\n'));
  }
}
