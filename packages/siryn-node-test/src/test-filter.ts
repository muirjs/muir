import { muirSirynNodeTestWithin } from './record.ts';

/** The test files that hold a test of Stryker's test filter, or that it names itself; every file without a filter. */
export function muirSirynNodeTestFilesFor(
  testFiles: string[],
  testFilter: readonly string[] | undefined,
): string[] {
  if (!testFilter) {
    return testFiles;
  }

  return testFiles.filter((file) =>
    testFilter.some((id) => muirSirynNodeTestWithin(id, file)),
  );
}

/** The ids of Stryker's test filter that `file` holds, which a file run's filter file names. */
export function muirSirynNodeTestFilterWithin(
  testFilter: readonly string[],
  file: string,
): readonly string[] {
  return testFilter.filter((id) => muirSirynNodeTestWithin(id, file));
}
