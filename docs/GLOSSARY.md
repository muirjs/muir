# Workspace

How this workspace tests and releases itself: its packages load each other as TypeScript source, every project must
reach a mutation score of 100, and a pushed release tag publishes the packages to npm.

## Language

### Loading

**Source condition**:
The `@muirjs/source` export condition, which makes the workspace's packages load each other's TypeScript source
instead of built output.
_Avoid_: dev condition

**Packed packages**:
The workspace's packages as npm would install them, which the OSS evaluation and the fixture e2e tests run instead of
the source.
_Avoid_: dist, build

### Mutation runs

**Production configuration**:
A project's Stryker configuration that mutates its source with Stryker's mutators plus the Node.js mutators, and the
JavaScript mutators where it turns them on.
_Avoid_: src config

**Test-code configuration**:
A project's Stryker configuration that mutates its test files with the node:test mutators alone.
_Avoid_: test config

**Mutation gate**:
The rule that a mutation run fails unless it scored mutants, its mutation score is 100, and every `RuntimeError`
mutant is listed with a reason.
_Avoid_: coverage gate

**RuntimeError check**:
The step after each mutation run that fails on a `RuntimeError` mutant not listed with a reason, because Stryker
leaves such mutants out of the score.

**Shard**:
One CI job's slice of a project's mutated files.
_Avoid_: part

**Shard cuts**:
The `mutate` patterns of each shard of a configuration but its last, held in `mutation-shards.json`. The last shard
takes every file of the configuration that the other shards do not name, so a new file lands in it.

**Baseline**:
The full mutation run of each configuration on every push to `main`, whose results pull requests start from.
_Avoid_: cache

### Releasing

**Shared version**:
The one version that every published package but `@muirjs/madrox-node-test` holds, whose major is the StrykerJS major
the packages support.
_Avoid_: lockstep version, monorepo version

**Release group**:
An Nx release group of this workspace, a set of packages that version and release together: the packages of the
shared version, or `@muirjs/madrox-node-test` alone.
_Avoid_: release set

**Release tag**:
The Git tag that names a release group's new version, `v<version>` for the shared version or
`madrox-node-test@<version>`. Pushing it publishes the release and creates its GitHub release.
_Avoid_: version tag

**Trusted publisher**:
An npm trusted publisher narrowed to one workflow: the setting on a package that lets the workspace's release
workflow, in its GitHub environment, publish the package and move its dist-tags without a token.
_Avoid_: OIDC publisher

**Placeholder version**:
The deprecated version `0.0.0` of a package new to npm, which the maintainer publishes from their machine so that the
package exists and can get a trusted publisher before its first release.
_Avoid_: stub version, bootstrap version
