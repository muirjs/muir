---
status: accepted
---

# The sandbox plugin moves a Stryker worker's temporary folder into Stryker's sandbox

StrykerJS 10.1 gives a test runner worker 2 s to dispose and 2 s more to exit, then kills its process tree. Both
waits are fixed in StrykerJS core, with no option to raise them. Vitest's close in browser mode closes the
Playwright browser, and Playwright removes the browser's `playwright-artifacts-*` and
`playwright_chromiumdev_profile-*` folders only after a graceful close. When Chromium exits slower than the
waits, Stryker kills the worker first, and both folders stay in the system temporary folder.

In a Stryker worker whose working directory is Stryker's sandbox (`sandbox-` and six characters),
`muirPixieStorybookViteStrykerPlugin()` points `TMPDIR`, `TEMP` and `TMP` at `.muir-tmp` inside the sandbox. Stryker
deletes the sandbox when the run ends (`cleanTempDir`, on by default), and the folders a killed worker leaves are
deleted with it. Muir writes no cleanup code of its own: Lars ruled "I prefer a StrykerJS-native cleanup solution over
a custom cleanup solution" (2026-12-13), then approved ("1: OK") this change in Muir together with a draft upstream
StrykerJS request, after which the change comes out again.

## Considered Options

- A Stryker plugin in Muir that creates a temporary folder for the run, sets it for every worker, and deletes it on
  dispose. Rejected by the ruling above: it is cleanup code Muir writes.
- Make the browser close in time. Rejected: nothing Muir controls shortens Chromium's exit.
- Only ask StrykerJS to fork each worker with a temporary folder inside its own temporary directory. Filed as a draft
  in `docs/filings.md`; until a StrykerJS release has it, the folders keep leaking.

## Consequences

- Under Stryker, from the moment Vite reads the configuration, `os.tmpdir()` in the Vitest worker and in every process
  it starts after that, the browser included, is inside the sandbox. Anything a story test writes there is deleted
  with the sandbox.
- Stryker's in-place mode runs in the project itself and has no sandbox, so a killed worker there still leaves the
  folders in the system temporary folder.
- With `cleanTempDir` set to `false`, the folders stay in the sandbox, which Stryker keeps as well.
- Remove the move once a StrykerJS release gives each worker its own temporary folder.
