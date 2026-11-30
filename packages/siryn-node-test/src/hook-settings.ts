import { muirSirynNodeTestEnvNames } from './record.ts';

/** What the runner tells the hook in every process of a file run, through the environment. */
export interface MuirSirynNodeTestHookSettings {
  /** Where each process of the file run writes its process record. */
  readonly outDir: string;
  /** The test file, which tells the main process apart. */
  readonly file?: string | undefined;
  readonly dryRun: boolean;
  /** The runner's process, which the main process's group ends with. */
  readonly runnerPid?: number | undefined;
  /** The mutant that the hook activates once the tests start, at runtime activation. */
  readonly activeMutant?: string | undefined;
  readonly hitLimit?: number | undefined;
  readonly memoryLimitMB?: number | undefined;
  /** How long the main process may stay alive after its tests; the hook's own time when undefined. */
  readonly heldOpenMs?: number | undefined;
  /** The file that holds the ids of Stryker's test filter within the test file. */
  readonly filterFile?: string | undefined;
  readonly bail: boolean;
  /** Stryker's timeoutMS, in a mutant run only: how long a test may stay pending once the event loop is empty. */
  readonly stallMs?: number | undefined;
}

const names = muirSirynNodeTestEnvNames;

/**
 * The settings that only the process the runner starts reads. The hook takes them out of the environment, so that a
 * process its tests start, such as one that runs the test file again, does not read them as its own.
 */
const takenNames = [names.file, names.bail, names.stall, names.runner];

/** setTimeout fires at once for a delay longer than this. */
const longestTimerMs = 2 ** 31 - 1;

/** The settings as environment variables; one that is undefined, or a bail that is off, sets none. */
export function muirSirynNodeTestEncodeHookSettings(
  settings: MuirSirynNodeTestHookSettings,
): Record<string, string> {
  const values: readonly (readonly [
    string,
    string | number | boolean | undefined,
  ])[] = [
    [names.out, settings.outDir],
    [names.file, settings.file],
    [names.dryRun, settings.dryRun],
    [names.runner, settings.runnerPid],
    [names.activeMutant, settings.activeMutant],
    [names.hitLimit, settings.hitLimit],
    [names.memoryLimit, settings.memoryLimitMB],
    [names.heldOpen, settings.heldOpenMs],
    [names.filter, settings.filterFile],
    [names.bail, settings.bail || undefined],
    [names.stall, settings.stallMs],
  ];

  return Object.fromEntries(
    values.flatMap(([name, value]) =>
      value === undefined ? [] : [[name, String(value)]],
    ),
  );
}

/** The number in `value` when it is above zero. */
function positive(value: string | undefined): number | undefined {
  const number = Number(value);

  return number > 0 ? number : undefined;
}

/**
 * The settings in `env`, or undefined when it names no output directory, so the process is no part of a file run.
 * Takes the settings that only the started process reads out of `env`.
 */
export function muirSirynNodeTestTakeHookSettings(
  env: Record<string, string | undefined>,
): MuirSirynNodeTestHookSettings | undefined {
  const outDir = env[names.out];

  if (!outDir) {
    return undefined;
  }

  const stallMs = Number(env[names.stall]);
  const settings = {
    outDir,
    file: env[names.file],
    dryRun: env[names.dryRun] === 'true',
    runnerPid: positive(env[names.runner]),
    activeMutant: env[names.activeMutant],
    hitLimit: positive(env[names.hitLimit]),
    memoryLimitMB: positive(env[names.memoryLimit]),
    heldOpenMs: positive(env[names.heldOpen]),
    filterFile: env[names.filter] || undefined,
    bail: env[names.bail] === 'true',
    stallMs:
      Number.isInteger(stallMs) && stallMs > 0 && stallMs <= longestTimerMs
        ? stallMs
        : undefined,
  };

  for (const name of takenNames) {
    Reflect.deleteProperty(env, name);
  }

  return settings;
}

/** The test ids in the test filter's `json`, which the file `file` holds. */
export function muirSirynNodeTestParseFilter(
  file: string,
  json: string,
): Set<string> {
  const ids: unknown = JSON.parse(json);

  if (
    !Array.isArray(ids) ||
    !ids.every((id): id is string => typeof id === 'string')
  ) {
    throw new Error(
      `The test filter ${file} (${names.filter}) holds no JSON array of test ids: ${json}`,
    );
  }

  return new Set(ids);
}
