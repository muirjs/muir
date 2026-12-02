import { muirExec } from './exec.ts';
import { muirNpmCli } from './fixture.ts';
import { muirIsRecord } from './report.ts';

/** The files that `npm pack` would put in the tarball of the package in `packageDir`. */
export async function muirPackedFiles(packageDir: string): Promise<string[]> {
  const { exitCode, stdout, stderr } = await muirExec(
    process.execPath,
    [muirNpmCli(process.env, process.execPath), 'pack', '--dry-run', '--json'],
    { cwd: packageDir },
  );

  if (exitCode !== 0) {
    throw new Error(`npm pack --dry-run failed in ${packageDir}:\n${stderr}`);
  }

  return muirPackedPaths(stdout);
}

/** The file paths in what `npm pack --dry-run --json` printed. */
export function muirPackedPaths(stdout: string): string[] {
  const packed: unknown = JSON.parse(stdout);
  // npm 11 prints an array of packed packages, npm 12 an object keyed by package name; Object.values reads both.
  const entries: readonly unknown[] = Object.values(packed ?? {});
  const [entry] = entries;
  const files = muirIsRecord(entry) ? entry['files'] : undefined;

  if (!Array.isArray(files)) {
    throw new Error(`npm pack printed no files:\n${stdout}`);
  }

  return files.map((file: unknown) =>
    muirIsRecord(file) ? String(file['path']) : '',
  );
}
