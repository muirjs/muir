---
status: accepted
---

# A pull request into main needs CI, CodeQL and Nx Cloud CI to pass

The branch ruleset **Main requires CI, CodeQL and Nx Cloud CI** on the default branch requires five checks before a
pull request merges. `gh pr merge --auto` merged pull request #4 at once, while jobs of its CI were still queued and 12
seconds after its Nx Cloud CI run failed, because `main` required no checks. The ruleset lives in the repository's
GitHub settings, so this record names each check and where its name comes from:

| Check                                                  | Posted by                             | Its name comes from                                                                            |
| ------------------------------------------------------ | ------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `CI result`                                            | GitHub Actions (app 15368)            | the `name` of the `result` job in `.github/workflows/ci.yml`                                   |
| `Analyze (actions)`, `Analyze (javascript-typescript)` | GitHub Actions (app 15368)            | the languages of CodeQL's default setup                                                        |
| `CodeQL`                                               | GitHub Advanced Security (app 57789)  | CodeQL's default setup; it fails on new alerts at or above the code scanning failure threshold |
| `Nx Cloud: CI`                                         | Nx Cloud (app 80458), a commit status | `name: CI` in `.nx/pipelines/ci.yaml`                                                          |

Each check is pinned to the app that posts it, so no other app or personal token can post a passing check of the same
name. Every workflow of the repository still posts as GitHub Actions, a pull request's own workflow files included.
Renaming any of these, filtering `on.pull_request` by paths or branches, or moving CodeQL to advanced setup leaves a
required check that never reports, and every pull request then waits for it.

The ruleset also requires a pull request's branch to be up to date with `main` before it merges (the maintainer,
2026-12-13: "Configure the repo so that all PRs must be rebased on `main`"), so the checks ran on what `main` will
hold. A branch catches up by a rebase or by merging `main`, and GitHub offers the update on each pull request that is
behind.

`CI result` needs every other job of `ci.yml` and fails when any of them failed or was cancelled. The mutation job's
rows come from the `plan` job, so their names change with each pull request and the ruleset cannot list them. A test
in `tools/eslint-rules/mutation-matrix.test.ts` checks that `CI result` needs every other job and fails on a failed
or cancelled one. The job runs on
`always()`: on `!cancelled()`, a cancelled run would skip it, and GitHub counts a skipped required check as passed.

## Considered options

- Listing every fixed-name job of `ci.yml` in the ruleset: 25 names at the time of writing, to keep in step with the
  workflow, and still none for the mutation rows.
- A `code_scanning` rule in place of the three CodeQL checks: it gates on alert thresholds rather than on the
  analysis passing, and the maintainer asked for the status checks to pass.
- Letting a branch that is behind `main` merge, and leaving two changes that break only together to the full run on
  every push to `main` ([ADR 0011](0011-gate-on-a-mutation-score-of-100.md)), which catches them after both merge.
  It saves a CI run per open pull request each time `main` moves; the maintainer chose to catch the break first.
- Requiring a linear history, which would force a rebase: it also rules out the merge commits that pull requests merge
  with.

## Consequences

- Each update of `main` leaves every open pull request behind, and its full CI, mutation rows included, runs again
  once the branch is updated. Auto-merge waits until then.

- Repository admins can bypass the ruleset. Pushing the release commit to `main` ([Release the
  packages](../releasing.md), step 5) and pushing a rewritten `main` (AGENTS.md, Git history) need that bypass, as a
  required check also rejects a direct push of a commit that no check ran on.
- When a new push cancels a run, its `CI result` job still waits for a runner before it fails, and the new run waits
  for the concurrency group until then: on pull request #5, about four minutes while `main`'s run held most runners.
- A language that CodeQL's default setup adds later is analysed but not required until the ruleset names its
  `Analyze` check.
- Whether Nx Cloud posts `Nx Cloud: CI` on a pull request from a fork is not known yet. If it does not, a fork's pull
  request waits for that check until a maintainer merges it with the bypass.

Evidence: pull request #4 and its Nx Cloud CI run (`e2e:test` failed with `ERR_MODULE_NOT_FOUND`); ruleset 29415988.
