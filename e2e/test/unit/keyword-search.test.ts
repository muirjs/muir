import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  muirKeywordSearchResponse,
  muirSearchedKeywords,
  muirSearchedPackages,
} from '../../src/keyword-search.ts';

const runner = {
  name: '@muirsiryn/nodetest',
  keywords: ['@stryker-mutator/test-runner-plugin', 'stryker'],
};
const reporter = { name: 'reporter', keywords: ['stryker'] };

describe('searchedKeywords', () => {
  it('reads the keywords of a keywords: qualifier', () => {
    assert.deepEqual(muirSearchedKeywords(' keywords:a,b '), ['a', 'b']);
  });

  it('reads no keyword from other text, so the plain search answers it', () => {
    assert.deepEqual(
      [
        muirSearchedKeywords('stryker'),
        muirSearchedKeywords('keywords:a b'),
        muirSearchedKeywords(undefined),
      ],
      [[], [], []],
    );
  });
});

describe('searchedPackages', () => {
  it('reads a package and a list of package entries, leaving out entries without a name', () => {
    assert.deepEqual(
      [
        muirSearchedPackages(runner).map(({ name, keywords }) => ({
          name,
          keywords,
        })),
        muirSearchedPackages([
          { package: reporter },
          { package: { keywords: ['x'] } },
          'other',
        ]).map(({ name, keywords }) => ({ name, keywords })),
      ],
      [[runner], [reporter]],
    );
  });

  it('keeps only the string keywords', () => {
    assert.deepEqual(
      muirSearchedPackages({ name: 'p', keywords: ['a', 1] })[0]?.keywords,
      ['a'],
    );
  });
});

describe('keywordSearchResponse', () => {
  const allowAll = () => Promise.resolve(true);

  it('answers with each package that carries a wanted keyword once, as npm search reads it', async () => {
    const packages = [
      ...muirSearchedPackages(runner),
      ...muirSearchedPackages(runner),
      ...muirSearchedPackages(reporter),
    ];

    assert.deepEqual(
      await muirKeywordSearchResponse(
        packages,
        ['@stryker-mutator/test-runner-plugin'],
        allowAll,
      ),
      {
        objects: [
          {
            package: { ...runner, version: undefined },
            score: {
              final: 1,
              detail: { quality: 1, popularity: 1, maintenance: 1 },
            },
            searchScore: 1,
          },
        ],
        total: 1,
      },
    );
  });

  it("gives a package without a version its latest dist-tag's version", async () => {
    const tagged = { ...runner, 'dist-tags': { latest: '1.2.3' } };
    const { objects } = await muirKeywordSearchResponse(
      muirSearchedPackages(tagged),
      ['stryker'],
      allowAll,
    );

    assert.deepEqual(objects, [
      {
        package: { ...tagged, version: '1.2.3' },
        score: {
          final: 1,
          detail: { quality: 1, popularity: 1, maintenance: 1 },
        },
        searchScore: 1,
      },
    ]);
  });

  it('leaves out a package the user may not see', async () => {
    const { total } = await muirKeywordSearchResponse(
      [...muirSearchedPackages(runner), ...muirSearchedPackages(reporter)],
      ['stryker'],
      (name) => Promise.resolve(name === 'reporter'),
    );

    assert.equal(total, 1);
  });
});
