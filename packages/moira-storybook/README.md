<p align="center">
  <img src="https://raw.githubusercontent.com/muirjs/muir/main/docs/images/muirjs-badge-small.png" alt="Muir logo" width="200">
</p>

# @muirjs/moira-storybook

The code that `@muirjs/shadowcat-storybook`, `@muirjs/shadowcat-storybook-vitest`,
`@muirjs/banshee-storybook-vitest`, `@muirjs/pixie-storybook-vite`, `@muirjs/proteus-storybook` and
`@muirjs/proteus-storybook-test` share: reading story files (CSF) from a parsed program, finding definition-time spy
stubs, the transformer record, reading a Storybook project, and the stub verdict. The package is internal: it is
published for those packages and is not for direct use. Each of those packages declares it as a regular dependency, so
installing one of them installs this one. It has no Stryker peer dependency.

## Requirements

- Storybook 10.6 or a later 10.x minor (`storybook` peer `^10.6.0`), tested on 10.6.5. The package loads Storybook's
  internals the first time it reads a Storybook project or a story index, so a package that only reads story files
  never loads Storybook.
- Vitest 4 or 5 (optional `vitest` peer), tested on 5.1.0, to read the tag filter of Storybook's Vitest addon.
- Node.js 22.18 or a later 22.x, 24.11 or a later 24.x, or 26.13 or a later 26.x.

## Exports

- `muirMoiraStorybookCsfShapes`, `muirMoiraStorybookCsfFile`, `muirMoiraStorybookDefaultExport`,
  `muirMoiraStorybookNamedExports`, `muirMoiraStorybookTopLevelBindings`, `muirMoiraStorybookUnchangedBindings`,
  `muirMoiraStorybookUnwrap`, `muirMoiraStorybookWithoutBinding`, `muirMoiraStorybookMayImportItself`,
  `muirMoiraStorybookStoryArgument`, `muirMoiraStorybookIsTemplateBind`, with the types `MuirMoiraStorybookCsfShapes`
  and `MuirMoiraStorybookIndexedStory`: read the meta, the stories and their bindings from a story file's program.
- `muirMoiraStorybookPropertyKey`, `muirMoiraStorybookIsUnknownPlay`: the key of an object property, and whether a
  played story's play is one the file cannot read.
- `muirMoiraStorybookSitesOf`, with the types `MuirMoiraStorybookSite`, `MuirMoiraStorybookSiteRun`,
  `MuirMoiraStorybookKeyFrom`, `MuirMoiraStorybookProven` and `MuirMoiraStorybookProofReason`: the `args` or `globals`
  objects that played stories run with. Each `args` site comes with a `Proven` for every property whose removal the
  file proves changes nothing (a `globals` site gets none), and with each run's `keyFrom`. The `keyFrom` says whether the run takes a key from the site, from
  elsewhere (a layer above the meta, or another meta its story is made from), or from a source the file cannot tell.
  It takes the file's path, and proves nothing in a file that may import itself or whose path it is not given.
- `muirMoiraStorybookInteractionsOf`, with the types `MuirMoiraStorybookStoryInteractions`,
  `MuirMoiraStorybookInteraction`, `MuirMoiraStorybookUserEventOrigin`, `MuirMoiraStorybookFollowingChecks`,
  `MuirMoiraStorybookCheck` and `MuirMoiraStorybookWindowEnd`: every interaction of a story file in source order, each
  with its kind, its call and arguments, its user-event origin, whether it stands in a hook, and the checks that
  follow it up to what ends them.
- `muirMoiraStorybookWaitCall`: whether a call, awaited or not and given as a statement or not, is `waitFor(...)` or
  `waitForElementToBeRemoved(...)`.
- `muirMoiraStorybookDefinitionTimeStubs`, with the types `MuirMoiraStorybookDefinitionTimeStub`,
  `MuirMoiraStorybookSpan` and `MuirMoiraStorybookStubMethodCall`: the definition-time spy stubs in a program, with
  their positions.
- `muirMoiraStorybookMockTransformerRewrite`, with the type `MuirMoiraStorybookStubRewrite`: the rule for which stubs
  the mock transformer rewrites, shared by the transformer, the `muir-shadowcat-storybook-vitest` ignorer and the
  `muir-banshee-storybook-vitest` reporter. The transformer rewrites the first stub of a chain, not a `Once` stub, on a
  spy call that takes no arguments.
- `muirMoiraStorybookChainUpTo`: the stubs of a chain up to one of them.
- `muirMoiraStorybookStubMethodOf` and `muirMoiraStorybookWrittenMethodOf`, with the types
  `MuirMoiraStorybookStubMethod` and `MuirMoiraStorybookWrittenStubMethod`: a spy method name read as a stub method and
  its `Once` form, and written back.
- `muirMoiraStorybookAppendRecord`, `muirMoiraStorybookHasRecords`, `muirMoiraStorybookRecordVariable`,
  `muirMoiraStorybookMockTransformerPluginName`: write and read the transformer record.
- `muirMoiraStorybookProject`, `muirMoiraStorybookIsStoryFile` and `muirMoiraStorybookStoryFilePaths`, with the types
  `MuirMoiraStorybookProject` and `MuirMoiraStorybookProjectLog`: read one Storybook config folder once (its story
  files, its preview's reset settings, the tag filter, whether the mock transformer runs, and whether the Vitest
  project that runs the stories shuffles their tests) and tell story files
  from other files. The caller passes its package name, which starts every message the reader logs or throws. The
  reader loads Storybook and Vitest in a child process. It throws when that process exits with an error or runs
  longer than 5 minutes, with what the process wrote to stderr.
- `muirMoiraStorybookDefaultTestTags`, with the type `MuirMoiraStorybookTestTags`: the tag filter of Storybook's Vitest
  addon, and its default.
- `muirMoiraStorybookParseProgram`: parses a story file as Stryker's instrumenter does.
- `muirMoiraStorybookReasonSites`, `muirMoiraStorybookStubIgnores`, `muirMoiraStorybookSpyStubReason`,
  `muirMoiraStorybookDescribeVerdict`, `muirMoiraStorybookUnrewrittenChainReason`, `muirMoiraStorybookUncheckedFinding`,
  `muirMoiraStorybookOutcomeUncheckedFinding`, with the types `MuirMoiraStorybookReasonSite`,
  `MuirMoiraStorybookSpyStubReason` and `MuirMoiraStorybookStubIgnore`: the stub verdict of each definition-time stub
  in a story file, and the reasons and fixes the stub ignorer and the reporter give. Each ignore reason starts with the
  name of the plugin that passes it.
- `muirMoiraStorybookSpyStubName`, `muirMoiraStorybookSpyStubOutcomeName`: the names of the two test mutators whose
  surviving mutants make stub findings.
- The type `MuirMoiraStorybookNode`: a Babel 7 or Babel 8 node as the readers give it back, such as an interaction's
  statement, call and arguments, with its `type` and positions. Narrow it by its `type` to read more of it.
- `muirMoiraStorybookIsRecord`, `muirMoiraStorybookIsStringArray`, `muirMoiraStorybookField`,
  `muirMoiraStorybookList`: read values of unknown shape, such as a Storybook index entry or the fields of a node.
- `muirMoiraStorybookFileNameOf`: the path of the file a Babel path's tree was parsed from, as Stryker's instrumenter
  gives it.
- `muirMoiraStorybookTraversedFileNameOf`: the same path for a path the instrumenter walked. It throws, naming the
  caller's package and the npm override that fixes it, when the path carries no Babel File, as happens when the
  install holds two copies of `@babel/traverse`.
- `muirMoiraStorybookReadNamingStoryFile`: runs a read of one story file. An error it throws comes back naming the
  package and the story file, with the error as its cause, so a mutator run that stops on a file (a member chain too
  deep for the stack) says which file.
