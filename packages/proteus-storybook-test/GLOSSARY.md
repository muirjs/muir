# Storybook test mutators

Mutators that change story test code instead of the components, so that a surviving mutant shows a step of a play
function that no check depends on. Story test code is the Storybook context's term, read as `@muirjs/moira-storybook`
reads it: the plays and hooks of the meta and the stories, including ones assigned as `Story.play = ...`, and the
`.test()` bodies of exported stories that Storybook runs. Interaction, Composed play, Raw DOM interaction, User-event
origin, Check, Failing query, Negative check and Following checks are the Storybook context's terms too, as the
`@muirjs/moira-storybook` interaction reader reads them for this package and the `muir-banshee-storybook-vitest`
reporter. Install, tier and built-in mutator terms belong to the Mutator install context.

## Language

**MuirProteusStorybookTest test mutator**:
One of this package's mutators, named `MuirProteusStorybookTest` plus what it changes, such as
`MuirProteusStorybookTestInteraction`.
_Avoid_: play mutator, Storybook operator

### Interactions

**Target query**:
The Testing Library query that an interaction (the Storybook context's term) acts on as its first argument, awaited
or not, such as `canvas.getByRole('button', { name: 'Save' })` in
`userEvent.click(canvas.getByRole('button', { name: 'Save' }))`. `MuirProteusStorybookTestInteractionTarget` swaps its
name or text for another one in the same file: the name of a `getBy`, `findBy` or `queryBy` query of the same
string-literal role, or the text of a query of the same method.
_Avoid_: target (alone), locator (the Playwright mutators' term)

**Skipped interaction**:
An interaction (the Storybook context's term) that `MuirProteusStorybookTestInteraction`,
`MuirProteusStorybookTestClickFocus`, `MuirProteusStorybookTestInteractionRepeat`,
`MuirProteusStorybookTestInteractionTarget` and `MuirProteusStorybookTestAssertionBefore` make no mutant of: one in a
`beforeEach` or `afterEach`, given inline or as a function declared in the file or given to a variable by an `=`
write, also under casts (`setup as Hook`), but not one that a call wraps (`withUser(fn)`). Every other interaction
gets its mutants, including one that a later interaction makes redundant, such as a click directly before a `type` of
the same target.
_Avoid_: ignored interaction (Ignored is a Stryker mutant status)

**Copied check**:
The statement that holds the first `expect` check of an interaction's following checks (the Storybook context's
terms; a failing query is never copied), which `MuirProteusStorybookTestAssertionBefore` also runs before the
interaction. It is looked for only in the interaction's own block, so a check after the end of a step callback that
holds the interaction is not looked at, and an interaction that is an arrow's expression body has none.

Three kinds of statement are not copied:

- one that is neither a check statement, a `waitFor(...)` whose callback holds an `expect` check, nor an awaited
  `<x>.then(...)` whose first argument holds one;
- one that reads a name declared or written from the start of the interaction up to that statement, a write in a
  function a statement there names (`count();`) included. A function declaration there counts only by its writes,
  since hoisting declares it before the interaction. The names a statement reads include those that each function
  it names reads from outside that function, where the function is declared, is the initial value of a variable or
  is given to it by an `=` write, is a method or property value of the object literal a variable holds
  (`counter.count();`), or is any of these for the name a variable holds (`const again = count;`), and so on for
  each function those name;
- one whose equal already stands before the interaction in the outermost function around it.

A negative check and a `toHaveBeenCalledTimes(0)` check are copied like any other. `@muirjs/moira-storybook` picks the
copied check, as it picks globals sites.
_Avoid_: duplicated assertion, moved check

### Spy stubs

**Stub statement**:
An expression statement in story test code whose call is a spy stub method on any receiver, such as
`mocked(save).mockResolvedValue(note);` in a play or a `beforeEach`, on a member that is not computed.
`MuirProteusStorybookTestSpyStub` removes it, as it removes each definition-time stub (the Storybook context's term),
and leaves the rest of its chain in place.
_Avoid_: mock statement, stub call

**Outcome mutant**:
The `MuirProteusStorybookTestSpyStubOutcome` mutant that turns a stub statement or definition-time stub of
`mockResolvedValue` into `mockRejectedValue(new Error('Stryker'))` and one of `mockRejectedValue` into
`mockResolvedValue(undefined)`, keeping a `Once` form, so a survivor shows that no check tells success from failure of
that call. It has a mutator name of its own, apart from `MuirProteusStorybookTestSpyStub`, which removes the stub, so
a report and `mutator.excludedMutations` tell the two apart. A `// Stryker disable` comment matches each mutator
name exactly, ignoring case only, so it takes `MuirProteusStorybookTestSpyStub,MuirProteusStorybookTestSpyStubOutcome`
or `all` to silence both.
_Avoid_: flip mutant, rejection mutant

### Globals

**Globals site**:
A `globals` object literal that `MuirProteusStorybookTestStoryGlobals` removes one property of per mutant: the
`globals` a played story's own object ends up with (the Storybook context's term), its own or those of a later spread
of an object that sets `globals` and that the file resolves, story or not (a later spread or computed key the file
cannot resolve does not count); the meta's `globals` when the file has a played story; and the `globals` in the
options of a played story's `.test()` calls, inline or a top-level constant the file leaves
unchanged, unless a later spread in the options sets `globals` (again an unresolved spread or computed key does
not count), and the same holds for the meta's `globals`. A story whose play is an unknown one (see Played story)
counts as played, with or without a play the file reads under it. Every property of a site gets a mutant, even where
no test can kill it (ADR 0006), as in these known shapes: the globals of a story whose unknown play turns out to set
no play, with none under it; a value equal to the value below it, Storybook's or the project's initial value for
that global included (the project's `initialGlobals` are not read); a key of the
meta's `globals` that every played story's own `globals` or `.test()` options set; a site that a runtime assignment
such as `S.globals = { ... }` replaces; on a story with no play, a key that the options of every `.test()` call on
it set; and a property that a later property of the same key in the same object overrides.
_Avoid_: globals target, story globals (the meta's are sites too)

### Waits

**Retrying wait**:
A Testing Library call that retries until it passes or times out: `waitFor(() => ...)`,
`waitForElementToBeRemoved(...)`, or a `findBy` or `findAllBy` query. `MuirProteusStorybookTestWaitFor` makes it
check once, or removes the removal wait.
_Avoid_: async wait, polling
