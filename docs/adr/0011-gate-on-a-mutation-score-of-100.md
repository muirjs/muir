---
status: accepted
---

# Gate every project on a mutation score of 100, on every pull request push

Every Stryker configuration sets `thresholds` to `{ high: 100, low: 100, break: 100 }`, so a surviving mutant fails the
build. The mutation score is the workspace's only measure of its tests. There is no code coverage tool, because a
mutant in code that no test reaches is `NoCoverage`, which already keeps the score below 100. Mutation testing runs on
every pull request push and every push to `main`. When it got slow, the runs were made faster instead of less
frequent.

## Considered options

- A code coverage tool beside the score: it would add a number that the score already accounts for.
- A lower break threshold, or Stryker's default of no break: survivors would accumulate, and the score would no longer
  show that the tests catch every mutant.
- Mutation testing only on pushes to `main`: a change would merge before its survivors showed.

## Consequences

- Code in which no mutator makes a mutant, and mutants that a configuration excludes or Stryker ignores, do not show
  in the score.
- Pull requests run Stryker's incremental mode from a cache, and pushes to `main` run with `--force`, because an
  incremental run was measured reusing a static mutant's `Survived` result after a test that kills it was added. The
  cache key holds every input Stryker cannot see.
- A newer push cancels a pull request's running mutation jobs. Pushes to `main` are never cancelled, so the baseline
  stays complete.
- The runner's source configuration runs as three CI shards. With the break at 100, every shard passing means the same
  as the whole run passing.
- Two checks close gaps in `break: 100`. A run whose `mutate` patterns match no file scores `NaN` and would pass.
  Stryker leaves `RuntimeError` mutants out of the score, so each such mutant must be listed with a reason.
- Tests pin every configuration's thresholds at 100 and keep the `mutate` globs from shrinking.
- 2026-11-30: three configurations are the exception. The demo app's browser configurations, `stryker.ct.config.ts`,
  `stryker.e2e.config.ts` and `stryker.e2e.ui.config.ts`, which the `browser` CI job runs, set `break` one mutant below
  their last measured score (74, 81 and 46), because a browser run can flip one mutant. The pin test reads only the
  `stryker*.config.mjs` files, so it does not cover them.
- 2026-12-02: the cache key holds the inputs that Nx resolves for the row's mutate target, less the files Stryker
  sees, instead of every package's source, so a pull request that changes one package runs the rows that load it in
  full and the others incrementally. A shard's key now also holds the files of its config that the other shards
  mutate, which its run loads but Stryker does not see. The `mutation` input in `nx.json` names the packages every
  config loads (`tools/eslint-rules/mutation-inputs.cli.ts`).

Evidence: 640d51b, f25956a, c0a886e, e9c15fe, 6d28f6e, 58dec84, 982e00d, 2273666, 3ae9b49, 6e9ace0.
