# Release the packages

You version, commit and tag on your machine. Pushing a tag publishes the new versions from GitHub Actions, with
provenance, and then creates the tag's GitHub release.
[ADR 0020](adr/0020-publish-from-github-actions-on-a-release-tag.md) says why.

There are two release groups, as [ADR 0017](adr/0017-one-shared-version-whose-major-is-the-strykerjs-major.md)
decides:

- `muir`: the packages of the shared version, tagged `v<version>`.
- `madrox-node-test`: `@muirjs/madrox-node-test` alone, tagged `madrox-node-test@<version>`.

Release only the newest version of a group. The workflow moves the dist-tags of ADR 0017 to the version it
publishes, so a release of an older version line would move them backwards.

## Cut a release

These GitHub settings must exist:

- The environment `npm`. Its required reviewer is LayZeeDK, and its deployment rules allow only the tags `v*` and
  `madrox-node-test@*`. Before the first release, it must also hold the secret `NPM_TOKEN`
  ([Create the first-release token](#create-the-first-release-token)).
- The tag ruleset **Release tags**. It lets only repository admins create, move or delete the tags `v*` and
  `madrox-node-test@*`.

1. Check out `main`. Make sure that it is clean, equal to `origin/main`, and green in CI.
2. Preview the release. The pre-version command builds every package, so this takes a few minutes.
   - First release:

     ```sh
     npx nx release version 0.0.1 --first-release --dry-run
     ```

   - Later releases:

     ```sh
     npx nx release --skip-publish --dry-run
     ```

3. Check the preview: the new versions, the tags, and, after the first release, the changelog entries.
4. Version, commit and tag.
   - First release, which writes no changelog:

     ```sh
     npx nx release version 0.0.1 --first-release --git-commit --git-tag
     ```

   - Later releases:

     ```sh
     npx nx release --skip-publish
     ```

5. Push the release commit:

   ```sh
   git push origin main
   ```

6. Push the new tags. Each tag starts one run of the **Release** workflow. The runs go one at a time. Each run
   builds and publishes every release project whose version npm lacks, so the second run only moves dist-tags.

   ```sh
   git push origin $(git tag --points-at HEAD)
   ```

7. Open **Actions** > **Release**. For each run that is **Waiting**, click **Review deployments**, select **npm**,
   and click **Approve and deploy**. With two tags, the second run stays **Queued** until the first run ends, and
   then waits for its own approval.
8. When the runs are green, check that npm has the new versions with provenance. For each package, this command
   prints `https://slsa.dev/provenance/v1`:

   ```sh
   npm view @muirjs/proteus-js@0.0.1 dist.attestations.provenance.predicateType
   ```

9. Check the dist-tags that ADR 0017 lists:

   ```sh
   npm dist-tag ls @muirjs/siryn-playwright
   ```

10. Check the GitHub releases. Each tag has one, and the release of the `v<version>` tag is marked **Latest**. Its
    notes hold each package's `CHANGELOG.md` section for the version. A package whose section only says
    `No changes apart from the version.` is left out.

    ```sh
    gh release list --repo muirjs/muir --limit 2
    ```

## Create the first-release token

Do this only for the first release, or when the token expired before the first release was published.

1. On npmjs.com, click your profile picture, then **Access Tokens** > **Generate New Token**.
2. Fill in the form:
   - **Token name**: `muir-first-release`.
   - **Bypass two-factor authentication**: selected. GitHub Actions cannot answer a 2FA prompt.
   - **Packages and scopes**: **Read and write (publish and stage)**, for the scopes `@muirjs` and `@muirsiryn`.
   - **Organizations**: **No access**.
   - **Expiration**: a few days.
3. Click **Generate Token** and copy the token.
4. Store it in the environment `npm`. Paste the token when `gh` asks for it:

   ```sh
   gh secret set NPM_TOKEN --env npm --repo muirjs/muir
   ```

## Remove the token after the first release

1. Delete the secret:

   ```sh
   gh secret delete NPM_TOKEN --env npm --repo muirjs/muir
   ```

2. On npmjs.com, open **Access Tokens** and delete `muir-first-release`.
3. In `.github/workflows/release.yml`, delete the two `NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}` lines, and commit
   the change before the next release.

## Switch to trusted publishing

npm deletes a new trusted publisher if no publish through it succeeds within 2 days. So add the trusted publishers
of a release group only when its next release is ready to push.

For each package of the group:

1. On npmjs.com, open the package and click **Settings**.
2. Under **Trusted Publisher**, click **GitHub Actions** and fill in the form:
   - **Organization or user**: `muirjs`
   - **Repository**: `muir`
   - **Workflow filename**: `release.yml`
   - **Environment name**: `npm`
   - **Allowed actions**: `npm publish` and **Allow npm dist-tag**.
3. Save, and confirm with 2FA.
4. Under **Publishing access**, select **Require two-factor authentication and disallow tokens**, and click
   **Update Package Settings**.

Then [cut the release](#cut-a-release). If a trusted publisher expired, delete it and add it again.

## Recover from a failed release

- **A run failed.** Read the log with `gh run view <run-id> --log-failed`. If the failure was outside the repository,
  such as an npm outage, click **Re-run failed jobs**. The publish step skips each version that npm already has.
  A re-run uses the workflow file of the tagged commit. A fix to the workflow ships with the next release.
- **You pushed a wrong tag.** Before approval, click **Review deployments** and reject the run. Then delete the tag.
  The tag ruleset allows this only for a repository admin.

  ```sh
  git push origin :refs/tags/<tag>
  git tag -d <tag>
  ```

- **The step Resolve the release group failed.** The tag names another version than the packages' `package.json`
  files, and the log names each package. This run published nothing, but the run of the release's other tag publishes
  every version that npm lacks. Delete the tag as for a wrong tag, then tag the release commit with the version its
  packages hold, and push that tag.

- **The job GitHub release failed.** The packages are published. If the failure was outside the repository, such as a
  GitHub outage, click **Re-run failed jobs**. The re-run creates the GitHub release and does not publish again.
  Otherwise, run the job's commands yourself, on a checkout of the tag:
  1. Print the group's project roots:

     ```sh
     node tools/eslint-rules/release-tag.cli.ts <tag>
     ```

  2. Write the notes from those roots:

     ```sh
     node tools/eslint-rules/release-notes.cli.ts <roots> > notes.md
     ```

  3. Create the release. Pass `--latest=true` for a `v<version>` tag and `--latest=false` for a
     `madrox-node-test@<version>` tag:

     ```sh
     gh release create <tag> --verify-tag --title <tag> --notes-file notes.md --latest=<true or false>
     ```

- **A published version is broken.** Deprecate it, and release a fix:

  ```sh
  npm deprecate @muirjs/<package>@<version> "<what is broken and which version fixes it>"
  ```
