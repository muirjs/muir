import type {
  MuirSirynPlaywrightServerMutants,
  MuirSirynPlaywrightServerMutantsFile,
} from './server-isolation.ts';
import {
  muirSirynPlaywrightMutateOption,
  type MuirSirynPlaywrightServerMutate,
} from './server-refusal.ts';

/** The webServer side of a test runner process, while server support may be on. */
export interface MuirSirynPlaywrightServerSide {
  readonly mutate: MuirSirynPlaywrightServerMutate;
  /** Holds the control file and the hooked marks of the processes global setup starts. */
  readonly dir: string;
  readonly testIdHosts: readonly string[];
}

/**
 * Whether server support is on in this test runner process:
 * - `off`: `mutate: false`, or `'auto'` once the dry run reached no server-side mutant;
 * - `refused`: `'auto'` refused at init, so this process cannot run server-side mutants;
 * - `pending`: `'auto'` before this process knows what the dry run reached;
 * - `on`: with the server-side mutants the dry run reached, `undefined` until this process knows them.
 */
export type MuirSirynPlaywrightServerSupport =
  | { readonly kind: 'off' }
  | { readonly kind: 'refused' }
  | { readonly kind: 'pending'; readonly side: MuirSirynPlaywrightServerSide }
  | {
      readonly kind: 'on';
      readonly side: MuirSirynPlaywrightServerSide;
      readonly mutants: MuirSirynPlaywrightServerMutants | undefined;
    };

const off: MuirSirynPlaywrightServerSupport = { kind: 'off' };

/** `side` is undefined when `mutate` is false, or when `'auto'` was refused. */
export function muirSirynPlaywrightServerSupportAtInit(
  mutate: MuirSirynPlaywrightServerMutate | false,
  side: MuirSirynPlaywrightServerSide | undefined,
): MuirSirynPlaywrightServerSupport {
  if (mutate === false) {
    return off;
  }

  if (side === undefined) {
    return { kind: 'refused' };
  }

  return mutate === 'auto'
    ? { kind: 'pending', side }
    : { kind: 'on', side, mutants: undefined };
}

/** The process that ran the dry run knows the server-side mutants it reached. */
export function muirSirynPlaywrightServerSupportAfterDryRun(
  support: MuirSirynPlaywrightServerSupport,
  reached: readonly string[],
): MuirSirynPlaywrightServerSupport {
  switch (support.kind) {
    case 'pending':
    case 'on': {
      return support.kind === 'pending' && reached.length === 0
        ? off
        : { kind: 'on', side: support.side, mutants: new Set(reached) };
    }
    case 'refused':
    case 'off': {
      return off;
    }
  }
}

/**
 * Another test runner process learns the dry run's decision from the server mutants file, read only when the
 * decision is still open. An unreadable file leaves the mutants unknown.
 */
export function muirSirynPlaywrightServerSupportFromSandbox(
  support: MuirSirynPlaywrightServerSupport,
  readFile: () => MuirSirynPlaywrightServerMutantsFile,
): MuirSirynPlaywrightServerSupport | { readonly error: string } {
  switch (support.kind) {
    case 'pending': {
      const file = readFile();

      if (!('mutants' in file)) {
        return { kind: 'on', side: support.side, mutants: undefined };
      }

      return file.mutants.size > 0
        ? { kind: 'on', side: support.side, mutants: file.mutants }
        : off;
    }
    case 'refused': {
      const file = readFile();

      if (!('mutants' in file)) {
        return support;
      }

      if (file.mutants.size > 0) {
        return {
          error:
            `${muirSirynPlaywrightMutateOption} is 'auto' and the dry run reached server-side mutants, but this process turned server ` +
            `support off at init (see its warning), so it cannot run them. Set ${muirSirynPlaywrightMutateOption}: true to see the ` +
            'cause as an error.',
        };
      }

      return off;
    }
    case 'on':
    case 'off': {
      return support;
    }
  }
}

export function muirSirynPlaywrightServerSideOf(
  support: MuirSirynPlaywrightServerSupport,
): MuirSirynPlaywrightServerSide | undefined {
  return support.kind === 'pending' || support.kind === 'on'
    ? support.side
    : undefined;
}
