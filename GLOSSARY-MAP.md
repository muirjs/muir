# Glossary map

## Contexts

- [Stryker node:test runner](./packages/siryn-node-test/GLOSSARY.md): runs node:test test files for
  StrykerJS, one fresh process per test file, and reports which tests reach which mutants. Covers
  `packages/muirsiryn-nodetest`, its init alias
- [Table tests](./packages/madrox-node-test/GLOSSARY.md): `muirTestEach` and `muirTestFor`, Vitest-style table tests
  for node:test
- [OSS evaluation](./e2e/GLOSSARY.md): compares this runner with Stryker's command runner on pinned open-source
  projects, and runs the packed packages in fixture projects
- [Workspace](./docs/GLOSSARY.md): how the workspace loads its own source and gates every project on a mutation score
  of 100
- [Playwright runner](./packages/siryn-playwright/GLOSSARY.md): runs Playwright e2e and component tests as
  Stryker tests, with per-test coverage, and gives each run's mutant to the pages, the Playwright workers and, with
  server support, the `webServer`. Covers `packages/muirsiryn-playwright`, its init alias.
- [Playwright mutators](./packages/proteus-playwright/GLOSSARY.md): mutate Playwright test code, so a
  test-code run shows which test steps no test outcome depends on.
- [JSX mutators](./packages/proteus-react/GLOSSARY.md): mutate the parts of JSX that Playwright tests look
  at.
- [Shadowcat ignorers](./packages/shadowcat-js/GLOSSARY.md): report as Ignored the mutants a DOM test does not
  observe: console output, analytics and error-monitoring calls, and React class names and inline styles. Covers
  `packages/shadowcat-js`, `packages/shadowcat-telemetry` and `packages/shadowcat-react`, and
  `packages/test-util-ignorer-packages`, the private test support the ignorer packages share; the Storybook
  context's reporter tests use it too.
- [Mutator install](./packages/moira-mutators/GLOSSARY.md): puts a mutator package's mutators into
  Stryker and checks them before a run starts, and holds the Babel mutator model, the swap engine and the site
  readers that more than one mutator package uses. Covers the three Node mutator packages, `packages/proteus-node`,
  `packages/proteus-node-test` and `packages/proteus-js`, and `packages/test-util-mutator-packages`, the private test
  support the mutator packages share (docs/adr ADR-0008).
- [Storybook](./packages/shadowcat-storybook/GLOSSARY.md): ignores the mutants in story files that a story test
  cannot kill, reports the spy stubs the mock reset erases, and keeps definition-time stubs through the mock reset.
  Covers `packages/shadowcat-storybook`, `packages/shadowcat-storybook-vitest`,
  `packages/banshee-storybook-vitest`, `packages/pixie-storybook-vite` and
  `packages/moira-storybook`, the published core package that holds the code the Storybook packages share.
- [Storybook test mutators](./packages/proteus-storybook-test/GLOSSARY.md): mutate story test code, so
  a test-code run shows which steps of a play function no check depends on.
- [Storybook mutators](./packages/proteus-storybook/GLOSSARY.md): mutate story data, so a run of the
  components configuration shows which story data no story test depends on.
- [msw mutators](./packages/proteus-msw/GLOSSARY.md): mutate the responses of msw request handlers, so a
  test-code run shows which mocked responses no test outcome depends on, with any test runner.

## Relationships

- **Runner and Mutator install**: neither imports the other. Both extend StrykerJS in the same run: the runner as a
  test runner plugin, the mutators as installed mutators in Stryker's list.
- **Node mutator packages -> Mutator install**: installed through Mutator install as Babel mutators. A production
  configuration keeps Stryker's built-in mutators; `proteus-node-test`, for test code, makes a built-in removal.
  `proteus-node-test` uses the bindings of `proteus-node`.
- **Workspace -> Runner and Mutator install**: the production configuration and the test-code configuration choose the
  runner and install the mutator packages, loaded through the source condition.
- **OSS evaluation -> Runner and Mutator install**: installs them as packed packages; both sides install the default
  Node.js mutators, so both mutate the same code into the same mutants.
- **OSS evaluation and Workspace -> StrykerJS reports**: the comparison, the checkpoint, the RuntimeError check and the
  baseline all read Stryker's JSON report; the mutant key follows how Stryker's incremental mode identifies a mutant.
- **Every context -> Table tests**: the packages' own tests use `muirTestEach` and `muirTestFor`; nothing ships with a
  dependency on them.
- **JSX mutators -> Mutator install**: the JSX mutators are installed through Mutator install, which gives them
  the Muir mark, the self-check on samples and the name check.
- **Playwright mutators -> Mutator install**: installed the same way, with opt-in and experimental tiers and
  built-in removal. Their Locator and MountStory mutators make each same-file swap through the swap engine and,
  for role, text and test id locators, the site readers that Mutator install holds.
- **Storybook test mutators -> Mutator install**: installed the same way, with opt-in and experimental tiers and
  built-in removal. `MuirProteusStorybookTestInteractionTarget` makes its same-file swaps through the same swap engine
  and site readers.
- **Storybook mutators -> Mutator install**: installed the same way, with an experimental tier, keeping Stryker's
  built-in mutators.
- **msw mutators -> Mutator install**: installed the same way, with every mutator on by default, keeping Stryker's
  built-in mutators. A test mutator package that removes the built-ins in the same Stryker run removes them for msw
  handlers too, since the mutator list is one per run.
- **msw mutators <-> Storybook**: neither uses the other. The CSF ignorer hides the handlers in a story's
  `parameters.msw` where its play mode is `ignore`, so the msw mutators reach them in the configuration that sets
  `mutate`.
- **Storybook mutators -> Storybook**: they read story files with `@muirjs/moira-storybook` and mutate story data.
  From the story file and the path Stryker's instrumenter gives it, `@muirjs/moira-storybook` gives
  `MuirProteusStorybookArgs` its args sites, with a Proven for each property whose removal the file proves changes
  nothing. For each played story's run of the meta's args, it also tells whether the story takes a key from the meta,
  gets it elsewhere (above the meta, or from another meta it is made from), or the file cannot tell. The Storybook
  mutators belong in the Stryker configuration for the components, where the CSF ignorer's play mode is `ignore`,
  which leaves the meta's `args` to them.
- **Storybook test mutators -> Storybook**: they read story test code with `@muirjs/moira-storybook` and mutate it.
  They take each interaction, its user-event origin and its following checks from the `@muirjs/moira-storybook`
  interaction reader. The CSF ignorer reports their mutants as Ignored unless its play mode is `mutate`, so they
  belong in the Stryker configuration that sets that mode.
  - `MuirProteusStorybookTestStoryGlobals` and the Storybook mutators' `MuirProteusStorybookArgs` take the played
    stories and each story's layers from the same `@muirjs/moira-storybook` rule. Given the same path,
    `MuirProteusStorybookTestStoryGlobals` takes its globals sites from `@muirjs/moira-storybook`, with a Proven for
    each default global. `@muirjs/moira-storybook` holds the table of Storybook's initial globals that this Proven
    rests on.
  - `MuirProteusStorybookTestSpyStub` and `MuirProteusStorybookTestSpyStubOutcome` read definition-time stubs from the
    same `@muirjs/moira-storybook` reader as the stub ignorer, which reports their mutants at erased stubs as Ignored.
  - The `muir-banshee-storybook-vitest` reporter makes unchecked stubs of surviving `MuirProteusStorybookTestSpyStub`
    mutants. It makes outcome-unchecked stubs of surviving `MuirProteusStorybookTestSpyStubOutcome` mutants whose own
    stub's removal was killed or timed out. It reads the interaction statements with
    `muirMoiraStorybookInteractionsOf` on its own parse of each story file, and gives interaction hints for surviving
    mutants of the five interaction mutators.
  - The tests of `@muirjs/shadowcat-storybook`, `@muirjs/shadowcat-storybook-vitest` and
    `@muirjs/banshee-storybook-vitest` use the test mutators as a devDependency only. They check that
    `MuirProteusStorybookTestSpyStub` and `MuirProteusStorybookTestSpyStubOutcome` are experimental mutator names of
    `@muirjs/proteus-storybook-test`, that each mutant carries its name, and that each of the five interaction mutator
    names makes mutants.
- **JSX mutators <-> Playwright mutators**: neither uses the other, but both install into one Stryker instance, so
  the name check keeps their mutator names distinct.
- **JSX mutators -> Playwright runner**: JSX mutants are meant for Playwright tests, which the runner runs.
- **Shadowcat ignorers -> Mutator install**: the ignorers read Babel nodes with Mutator install's field reader; they
  install no mutators. `shadowcat-telemetry` and `shadowcat-react` take the call matcher and the option reader from
  `shadowcat-js`. They work with any test runner.
- **Shadowcat ignorers <-> JSX mutators**: neither uses the other. The styling ignorer also hides StrykerJS's own
  class name and style mutants, so it is useful without the JSX mutators.
- **Playwright mutators -> Playwright runner**: the runner runs test-code mutants. The serialized-callback ignorer
  reports as Ignored the mutants of callbacks that Playwright sends to another realm; the runner's page scripts
  make such callbacks work in pages, but not in workers, service workers or Electron.
- **Storybook**: shares no plugin with the other contexts, and no code apart from `@muirjs/moira-storybook`, which
  the Storybook mutators and the Storybook test mutators depend on. It works with Stryker's Vitest runner and
  Storybook's Vitest addon, not with the Playwright runner. Inside it, the mock transformer writes the transformer
  record that the `muir-banshee-storybook-vitest` reporter reads. Both take the stub shape and the rule for which stubs
  the transformer rewrites from `@muirjs/moira-storybook`, so the two agree on every stub. The reporter reads
  interactions with the same `@muirjs/moira-storybook` interaction reader as the Storybook test mutators, on its own
  parse of each story file in the report.

## Terms that differ between contexts

- **Started process** (runner) is a process or thread that a test file starts; **descendant** (OSS evaluation) is any
  process in the driver's process tree.
- **Part** (OSS evaluation) is a range of one file's mutants run as its own driver run; **shard** (Workspace) is one
  CI job's slice of a project's mutated files.
- **Source clone** (OSS evaluation) is a project checkout; **source condition** (Workspace) is the export condition.
- `muirSirynNodeTest` names the runner's Stryker options; in the mutators' bindings it names node:test's module names.
