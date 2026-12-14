import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  muirCheckReleaseVersions,
  muirProjectNames,
  muirProjectRoots,
  muirReleaseGroupProjects,
  muirReleaseOfTag,
} from './release-tag.ts';

const nxJson = {
  release: {
    groups: {
      muir: {
        projects: ['tag:type:lib', '!@muirjs/madrox-node-test'],
        releaseTag: { pattern: 'v{version}' },
      },
      'madrox-node-test': {
        projects: ['@muirjs/madrox-node-test'],
        releaseTag: { pattern: 'madrox-node-test@{version}' },
      },
    },
  },
};

describe('muirReleaseGroupProjects', () => {
  it('lists the projects of every release group', () => {
    assert.deepEqual(muirReleaseGroupProjects(nxJson), [
      'tag:type:lib,!@muirjs/madrox-node-test',
      '@muirjs/madrox-node-test',
    ]);
  });

  it('fails on nx.json without release groups', () => {
    assert.throws(() => muirReleaseGroupProjects({}), {
      name: 'TypeError',
      message: 'nx.json has no release groups.',
    });
  });
});

describe('muirReleaseOfTag', () => {
  it('names the group whose release tag pattern the tag matches, with the version and the projects', () => {
    assert.deepEqual(muirReleaseOfTag('v0.0.1', nxJson), {
      group: 'muir',
      version: '0.0.1',
      projects: 'tag:type:lib,!@muirjs/madrox-node-test',
    });
  });

  it('reads the version between the prefix and the suffix of the pattern', () => {
    assert.deepEqual(muirReleaseOfTag('madrox-node-test@1.2.3-rc.1', nxJson), {
      group: 'madrox-node-test',
      version: '1.2.3-rc.1',
      projects: '@muirjs/madrox-node-test',
    });
  });

  it('matches the suffix after the version too', () => {
    const suffixed = {
      release: {
        groups: {
          a: { projects: ['a'], releaseTag: { pattern: 'a-{version}-final' } },
        },
      },
    };

    assert.equal(muirReleaseOfTag('a-2.0.0-final', suffixed).version, '2.0.0');
    assert.throws(
      () => muirReleaseOfTag('a-2.0.0', suffixed),
      /a-2\.0\.0 matches the release tag pattern of no release group in nx\.json\./,
    );
  });

  it('takes the characters of a pattern literally', () => {
    const dotted = {
      release: {
        groups: {
          a: { projects: ['a'], releaseTag: { pattern: 'a.{version}' } },
        },
      },
    };

    assert.throws(
      () => muirReleaseOfTag('ab1.0.0', dotted),
      /matches the release tag pattern of no release group/,
    );
  });

  it('refuses a tag with nothing in the place of the version', () => {
    assert.throws(
      () => muirReleaseOfTag('v', nxJson),
      /v matches the release tag pattern of no release group/,
    );
  });

  it('refuses a tag that has text before the prefix', () => {
    assert.throws(
      () => muirReleaseOfTag('xv0.0.1', nxJson),
      /xv0\.0\.1 matches the release tag pattern of no release group/,
    );
  });

  it('skips a group whose pattern has no version placeholder', () => {
    const fixed = {
      release: {
        groups: {
          a: { projects: ['a'], releaseTag: { pattern: 'latest' } },
          b: { projects: ['b'], releaseTag: { pattern: 'b{version}' } },
        },
      },
    };

    assert.throws(
      () => muirReleaseOfTag('latest', fixed),
      /latest matches the release tag pattern of no release group/,
    );
    assert.equal(muirReleaseOfTag('b1', fixed).group, 'b');
  });

  it('fails when nx.json has no release groups', () => {
    const configs = [undefined, {}, { release: {} }];

    assert.deepEqual(
      configs.map((config) =>
        thrownBy(() => muirReleaseOfTag('v0.0.1', config)),
      ),
      configs.map(() => 'TypeError: nx.json has no release groups.'),
    );
  });

  it('fails when a group has no release tag pattern or no projects list', () => {
    const configs = [
      'muir',
      { projects: ['a'] },
      { projects: ['a'], releaseTag: 'v{version}' },
      { projects: ['a'], releaseTag: { pattern: 1 } },
      { projects: 'a', releaseTag: { pattern: 'v{version}' } },
      { projects: ['a', 1], releaseTag: { pattern: 'v{version}' } },
    ];

    assert.deepEqual(
      configs.map((config) =>
        thrownBy(() =>
          muirReleaseOfTag('v0.0.1', { release: { groups: { muir: config } } }),
        ),
      ),
      configs.map(
        () =>
          'TypeError: The release group muir in nx.json needs a releaseTag.pattern and a projects list.',
      ),
    );
  });
});

describe('muirProjectNames', () => {
  it('gives back a list of names', () => {
    assert.deepEqual(muirProjectNames(['a', 'b']), ['a', 'b']);
  });

  it('fails on anything but a list of strings', () => {
    const printed = ['a', ['a', 1]];

    assert.deepEqual(
      printed.map((value) => thrownBy(() => muirProjectNames(value))),
      printed.map(
        () => 'TypeError: nx show projects printed no list of project names.',
      ),
    );
  });
});

describe('muirProjectRoots', () => {
  it("gives each project's root in the order of the projects", () => {
    assert.deepEqual(
      muirProjectRoots(['b', 'a'], {
        a: { data: { root: 'packages/a' } },
        b: { data: { root: 'packages/b' } },
      }),
      ['packages/b', 'packages/a'],
    );
  });

  it('fails on a project the graph does not have', () => {
    assert.throws(() => muirProjectRoots(['c'], {}), {
      message: 'The project graph has no project c.',
    });
  });
});

describe('muirCheckReleaseVersions', () => {
  it('passes when every package holds the version of the tag', () => {
    assert.equal(
      thrownBy(() => {
        muirCheckReleaseVersions('v0.0.1', '0.0.1', [
          { root: 'packages/a', manifest: { version: '0.0.1' } },
        ]);
      }),
      'nothing thrown',
    );
  });

  it('fails, naming the one package that holds another version', () => {
    assert.equal(
      thrownBy(() => {
        muirCheckReleaseVersions('v0.0.2', '0.0.2', [
          { root: 'packages/a', manifest: { version: '0.0.1' } },
        ]);
      }),
      'Error: packages/a/package.json is at 0.0.1, but the tag v0.0.2 says 0.0.2.',
    );
  });

  it('fails, naming each package that holds another version or none on its own line', () => {
    assert.equal(
      thrownBy(() => {
        muirCheckReleaseVersions('v0.0.2', '0.0.2', [
          { root: 'packages/a', manifest: { version: '0.0.1' } },
          { root: 'packages/b', manifest: { version: '0.0.2' } },
          { root: 'packages/c', manifest: 'not an object' },
        ]);
      }),
      'Error: packages/a/package.json is at 0.0.1, but the tag v0.0.2 says 0.0.2.\n' +
        'packages/c/package.json is at undefined, but the tag v0.0.2 says 0.0.2.',
    );
  });
});

/** `name: message` of the error `run` throws, or `nothing thrown`. */
function thrownBy(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    return error instanceof Error
      ? `${error.name}: ${error.message}`
      : `non-error: ${String(error)}`;
  }

  return 'nothing thrown';
}

function runCli(args: readonly string[]): {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
} {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [join(import.meta.dirname, 'release-tag.cli.ts'), ...args],
    {
      encoding: 'utf8',
      windowsHide: true,
      env: { ...process.env, NX_NO_CLOUD: 'true' },
    },
  );

  return { code: status, stdout, stderr };
}

describe('release.yml', () => {
  it("marks as latest the release of a group that nx.json's release groups name", () => {
    const root = join(import.meta.dirname, '..', '..');
    const workflow = readFileSync(
      join(root, '.github', 'workflows', 'release.yml'),
      'utf8',
    );
    const workspace: unknown = JSON.parse(
      readFileSync(join(root, 'nx.json'), 'utf8'),
    );
    const groups =
      typeof workspace === 'object' &&
      workspace !== null &&
      'release' in workspace &&
      typeof workspace.release === 'object' &&
      workspace.release !== null &&
      'groups' in workspace.release &&
      typeof workspace.release.groups === 'object' &&
      workspace.release.groups !== null
        ? Object.keys(workspace.release.groups)
        : [];

    assert.deepEqual(
      [...workflow.matchAll(/outputs\.group == '([^']*)'/g)].map(([, group]) =>
        groups.includes(group ?? ''),
      ),
      [true],
    );
  });
});

describe('release-tag.cli.ts', () => {
  function versionOf(packageName: string): string {
    const manifest: unknown = JSON.parse(
      readFileSync(
        join(import.meta.dirname, `../../packages/${packageName}/package.json`),
        'utf8',
      ),
    );

    return typeof manifest === 'object' &&
      manifest !== null &&
      'version' in manifest
      ? String(manifest.version)
      : '';
  }

  it("prints the release group and its projects' roots for GitHub Actions step outputs", () => {
    const { code, stdout } = runCli([
      `madrox-node-test@${versionOf('madrox-node-test')}`,
    ]);

    assert.equal(code, 0);
    assert.match(
      stdout,
      /^group=madrox-node-test\nroots=packages\/madrox-node-test\npublished=packages\/[\w-]+( packages\/[\w-]+)+\n$/,
    );
  });

  it('prints as published the roots of every release group, whichever group the tag names', () => {
    const published = (tag: string): string[] =>
      /^published=(.*)$/m.exec(runCli([tag]).stdout)?.[1]?.split(' ') ?? [];
    const fromMadrox = published(
      `madrox-node-test@${versionOf('madrox-node-test')}`,
    );

    assert.ok(fromMadrox.includes('packages/madrox-node-test'));
    assert.ok(fromMadrox.includes('packages/proteus-js'));
    assert.equal(new Set(fromMadrox).size, fromMadrox.length);
    assert.deepEqual(published(`v${versionOf('proteus-js')}`), fromMadrox);
  });

  it('prints the roots of a group of several projects separated by spaces', () => {
    const { code, stdout } = runCli([`v${versionOf('proteus-js')}`]);

    assert.equal(code, 0);
    assert.match(
      stdout,
      /^group=muir\nroots=packages\/[\w-]+( packages\/[\w-]+)+\npublished=packages\/[\w-]+( packages\/[\w-]+)+\n$/,
    );
  });

  it('fails, naming each package on its own line, when the packages hold another version than the tag', () => {
    const { code, stdout, stderr } = runCli(['v9.9.9']);

    assert.equal(code, 1);
    assert.equal(stdout, '');
    assert.match(
      stderr,
      /^Error: packages\/[\w-]+\/package\.json is at \S+, but the tag v9\.9\.9 says 9\.9\.9\.\r?\npackages\/[\w-]+\/package\.json is at \S+, but the tag v9\.9\.9 says 9\.9\.9\.\r?$/m,
    );
  });

  it('fails with its usage when no tag is given', () => {
    const { code, stdout, stderr } = runCli([]);

    assert.equal(code, 1);
    assert.equal(stdout, '');
    assert.match(
      stderr,
      /^Error: Usage: node tools\/eslint-rules\/release-tag\.cli\.ts <tag>\r?$/m,
    );
  });
});
