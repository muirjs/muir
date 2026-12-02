import type { Readable } from 'node:stream';

import { muirIsRecord } from './report.ts';

/** The parts of Verdaccio 6.11.2's Express request, response and app that the middleware uses. */
interface Request {
  readonly query: Record<string, unknown>;
  readonly url: string;
  readonly remote_user: unknown;
}

interface Response {
  status(code: number): { json(body: unknown): void };
}

type Next = (error?: unknown) => void;

interface App {
  get(
    path: string,
    handler: (req: Request, res: Response, next: Next) => void,
  ): void;
}

interface Auth {
  allow_access(
    target: { readonly packageName: string },
    user: unknown,
    callback: (error: unknown, allowed?: boolean) => void,
  ): void;
}

interface Storage {
  search(
    startKey: number,
    options: { readonly req: Request; readonly url: string },
  ): Readable;
}

export interface MuirSearchedPackage {
  readonly name: string;
  readonly keywords: readonly string[];
  readonly manifest: Record<string, unknown>;
}

const keywordsQuery = /^keywords:(\S+)$/;

/** The keywords a `/-/v1/search` text asks for, as npm's `keywords:a,b` qualifier writes them, or none for other text. */
export function muirSearchedKeywords(text: unknown): readonly string[] {
  const match =
    typeof text === 'string' ? keywordsQuery.exec(text.trim()) : null;

  return match?.[1]?.split(',') ?? [];
}

/** The packages in one item of Verdaccio's search stream, which is a package or a list of `{ package }` entries. */
export function muirSearchedPackages(
  item: unknown,
): readonly MuirSearchedPackage[] {
  const manifests = Array.isArray(item)
    ? item.map((entry: unknown) =>
        muirIsRecord(entry) ? entry['package'] : undefined,
      )
    : [item];

  return manifests.flatMap((manifest): readonly MuirSearchedPackage[] => {
    if (!muirIsRecord(manifest) || typeof manifest['name'] !== 'string') {
      return [];
    }

    const keywords = manifest['keywords'];

    return [
      {
        name: manifest['name'],
        keywords: Array.isArray(keywords)
          ? keywords.filter(
              (keyword): keyword is string => typeof keyword === 'string',
            )
          : [],
        manifest,
      },
    ];
  });
}

/** The search response for the packages that carry one of `wanted` and that `allowed` lets the user see, each once. */
export async function muirKeywordSearchResponse(
  packages: readonly MuirSearchedPackage[],
  wanted: readonly string[],
  allowed: (name: string) => Promise<boolean>,
): Promise<{ readonly objects: readonly unknown[]; readonly total: number }> {
  const matching = [
    ...new Map(
      packages
        .filter(({ keywords }) =>
          wanted.some((keyword) => keywords.includes(keyword)),
        )
        .map((found) => [found.name, found]),
    ).values(),
  ];
  const visible = await Promise.all(matching.map(({ name }) => allowed(name)));
  const objects = matching
    .filter((_found, index) => visible[index])
    .map(({ manifest }) => {
      const distTags = manifest['dist-tags'];

      return {
        package: {
          ...manifest,
          version:
            manifest['version'] ??
            (muirIsRecord(distTags) ? distTags['latest'] : undefined),
        },
        score: {
          final: 1,
          detail: { quality: 1, popularity: 1, maintenance: 1 },
        },
        searchScore: 1,
      };
    });

  return { objects, total: objects.length };
}

/**
 * A Verdaccio middleware plugin that answers `npm search keywords:<k>`, which `npm init stryker` sends to list the
 * test runners, from the packages the registry holds. Verdaccio 6.11.2 matches search text against names only.
 */
export default function muirKeywordSearch(): {
  register_middlewares(app: App, auth: Auth, storage: Storage): void;
} {
  return {
    register_middlewares(app, auth, storage) {
      app.get('/-/v1/search', (req, res, next) => {
        const wanted = muirSearchedKeywords(req.query['text']);

        if (wanted.length === 0) {
          next();

          return;
        }

        const found: MuirSearchedPackage[] = [];
        const stream = storage.search(0, { req, url: req.url });

        stream.on('data', (item: unknown) => {
          found.push(...muirSearchedPackages(item));
        });
        stream.on('error', next);
        stream.on('end', () => {
          const allowed = (packageName: string) =>
            new Promise<boolean>((resolve) => {
              auth.allow_access(
                { packageName },
                req.remote_user,
                (error, ok) => {
                  resolve(
                    (error === null || error === undefined) && ok === true,
                  );
                },
              );
            });

          muirKeywordSearchResponse(found, wanted, allowed).then((body) => {
            res.status(200).json({ ...body, time: new Date().toUTCString() });
          }, next);
        });
      });
    },
  };
}
