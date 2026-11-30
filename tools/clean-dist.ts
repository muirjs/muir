// The release runs this before its build: tsc --build never removes the output of a source file that was renamed or
// deleted, so the tarballs would ship it. Run: node tools/clean-dist.ts
import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

/** Removes the `dist` folder of each package in `packagesDir`. */
export function muirCleanDist(packagesDir: string): void {
  for (const name of readdirSync(packagesDir)) {
    rmSync(join(packagesDir, name, 'dist'), { recursive: true, force: true });
  }
}

if (process.argv[1] === import.meta.filename) {
  muirCleanDist(join(import.meta.dirname, '..', 'packages'));
}
