import type { MuirMoiraMutatorsMutatorOptions } from '../src/select.ts';

// The typecheck runs these: each const's type is false or true by the options type, so a wrong type fails to compile.

/** A package with both tiers types extended and experimental. */
export const experimentalWithTier: 'experimental' extends keyof MuirMoiraMutatorsMutatorOptions<
  'MuirMoiraMutatorsOptInA',
  'MuirMoiraMutatorsExperimentalA'
>
  ? true
  : false = true;

export const extendedWithTier: 'extended' extends keyof MuirMoiraMutatorsMutatorOptions<
  'MuirMoiraMutatorsOptInA',
  'MuirMoiraMutatorsExperimentalA'
>
  ? true
  : false = true;

/** A tier that has no mutators gets no key, as the install rejects it. */
export const experimentalWithoutTier: 'experimental' extends keyof MuirMoiraMutatorsMutatorOptions<
  'MuirMoiraMutatorsOptInA',
  never
>
  ? true
  : false = false;

export const extendedWithoutTier: 'extended' extends keyof MuirMoiraMutatorsMutatorOptions<
  never,
  'MuirMoiraMutatorsExperimentalA'
>
  ? true
  : false = false;

export const onlyUndefinedWithoutTiers: MuirMoiraMutatorsMutatorOptions<
  never,
  never
>['experimental'] extends undefined
  ? true
  : false = true;
