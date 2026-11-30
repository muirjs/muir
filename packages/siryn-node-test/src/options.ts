import {
  muirSirynNodeTestIsBoolean,
  muirSirynNodeTestIsNumber,
  muirSirynNodeTestIsObject,
  muirSirynNodeTestIsStrings,
  muirSirynNodeTestOptional,
} from './guards.ts';
import schema from './schema/node-test-runner-options.json' with { type: 'json' };

/** Options under `muirSirynNodeTest` in the Stryker configuration, which `schema/node-test-runner-options.json` describes. */
export interface MuirSirynNodeTestOptions {
  readonly testFiles?: readonly string[];
  readonly nodeArgs?: readonly string[];
  readonly maxMemoryMB?: number;
  readonly experimentalWorkerCopy?: boolean;
}

export const muirSirynNodeTestOptionDefaults =
  schema.properties.muirSirynNodeTest.properties;

/** The Node.js major versions the runner supports, each with its oldest supported minor version. */
const minorFloors = new Map([
  [22, 20],
  [24, 11],
  [26, 13],
]);

/** The Node.js versions the runner supports, as `engines` in package.json says. */
export const muirSirynNodeTestNodeRange = [...minorFloors]
  .map(([major, minor]) => `^${major}.${minor}.0`)
  .join(' || ');

export function muirSirynNodeTestSupportsNode(version: string): boolean {
  // Stryker disable next-line MuirProteusJsNumericLiteral: equivalent, as a Node.js version always has a major and a minor part
  const [major = 0, minor = 0] = version.split('.').map(Number);

  return minor >= (minorFloors.get(major) ?? Infinity);
}

function notOptions(field?: string): never {
  const message = 'not valid muirSirynNodeTest options';

  throw new Error(field === undefined ? message : `${message}: ${field}`);
}

/** Stryker checks the options against the schema first; this proves the fields the runner reads. */
export function muirSirynNodeTestParseOptions(
  value: unknown,
): MuirSirynNodeTestOptions {
  if (value === undefined) {
    return {};
  }

  if (!muirSirynNodeTestIsObject(value)) {
    notOptions();
  }

  const { testFiles, nodeArgs, maxMemoryMB, experimentalWorkerCopy } = value;

  return {
    ...muirSirynNodeTestOptional(
      'testFiles',
      testFiles,
      muirSirynNodeTestIsStrings,
      notOptions,
    ),
    ...muirSirynNodeTestOptional(
      'nodeArgs',
      nodeArgs,
      muirSirynNodeTestIsStrings,
      notOptions,
    ),
    ...muirSirynNodeTestOptional(
      'maxMemoryMB',
      maxMemoryMB,
      muirSirynNodeTestIsNumber,
      notOptions,
    ),
    ...muirSirynNodeTestOptional(
      'experimentalWorkerCopy',
      experimentalWorkerCopy,
      muirSirynNodeTestIsBoolean,
      notOptions,
    ),
  };
}
