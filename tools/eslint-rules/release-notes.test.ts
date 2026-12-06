import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, type TestContext } from 'node:test';

import {
  muirChangelogSection,
  muirNoChangesEntry,
  muirReleasedPackage,
  muirReleaseNotes,
} from './release-notes.ts';

const noChanges = 'No changes apart from the version.';

const changelog = [
  '## 0.1.1 (2026-12-20)',
  '',
  noChanges,
  '',
  '## 0.1.0 (2026-12-13)',
  '',
  '### 🚀 Features',
  '',
  '- add a reporter',
  '',
  '### 🩹 Fixes',
  '',
  '- keep the order',
  '',
  '# 0.0.20 (2026-12-10)',
  '',
  '- an entry of 0.0.20',
  '',
  '## 0.0.2 (2026-12-06)',
  '',
  '- an entry of 0.0.2',
  '',
].join('\n');

function thrownBy(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    return error instanceof Error
      ? `${error.name}: ${error.message}`
      : String(error);
  }

  return 'nothing thrown';
}

describe('muirChangelogSection', () => {
  it('takes the body of the version under a heading with a date, up to the next first- or second-level heading', () => {
    assert.equal(
      muirChangelogSection(changelog, '0.1.0'),
      '### 🚀 Features\n\n- add a reporter\n\n### 🩹 Fixes\n\n- keep the order',
    );
  });

  it('ends a section at a major version heading', () => {
    assert.equal(muirChangelogSection(changelog, '0.1.1'), noChanges);
  });

  it('takes the last section up to the end of the changelog', () => {
    assert.equal(
      muirChangelogSection(changelog, '0.0.2'),
      '- an entry of 0.0.2',
    );
  });

  it('takes the section of a major version under a heading with no date', () => {
    assert.equal(
      muirChangelogSection(
        '# 1.0.0\n\n- an entry of 1.0.0\n\n## 0.1.0\n',
        '1.0.0',
      ),
      '- an entry of 1.0.0',
    );
  });

  it('reads a changelog with Windows line endings', () => {
    assert.equal(
      muirChangelogSection(
        '## 0.1.0 (2026-12-13)\r\n\r\n- one\r\n- two\r\n',
        '0.1.0',
      ),
      '- one\n- two',
    );
  });

  it('keeps every line of a section with no blank lines around it', () => {
    const tight = '## 0.1.1\n- new\n## 0.1.0\n- one\n- two';

    assert.deepEqual(
      [
        muirChangelogSection(tight, '0.1.1'),
        muirChangelogSection(tight, '0.1.0'),
      ],
      ['- new', '- one\n- two'],
    );
  });

  it('finds no section for a version the changelog has no heading for', () => {
    assert.equal(muirChangelogSection(changelog, '0.0.3'), undefined);
  });

  it('takes no third-level heading as a version heading', () => {
    assert.equal(
      muirChangelogSection('### 0.1.0\n\n- an entry\n', '0.1.0'),
      undefined,
    );
  });

  it('takes no heading with more than a date after the version as a version heading', () => {
    assert.equal(
      muirChangelogSection('## 0.1.0 is next\n\n- an entry\n', '0.1.0'),
      undefined,
    );
  });
});

describe('muirReleaseNotes', () => {
  it('puts each changed package under a heading that links its version on npm', () => {
    assert.equal(
      muirReleaseNotes(
        [
          { name: '@muirjs/proteus-js', version: '0.1.0', changelog },
          { name: '@muirjs/proteus-node', version: '0.0.2', changelog },
        ],
        noChanges,
      ),
      [
        '## [@muirjs/proteus-js](https://www.npmjs.com/package/@muirjs/proteus-js/v/0.1.0)',
        '',
        '### 🚀 Features',
        '',
        '- add a reporter',
        '',
        '### 🩹 Fixes',
        '',
        '- keep the order',
        '',
        '## [@muirjs/proteus-node](https://www.npmjs.com/package/@muirjs/proteus-node/v/0.0.2)',
        '',
        '- an entry of 0.0.2',
        '',
      ].join('\n'),
    );
  });

  it('leaves out a package with no changes and a package with no section for its version', () => {
    assert.equal(
      muirReleaseNotes(
        [
          { name: '@muirjs/proteus-js', version: '0.1.1', changelog },
          { name: '@muirjs/proteus-node', version: '0.0.3', changelog },
          { name: '@muirjs/proteus-react', version: '0.0.2', changelog },
        ],
        noChanges,
      ),
      '## [@muirjs/proteus-react](https://www.npmjs.com/package/@muirjs/proteus-react/v/0.0.2)\n\n- an entry of 0.0.2\n',
    );
  });

  it('says so when no package changed', () => {
    assert.equal(
      muirReleaseNotes(
        [{ name: '@muirjs/proteus-js', version: '0.1.1', changelog }],
        noChanges,
      ),
      'No package changed apart from its version.\n',
    );
  });
});

describe('muirReleasedPackage', () => {
  it('takes the name and version of the manifest', () => {
    assert.deepEqual(
      muirReleasedPackage(
        { name: '@muirjs/proteus-js', version: '0.1.0', private: false },
        changelog,
      ),
      { name: '@muirjs/proteus-js', version: '0.1.0', changelog },
    );
  });

  it('rejects a manifest with no name, no version or no fields', () => {
    assert.deepEqual(
      [{ version: '0.1.0' }, { name: '@muirjs/proteus-js' }, null].map(
        (manifest) => thrownBy(() => muirReleasedPackage(manifest, changelog)),
      ),
      Array.from(
        { length: 3 },
        () => 'TypeError: The manifest names no package and version.',
      ),
    );
  });
});

describe('muirNoChangesEntry', () => {
  it('takes the entry nx.json sets for a package with no changes', () => {
    assert.equal(
      muirNoChangesEntry({
        release: {
          changelog: { projectChangelogs: { entryWhenNoChanges: noChanges } },
        },
      }),
      noChanges,
    );
  });

  it('rejects an entry text with a placeholder Nx fills in per package', () => {
    assert.throws(
      () =>
        muirNoChangesEntry({
          release: {
            changelog: {
              projectChangelogs: {
                entryWhenNoChanges: 'No changes in {projectName}.',
              },
            },
          },
        }),
      {
        message:
          'The entryWhenNoChanges text in nx.json holds a placeholder, which the release notes cannot match.',
      },
    );
  });

  it('rejects an nx.json that sets no entry text', () => {
    assert.deepEqual(
      [
        { release: { changelog: { projectChangelogs: true } } },
        {
          release: {
            changelog: { projectChangelogs: { entryWhenNoChanges: false } },
          },
        },
        null,
      ].map((nxJson) => thrownBy(() => muirNoChangesEntry(nxJson))),
      Array.from(
        { length: 3 },
        () =>
          'TypeError: nx.json sets no release.changelog.projectChangelogs.entryWhenNoChanges text.',
      ),
    );
  });
});

function runCli(args: readonly string[]): {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
} {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [join(import.meta.dirname, 'release-notes.cli.ts'), ...args],
    { encoding: 'utf8', windowsHide: true },
  );

  return { code: status, stdout, stderr };
}

async function projectRoot(
  t: TestContext,
  manifest: unknown,
  text: string,
): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'muir-release-notes-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, 'package.json'), JSON.stringify(manifest));
  await writeFile(join(dir, 'CHANGELOG.md'), text);

  return dir;
}

describe('release-notes.cli.ts', () => {
  it("prints the notes of the projects' changelogs, leaving out a project with the no-changes entry of nx.json", async (t) => {
    const changed = await projectRoot(
      t,
      { name: '@muirjs/proteus-js', version: '0.0.2' },
      changelog,
    );
    const unchanged = await projectRoot(
      t,
      { name: '@muirjs/proteus-node', version: '0.1.1' },
      changelog,
    );

    assert.deepEqual(runCli([changed, unchanged]), {
      code: 0,
      stdout:
        '## [@muirjs/proteus-js](https://www.npmjs.com/package/@muirjs/proteus-js/v/0.0.2)\n\n- an entry of 0.0.2\n',
      stderr: '',
    });
  });

  it('fails with its usage when no project root is given', () => {
    const { code, stdout, stderr } = runCli([]);

    assert.deepEqual(
      { failed: code !== 0, stdout },
      { failed: true, stdout: '' },
    );
    assert.match(
      stderr,
      /^Error: Usage: node tools\/eslint-rules\/release-notes\.cli\.ts <project root>\.\.\.\r?$/m,
    );
  });
});
