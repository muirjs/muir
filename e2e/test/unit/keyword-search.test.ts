import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { describe, it } from 'node:test';
import { setImmediate } from 'node:timers/promises';

import muirKeywordSearch, {
  muirKeywordSearchResponse,
  muirSearchedKeywords,
  muirSearchedPackages,
} from '../../src/keyword-search.ts';
import { muirIsRecord } from '../../src/report.ts';

type Registered = Parameters<
  ReturnType<typeof muirKeywordSearch>['register_middlewares']
>;
type App = Registered[0];
type Handler = Parameters<App['get']>[1];
type Request = Parameters<Handler>[0];
type Response = Parameters<Handler>[1];

type Outcome =
  | { readonly next: unknown }
  | { readonly status: number; readonly body: unknown };

/** Registers the middleware on a fake app and serves one search with `text` from `stream`. */
async function search(
  text: unknown,
  stream: Readable,
  access: (packageName: string) => readonly [unknown, boolean | undefined],
) {
  const paths: string[] = [];
  const handlers: Handler[] = [];
  const searches: unknown[] = [];
  const accesses: unknown[] = [];
  const app: App = {
    get(path, handler) {
      paths.push(path);
      handlers.push(handler);
    },
  };
  const auth: Registered[1] = {
    allow_access(target, user, callback) {
      accesses.push([target, user]);
      callback(...access(target.packageName));
    },
  };
  const storage: Registered[2] = {
    search(startKey, options) {
      searches.push([startKey, options]);

      return stream;
    },
  };

  muirKeywordSearch().register_middlewares(app, auth, storage);

  const [handler] = handlers;

  if (handler === undefined) {
    throw new Error('The middleware registered no handler.');
  }

  const req: Request = {
    query: { text },
    url: '/-/v1/search?text=x',
    remote_user: 'alice',
  };
  const outcomes: Outcome[] = [];

  await new Promise<void>((resolve) => {
    const res: Response = {
      status: (status) => ({
        json: (body) => {
          outcomes.push({ status, body });
          resolve();
        },
      }),
    };

    handler(req, res, (error) => {
      outcomes.push({ next: error });
      resolve();
    });
  });
  // Lets a second answer to the same request show.
  await setImmediate();

  return { paths, req, searches, accesses, outcomes };
}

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
        muirSearchedKeywords('stryker keywords:a'),
        muirSearchedKeywords(undefined),
      ],
      [[], [], [], []],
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
      [
        muirSearchedPackages({ name: 'p', keywords: ['a', 1] })[0]?.keywords,
        muirSearchedPackages({ name: 'p' })[0]?.keywords,
      ],
      [['a'], []],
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

  it('answers with a package that carries any one of the wanted keywords', async () => {
    const { total } = await muirKeywordSearchResponse(
      muirSearchedPackages(reporter),
      ['other', 'stryker'],
      allowAll,
    );

    assert.equal(total, 1);
  });

  it("keeps a package's own version over its latest dist-tag", async () => {
    const { objects } = await muirKeywordSearchResponse(
      muirSearchedPackages({
        ...reporter,
        version: '2.0.0',
        'dist-tags': { latest: '1.0.0' },
      }),
      ['stryker'],
      allowAll,
    );

    assert.deepEqual(
      objects.map((object) =>
        muirIsRecord(object) && muirIsRecord(object['package'])
          ? object['package']['version']
          : undefined,
      ),
      ['2.0.0'],
    );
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

describe('keywordSearch', () => {
  const strykerPackage = (packageName: string) => ({
    name: packageName,
    keywords: ['stryker'],
  });

  it('passes other search text on to the next handler without searching', async () => {
    const { paths, searches, outcomes } = await search(
      'stryker',
      Readable.from([]),
      () => [null, true],
    );

    assert.deepEqual(
      { paths, searches, outcomes },
      {
        paths: ['/-/v1/search'],
        searches: [],
        outcomes: [{ next: undefined }],
      },
    );
  });

  it('answers a keywords search with the packages the user may see', async () => {
    const verdicts = new Map<string, readonly [unknown, boolean | undefined]>([
      ['null-error', [null, true]],
      ['no-error', [undefined, true]],
      ['error', [new Error('denied'), true]],
      ['refused', [null, false]],
    ]);
    const before = Date.now();
    const { req, searches, accesses, outcomes } = await search(
      'keywords:stryker',
      Readable.from([
        strykerPackage('null-error'),
        [
          { package: strykerPackage('no-error') },
          { package: strykerPackage('error') },
        ],
        strykerPackage('refused'),
        { name: 'other', keywords: ['x'] },
      ]),
      (packageName) => verdicts.get(packageName) ?? [null, false],
    );

    assert.deepEqual(searches, [[0, { req, url: req.url }]]);
    assert.deepEqual(
      accesses,
      [...verdicts.keys()].map((packageName) => [{ packageName }, 'alice']),
    );
    assert.equal(outcomes.length, 1);

    const [outcome] = outcomes;

    assert.ok(outcome);
    assert.ok('status' in outcome);
    assert.ok(muirIsRecord(outcome.body));

    const { time, ...body } = outcome.body;

    assert.deepEqual(
      { status: outcome.status, body },
      {
        status: 200,
        body: await muirKeywordSearchResponse(
          [
            ...muirSearchedPackages(strykerPackage('null-error')),
            ...muirSearchedPackages(strykerPackage('no-error')),
          ],
          ['stryker'],
          () => Promise.resolve(true),
        ),
      },
    );
    assert.equal(typeof time, 'string');
    assert.ok(
      Math.abs(Date.parse(String(time)) - before) < 60_000,
      String(time),
    );
  });

  it('passes a search error on to the next handler, and answers nothing', async () => {
    const failure = new Error('storage failed');
    const { outcomes } = await search(
      'keywords:stryker',
      new Readable({
        objectMode: true,
        read() {
          this.destroy(failure);
        },
      }),
      () => [null, true],
    );

    assert.deepEqual(outcomes, [{ next: failure }]);
  });
});
