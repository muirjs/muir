---
status: accepted
---

# Publish from GitHub Actions when a release tag is pushed

The maintainer versions, commits and tags on their own machine with `nx release`, and pushes. Each pushed tag,
`v<version>` for the shared version or `madrox-node-test@<version>`, starts `.github/workflows/release.yml`, which
publishes to npm with provenance through npm trusted publishing (OIDC), so after the first release no publish token is
stored in GitHub.

## Considered options

- Run all of `nx release` in GitHub Actions from a manual dispatch: the workflow would need a credential that can push
  the release commit to `main`.
- Bootstrap trusted publishing with staged publishing: each new package's first version would wait for a 2FA
  approval. It was turned down for the `0.0.0-stage` placeholder it leaves in each package's version history, but
  the token publish of 0.0.1 left one in every package too.
- Publish 0.0.1 from the maintainer's machine: 0.0.1 would have no provenance.
- Allow only staged publishing for the trusted publishers: every release would need a 2FA approval for each package.
- Write the changelog at the first release: it would list every commit since the repository began, breaking changes
  included, for versions nobody could install.
- Publish with `nx release publish --groups`: it also publishes each project that depends on the group's projects.
  The shared version's packages list `@muirjs/madrox-node-test` as a devDependency, so a `madrox-node-test` run would
  publish them too, unbuilt. Setting `updateDependents` to `auto` would stop that, but it also changes how the groups
  version, which [ADR 0017](0017-one-shared-version-whose-major-is-the-strykerjs-major.md) records.
- Build in one job and publish from another that has `id-token: write`: the publish job still runs `npm ci` for Nx,
  so dependency install scripts still run where a publish token can be minted.
- Create the GitHub releases with Nx's `createRelease`: for project changelogs it creates one GitHub release per
  project, so the shared version's tag would get 21.
- Let GitHub generate the release notes: they list the pull requests merged since the previous tag, not what changed
  in each package.
- Also publish to GitHub Packages: its npm registry needs an access token to install even a public package, it has no
  npm provenance, and a package's scope must be the GitHub account that hosts it, which `@muirsiryn` is not.

## Consequences

- npm adds a trusted publisher only to a package that exists. So the first release, 0.0.1, publishes with a granular
  access token that expires within days. The token is stored as `NPM_TOKEN` in the GitHub environment `npm`, and is
  deleted once 0.0.1 is out.
- A package added later gets no token. The maintainer publishes a deprecated placeholder version `0.0.0` of it from
  their machine with 2FA, adds its trusted publisher, and the next release publishes its first real version with
  provenance. A token for the first version was turned down: npm stops 2FA-bypass tokens from publishing directly
  in January 2027, and the published packages disallow them. Publishing the first real version from the maintainer's
  machine was turned down because that version would have no provenance.
- The first release writes no changelog. Each package's `CHANGELOG.md` starts at the release after 0.0.1.
- The job runs in the environment `npm`, which accepts only the two tag patterns and needs the maintainer's approval
  for each run. A tag ruleset lets only repository admins create, move or delete those tags.
- `tools/eslint-rules/release-tag.cli.ts` finds the release group by each group's `releaseTag.pattern` in `nx.json`,
  and fails when the packages hold another version than the tag. The tag patterns also appear in the workflow's
  trigger and the environment's rules, which GitHub cannot read from `nx.json`.
- The workflow builds every project tagged `type:lib`, the projects of both release groups, then publishes with `nx release publish --excludeTaskDependencies`. It publishes
  every release project whose version npm lacks, whichever tag started the run. Nx publishes one release group at a
  time, and without `--excludeTaskDependencies` the shared version's run published `@muirjs/madrox-node-test` a
  second time, seconds after the first, which npm refused with a 409 while its registry did not yet list the new
  version. Runs go one at a time, so the run of a release's second tag finds its versions published and only moves
  the dist-tags of its group.
- After the publish, a second job creates the tag's GitHub release. It has `contents: write` and no `id-token`, and
  runs no `npm ci`. `tools/eslint-rules/release-notes.cli.ts` writes the notes from each package's `CHANGELOG.md`
  section for the version, and leaves out a package whose section is only the `entryWhenNoChanges` text that
  `nx.json` sets. Nx writes that text for an unchanged package, since the fixed group versions every package. The
  shared version's release is marked latest.
- The workflow file name `release.yml` and the environment name `npm` are part of every package's trusted publisher.
  Renaming either breaks publishing until each trusted publisher is replaced.
- npm deletes a new trusted publisher if no publish through it succeeds within 2 days. So the trusted publishers are
  added when the next release is ready to push.
- Moving a dist-tag through trusted publishing needs **Allow npm dist-tag** on each trusted publisher, and npm
  11.21 or later. Node.js 26.13 bundles npm 11.20, so the workflow installs npm 12.2.0. `npm trust github` has no
  flag for dist-tag access, so the trusted publishers are added on npmjs.com.
- Nx publishes with `--tag=latest`, which turns off npm's refusal of a version lower than the highest one it has.
  The run then moves `latest` and the dist-tags of ADR 0017 to whatever version it publishes, in every release group.
  So before it builds, the workflow fails the run when a package of any group holds a version lower than its npm
  `latest`. Only the newest version of a group is released. A patch release on an older version line would need that
  check changed first.
- Dependency install scripts run in the job that can mint a publish token. That matches the risk of publishing from
  the maintainer's machine, where the same scripts run.
- GitHub starts no workflow for a push that creates more than 3 tags. A release pushes at most two.
- A failed run can be re-run. The publish step skips a version that npm already has.

Evidence: [docs/releasing.md](../releasing.md); npm's trusted publishing documentation
(<https://docs.npmjs.com/trusted-publishers>); `npm trust github --help` in npm 12.2.0; the publish executor
`packages/js/src/executors/release-publish/release-publish.impl.ts`, `release-graph.ts` and the guide "Publish in
CI/CD" of Nx at tag 24.0.1.
