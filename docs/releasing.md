# Release the packages

You version, commit and tag on your machine. Pushing a tag publishes the new versions from GitHub Actions, with
provenance, and then creates the tag's GitHub release.
[ADR 0020](adr/0020-publish-from-github-actions-on-a-release-tag.md) says why.

There are two release groups, as [ADR 0017](adr/0017-one-shared-version-whose-major-is-the-strykerjs-major.md)
decides:

- `muir`: the packages of the shared version, tagged `v<version>`.
- `madrox-node-test`: `@muirjs/madrox-node-test` alone, tagged `madrox-node-test@<version>`.

Release only the newest version of a group. The workflow moves `latest` and the dist-tags of ADR 0017 to the
version it publishes. Its publish step covers every release group, so before it builds, it fails the run when a
package of any group holds a version lower than its npm `latest`.

## Cut a release

These GitHub settings must exist:

- The environment `npm`. Its required reviewer is LayZeeDK, and its deployment rules allow only the tags `v*` and
  `madrox-node-test@*`.
- A trusted publisher on every package ([Add a trusted publisher](#add-a-trusted-publisher)).
- The tag ruleset **Release tags**. It lets only repository admins create, move or delete the tags `v*` and
  `madrox-node-test@*`.
- The branch ruleset **Main requires CI, CodeQL and Nx Cloud CI**. Nobody can bypass it, so the release commit reaches
  `main` through a pull request
  ([ADR 0021](adr/0021-a-pull-request-into-main-needs-ci-codeql-and-nx-cloud-ci-to-pass.md)).

Run steps 6 to 9 yourself. They open and merge the release pull request, push the tags that start publishing, and
approve the publish. An agent may run steps 1 to 5 and 10 to 12, and stops after step 5 to hand over.

1. Check out `main`, and make sure that it is clean, equal to `origin/main`, and green in CI:

   ```sh
   git fetch origin
   git status --porcelain
   git rev-parse HEAD origin/main
   gh run list --repo muirjs/muir --branch main --workflow ci.yml --limit 1
   ```

   `git status --porcelain` prints nothing, `git rev-parse` prints the same hash twice, and the CI run is completed
   and successful.

2. Create the release branch:

   ```sh
   git switch -c release
   ```

3. Preview the release. The pre-version command builds every package, so this takes a few minutes.

   ```sh
   npx nx release --skip-publish --dry-run
   ```

4. Check the preview: the new versions, the tags, and the changelog entries.
5. Version, commit and tag. The tags stay on your machine until step 8:

   ```sh
   npx nx release --skip-publish
   ```

6. Push the branch, and open its pull request:

   ```sh
   git push -u origin release
   gh pr create --repo muirjs/muir --fill
   ```

7. When its checks pass, merge the pull request with a merge commit. A squash or rebase merge gives the release
   commit a new hash, so the tags would name a commit that `main` does not hold. If `main` moved before the merge,
   do not update the branch: close the pull request and start again (see
   [Recover from a failed release](#recover-from-a-failed-release)).

   ```sh
   gh pr merge release --repo muirjs/muir --merge --delete-branch
   ```

8. Push the new tags. Each tag starts one run of the **Release** workflow. The runs go one at a time. Each run
   builds and publishes every release project whose version npm lacks, so the second run only moves dist-tags.

   ```sh
   git push origin $(git tag --points-at HEAD)
   ```

9. Open **Actions** > **Release**. For each run that is **Waiting**, click **Review deployments**, select **npm**,
   and click **Approve and deploy**. With two tags, the second run stays **Queued** until the first run ends, and
   then waits for its own approval.
10. When the runs are green, check that npm has the new versions with provenance. In this step and the next,
    `<name>`, `<version>` and `<root>` are the `name` and `version` fields and the folder of each released package's
    `package.json`. `node tools/eslint-rules/release-tag.cli.ts <tag>` prints the released packages' folders after
    `roots=`. For each released package, this command prints `https://slsa.dev/provenance/v1`:

    ```sh
    npm view <name>@<version> dist.attestations.provenance.predicateType
    ```

11. Check the dist-tags that ADR 0017 lists. For each released package, the first command prints the tags the
    release moved, and the second shows each of them, and `latest`, on `<version>`:

    ```sh
    node tools/eslint-rules/dist-tags.cli.ts <root>/package.json
    npm dist-tag ls <name>
    ```

12. Check the GitHub releases. Each tag has one, and the release of the `v<version>` tag is marked **Latest**. Its
    notes hold each package's `CHANGELOG.md` section for the version. A package whose section only says
    `No changes apart from the version.` is left out.

    ```sh
    gh release list --repo muirjs/muir --limit 2
    ```

## Publish a package that is new to npm

Before the first release that includes a new package, publish a placeholder version `0.0.0` of it from your machine,
with 2FA and no token. [Add a trusted publisher](#add-a-trusted-publisher) says why, and
[ADR 0020](adr/0020-publish-from-github-actions-on-a-release-tag.md) records the decision. The release then publishes
the package's first real version, with provenance.

Do these steps when the release is ready to push, because of the 2-day limit on the trusted publisher of step 7.

Run steps 2 to 7 yourself. They publish to npm and change its settings, and npm asks for your 2FA. An agent prepares
step 1, then stops and hands over.

In the steps, `<name>` is the `name` field of the new package's `package.json`, scope included: `@muirjs/<package>`
or `@muirsiryn/<package>`.

1. In an empty folder outside the repository, create a `package.json`:

   ```json
   {
     "name": "<name>",
     "version": "0.0.0",
     "description": "Placeholder. Install a later version.",
     "license": "MIT"
   }
   ```

2. Log in as a maintainer of the package's scope:

   ```sh
   npm login
   ```

3. In that folder, publish the placeholder. npm asks for 2FA:

   ```sh
   npm publish --access public
   ```

4. Deprecate the placeholder. npm asks for 2FA:

   ```sh
   npm deprecate <name>@0.0.0 "Placeholder. Install a later version."
   ```

5. Log out, so that no npm session stays on the machine:

   ```sh
   npm logout
   ```

6. Delete the folder.
7. [Add a trusted publisher](#add-a-trusted-publisher) to the package.
8. [Cut the release](#cut-a-release). The release publishes the package's first real version and moves `latest` to
   it.

## Add a trusted publisher

The workflow publishes through each package's npm trusted publisher, with no token. npm adds a trusted publisher only
to a package it already has, so a new package needs its placeholder version first
([Publish a package that is new to npm](#publish-a-package-that-is-new-to-npm)).

A new trusted publisher expires if no publish through it succeeds within 2 days. npm keeps an expired one, but no
publish can use it. So add one only when the next release is ready to push.

For each package without one:

1. On npmjs.com, open the package and click **Settings**.
2. Under **Trusted Publisher**, click **GitHub Actions** and fill in the form:
   - **Organization or user**: `muirjs`
   - **Repository**: `muir`
   - **Workflow filename**: `release.yml`
   - **Environment name**: `npm`
   - **Allowed actions**: `npm publish` and **Allow npm dist-tag**.
3. Save, and confirm with 2FA.
4. Under **Publishing access**, select **Require two-factor authentication and disallow bypass 2fa tokens**, and click
   **Update Package Settings**.

Then [cut the release](#cut-a-release). If a trusted publisher expired, delete it and add it again.

## Recover from a failed release

Run the recovery steps that re-run, cancel or reject a run, close a pull request, push or delete a tag, create a
GitHub release, or deprecate a version yourself. An agent reads the logs and prepares the commands, then stops and hands over.

- **A run failed.** Read the log with `gh run view <run-id> --log-failed`. If the failure was outside the repository,
  such as an npm outage, click **Re-run failed jobs**, and approve the re-run if it waits as in step 9 of
  [Cut a release](#cut-a-release). The publish step skips each version that npm already has. A re-run uses the
  workflow file of the tagged commit. A fix to the workflow ships with the next release.
- **`npm publish` failed to authenticate for a package** (`ENEEDAUTH`). Its trusted publisher may have expired.
  [Add a trusted publisher](#add-a-trusted-publisher) again, then re-run the failed jobs.
- **`main` moved before the release pull request merged.** The release commit and its tags are stale, and
  updating the branch would leave the tags on a commit without the new changes. Close the pull request, delete the
  branch and the local tags, and start again at step 1:

  ```sh
  gh pr close release --repo muirjs/muir --delete-branch
  git switch main
  git branch -D release
  git tag -d <tag>
  git pull
  ```

- **You pushed a wrong tag.** If its run is **Queued**, cancel it with `gh run cancel <run-id>`. If its run is
  **Waiting**, click **Review deployments** and reject it. If its run was approved, the versions are on npm: see
  **A published version is broken** below. Then delete the tag. The tag ruleset allows this
  only for a repository admin.

  ```sh
  git push origin :refs/tags/<tag>
  git tag -d <tag>
  ```

- **The step Resolve the release group failed.** The tag names another version than the packages' `package.json`
  files, and the log names each package. This run published nothing. If the release has another tag, its run
  publishes every version that npm lacks. Otherwise nothing is published yet. Delete the tag as for a wrong tag. Then
  tag the release commit with the version its packages hold, push that tag, and approve its run as in step 9:

  ```sh
  git tag <tag> <release commit>
  git push origin <tag>
  ```

- **The step Refuse a version lower than npm latest failed.** The tagged commit is older than a release already on
  npm, as when a failed run is re-run after the next release shipped. The log names each package and its npm
  `latest`. This run published nothing. Do not re-run it. If none of the tag's versions reached npm, delete the tag
  as for a wrong tag. Release the changes it held in a new release from `main`.

- **The job GitHub release failed.** The packages are published. If the failure was outside the repository, such as a
  GitHub outage, click **Re-run failed jobs**. The re-run creates the GitHub release and does not publish again.
  Otherwise, create the release yourself, at the root of a checkout of the tag:
  1. Install the dependencies, and print the release group and its packages' folders:

     ```sh
     npm ci
     node tools/eslint-rules/release-tag.cli.ts <tag>
     ```

     The command prints `group=<group>`, `roots=<roots>` and `published=<published roots>`. Use the `roots=` line here.

  2. Write the notes. Pass the space-separated folders after `roots=` as `<roots>`:

     ```sh
     node tools/eslint-rules/release-notes.cli.ts <roots> > notes.md
     ```

  3. Create the release. Pass `--latest=true` when step 1 printed `group=muir`, and `--latest=false` when it printed
     `group=madrox-node-test`:

     ```sh
     gh release create <tag> --verify-tag --title <tag> --notes-file notes.md --latest=<true or false>
     ```

- **A published version is broken.** Deprecate it, and release a fix. `<name>` is the package's `name` field, scope
  included. npm asks for 2FA, and the logout leaves no npm session on the machine:

  ```sh
  npm login
  npm deprecate <name>@<version> "<what is broken and which version fixes it>"
  npm logout
  ```
