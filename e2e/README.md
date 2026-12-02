# e2e

End-to-end tests of the `node:test` runner, `@muirjs/siryn-node-test`, of the Playwright runner,
`@muirjs/siryn-playwright`, and of the Storybook setup with React. It is
a private Nx project.

- `test/*.e2e.ts`: run Stryker with the packed packages on the consumer projects in `fixtures/`, as a user's project
  would. The fixtures cover plain ES modules, TypeScript with the checker, child processes that tests spawn,
  handles held open, `node:test` features, and the runner's own behaviour, such as how it ends a mutant run that
  does not finish. Others run the mutators of `@muirjs/proteus-node` with each of the options its README shows, and
  its disable comments, and those of `@muirjs/proteus-js` beside them, where the README says which mutator takes a
  site. `@muirjs/proteus-node-test` mutates a test file with the configuration its README shows, and the table tests
  of `@muirjs/madrox-node-test` run twice in Stryker's incremental mode.
  `test/pack.e2e.ts` checks what `npm pack` puts in the tarball of every published package: the built files, the
  manifest, the README and the license, with every file the manifest points an import at.
  Run them with `npx nx run e2e:e2e`.
- `test/browser/storybook-react.e2e.ts`: runs the setup of the
  [`@muirjs/shadowcat-storybook` README](../packages/shadowcat-storybook/README.md), with `@muirjs/proteus-react` and
  `@muirjs/shadowcat-react`, on a real `@storybook/react-vite` project, `fixtures/storybook-react`. It installs only
  the packed packages such a project installs, with one React version and the README's npm override that gives
  Stryker's instrumenter one copy of `@babel/traverse`, runs the story tests in Chromium, then both Stryker
  configurations, and checks the mutants and their statuses. Run it once per supported React major with `npx nx run e2e:e2e-storybook-react:react-16`,
  `:react-17`, `:react-18` or `:react-19`. It needs the Chromium of the `playwright` version in the fixture's
  `package.json`, so CI runs it in the `browser` job; keep that version in step with the job's image. The
  `:happy-dom` and `:jsdom` configurations run the same test with React 19 in those simulated browser environments
  instead (`MUIR_E2E_STORYBOOK_ENVIRONMENT`), and CI runs them in the `simulated-browser` job, which has no browser.
- `test/browser/playwright.e2e.ts`: runs the Playwright test runner, `@muirjs/siryn-playwright`, on a small Vite page
  with one Playwright spec, `fixtures/playwright`, under each supported `@stryker-mutator/core` minor. It installs only
  the packed runner and one core version, runs Stryker, and checks the installed core version, the mutants and their
  statuses. Run it with `npx nx run e2e:e2e-playwright:stryker-10-0` or `:stryker-10-1`. Like the Storybook test, it
  needs the Chromium of the `@playwright/test` version in the fixture's `package.json` and runs in the `browser` job.
- `test/registry/init.e2e.ts`: starts a Verdaccio registry with the config in `verdaccio/`, publishes the two
  `node:test` and Playwright runners and their `@muirsiryn/*` names to it, and runs `npm init stryker` in an empty
  project for each name. It checks that the wizard lists the name as a test runner and writes the name's
  `initStrykerConfig` and devDependencies. Verdaccio answers no keyword search, so the plugin
  `src/keyword-search.ts` answers the one `npm init stryker` makes. Packages from npmjs come through Verdaccio's
  uplink. Run it with `npx nx run e2e:e2e-init`. `npx nx run e2e:local-registry` starts the same registry on port
  4873 for a manual run; it changes no npm config.
- `src/oss/`: the driver that runs Stryker on pinned open-source `node:test` projects twice, with this runner and with
  Stryker's `command` runner, and compares the two reports. Run it with `npx nx run e2e:oss`.
- `test/unit/`: the unit tests of the driver and of the report tools in `src/`. Run them with `npx nx test e2e`.

[GLOSSARY.md](GLOSSARY.md) defines the terms the driver uses.
