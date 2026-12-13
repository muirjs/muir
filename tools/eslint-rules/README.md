# @muirjs/eslint-rules

The workspace's own ESLint rules, the tests that check the workspace's configs and package READMEs, and the scripts
that read a mutation run's report. It is private.

Rules, which `eslint.config.mjs` turns on:

- `no-assertion-in-iteration`: an assertion in a loop body or an iteration callback, which may run zero times.
- `require-windows-hide`: a child process started with `detached: true` but without `windowsHide: true`, which opens
  a console window on Windows.
- `stryker-disable-comment`: a `// Stryker disable` comment that names `all`, gives no reason, or disables mutators
  for the rest of a file without restoring them.

Checks, run as its tests:

- `stryker-configs.test.ts`: every Stryker config in the workspace fails below a score of 100, mutates only its
  listed files and writes its reports by name, and every job of `ci.yml` stops within 15 minutes, except the mutation
  job, which stops within 30.
- `mutation-matrix.test.ts`: the CI mutation matrix runs every Stryker config, the shards of a config mutate each of
  its files once, and each line-range cut falls between two top-level statements.
- `eslint-config.test.ts`: the guards in `eslint.config.mjs` against `.only`, against disabling the type-safety rules,
  and for `curly`.
- `eslint-severity.test.ts`: every rule the ESLint configs turn on runs at error level.
- `readmes.test.ts`: every package README shows the Muir badge, and its `## Exports` section names only what the
  package's entry exports, its name prefix or its option keys.
- `workspace/banned-words.test.ts`: no file that git tracks or would add, apart from `oss/` and `package-lock.json`,
  uses a banned word outside a code span or an allowed npm package name. `banned-words.ts` lists the words. It runs as
  the `test-integration` target, whose input is the whole workspace, so the `test` target's cache does not depend on
  every file.
- `workspace/internal-ranges.test.ts`: every `dependencies`, `peerDependencies` and `optionalDependencies` entry of a
  `packages/*` manifest that names another workspace package gives that package's exact version. Nx release rewrites
  an exact version to the released one but keeps a range such as `*`, which would then install any later release. It
  runs as the `test-integration` target too.

Run them with `npx nx test @muirjs/eslint-rules`.

Scripts around a mutation run:

- `mutation-matrix.cli.ts`: prints the CI mutation job's matrix as JSON, which the `plan` job in `ci.yml` runs. It
  makes one row per Stryker config, or one per shard where `mutation-shards.json` cuts a config: that file lists
  each shard's `mutate` patterns but the last, and the last shard takes every file of the config the others do not
  name. To move a shard boundary or add a shard, edit `mutation-shards.json`.
- `mutation-inputs.cli.ts`: prints the digest that keys a mutation row's incremental file in `ci.yml`. It reads the
  files and npm packages that `nx show target inputs <project>:mutate-<config> --json` lists for the row and leaves
  out the files Stryker sees: those the row mutates and the test files under its folder. So a change in a package
  the row does not load keeps its cache. When a config loads a package that is not among its project's dependencies,
  add the package's files to the target's inputs, as the `mutation` input in `nx.json` does for the runner and the
  operators, or the key misses its changes.
- `runtime-errors.cli.ts`: the RuntimeError check, which the `mutate-src` and `mutate-test-code` targets in `nx.json`
  run. It fails a mutation run whose report scored no mutant, or that holds a RuntimeError mutant that
  `runtime-errors.json` does not list, as the mutation score leaves those out.
- `mutation-summary.cli.ts`: writes a report's score and its mutants per status to the CI job summary.
- `dist-tags.cli.ts`: prints the npm dist-tags a release moves to a package's new version besides `latest`, one per
  line, computed from its `package.json` as `docs/adr/0017-one-shared-version-whose-major-is-the-strykerjs-major.md`
  defines them. A package of the shared version with no `@stryker-mutator/core` peer gets the StrykerJS majors of
  the other packages' peers; the package that `nx.json`'s `muir` release group leaves out gets none.
  `.github/workflows/release.yml` runs it for each package of the release tag's group.
- `release-tag.cli.ts`: prints the release group of a release tag and its projects' roots, as GitHub Actions step
  outputs, by matching the tag against each group's `releaseTag.pattern` in `nx.json`. It also prints, as `published`,
  the roots of every release group's projects, which `nx release publish` covers whichever tag started the run. It
  fails when a package of the tag's group holds another version than the tag. `.github/workflows/release.yml` runs it
  first.
- `newest-version.cli.ts`: fails when a package in the project roots it is given holds a version lower than the one
  its npm `latest` dist-tag names, read from the registry that `npm_config_registry` names. It passes a package that
  npm does not have or that has no `latest` dist-tag. `.github/workflows/release.yml` runs it on the `published` roots
  before the build. Nx publishes with `--tag=latest`, so npm's own refusal does not apply.
- `release-notes.cli.ts`: prints the GitHub release notes of a release from the project roots it is given: each
  package's `CHANGELOG.md` section for the version in its `package.json`, under a heading that links that version on
  npm. It leaves out a package whose section is only the `entryWhenNoChanges` text that `nx.json` sets for project
  changelogs. `.github/workflows/release.yml` runs it after the publish.
