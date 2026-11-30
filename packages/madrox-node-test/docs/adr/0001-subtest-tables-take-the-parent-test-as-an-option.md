---
status: accepted
---

# Run a table inside a test as subtests, with the running test as the option `parent`

A table whose cases come from code the test file runs as it loads reaches that code outside every test, and
`@muirjs/siryn-node-test` runs the whole test file for each mutant reached that way. So a table can also run inside a
running test: `await muirTestEach(cases)(name, { parent: t }, fn)`, and the same for `muirTestFor`, registers each case
with `t.test`, in order, and returns the promise of the cases for the test to await. The table functions, their name
templates and their modifiers stay as they are; only the options gain `parent`.

## Considered options

- `.subtests(t)` chained off the table functions, as in `await muirTestEach.subtests(t)(cases)(name, fn)`: keeps the
  positional `(name, fn, timeout)` form for subtest tables, but adds a call shape that neither Vitest's `test.each` nor
  node:test's `t.test` has, a second type parameter on `MuirTestModified`, and a result type parameter on every table
  function type.
- A separate `muirSubtests` function: a second name for the same table, its name templates and its modifiers, and no
  gain in catching a forgotten `await`, which the type-checked `no-floating-promises` rule reports for either shape.
- The running test as the third argument, after `fn`, or options there: Vitest 3 deprecated and Vitest 4 removed an
  options object as the third argument.
- Typing the table's returned function as returning a promise everywhere, so that `await muirTestEach(cases)(name, fn)`
  works inside a test: node:test's `it` already registers a subtest of the running test there. But every top-level
  table, which nothing awaits, would then be a floating promise that `no-floating-promises` reports.
- Building the cases inside a test with plain `t.test` calls in a loop: works, and was the first form in
  `mutation-matrix.test.ts`, but gives up name templates, spreading and modifiers.
- Registering top-level tests after the file has loaded: node:test, like Vitest and Jest, does not take new top-level
  tests once the file's tests have started.

The option is named `parent` after node:test's own word for the test that runs a subtest; `context` would clash with
the second argument of `muirTestFor`'s callback, and `t` with the subtest's own `t` in it.

## Consequences

- The function a table returns has an overload for options with `parent`, which returns `Promise<void>`; the others
  return nothing, so a top-level table is never a floating promise.
- A subtest table takes its timeout in its options, `{ parent: t, timeout }`, as Vitest's tables take a timeout either
  as the last argument or in the options, not both.
- The cases run one after another unless the parent test sets `concurrency`, as `t.test` subtests do.
- A forgotten `await` still runs each case and fails the parent when a case fails, as the cases register before the
  parent's function returns, but code after the table in the parent runs before the cases. What node:test does with a
  case still running when the parent ends differs: Node.js 22 cancels it, and 24 and 26 wait for it. The package adds
  no message of its own, as `no-floating-promises` reports the missing `await` on every line.

Evidence: `test/integration/subtests.test.ts`, 05625430 (`mutation-matrix.test.ts` built its tables at load: 163 of
`mutation-matrix.ts`'s 171 mutants each reran the whole file, 1079 to 1510 s of its CI mutation run, against 144 to
161 s with the cases as subtests),
[siryn-node-test ADR-0003](../../../siryn-node-test/docs/adr/0003-credit-hits-outside-tests-to-tests.md).
