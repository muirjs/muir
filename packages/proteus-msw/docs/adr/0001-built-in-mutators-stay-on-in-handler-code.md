---
status: accepted
---

# Stryker's 17 built-in mutators stay on in handler code

A handler is test code, and the Playwright and Storybook test-code mutators turn Stryker's built-in mutators off
([proteus-playwright ADR 0001](../../../proteus-playwright/docs/adr/0001-built-in-mutators-off-in-test-code.md)).
In those files a built-in mutant survives by construction or dies whenever its line runs. A handler is different:
it decides what the server answers, and the code under test reads that answer. A built-in mutant in a handler changes
the answer, and a test that checks the result kills it. So this package keeps all 17 built-ins on, and it decides
the ones that the measurement left without a verdict the same way as the rest.

The measurement sampled 130 built-in mutants from the msw handlers and other test doubles in epic-stack's
`tests/mocks` and ran them with its Playwright suite:

- Kept on Useful findings: ArrayDeclaration, ArrowFunction, BlockStatement, BooleanLiteral, CallExpression,
  EqualityOperator, MethodExpression, ObjectLiteral and StringLiteral.
- Too few outcomes for a verdict: AssignmentOperator (its one mutant did not compile), OptionalChaining (neither of
  its two mutants compiled), UnaryOperator (one equivalent survivor), LogicalOperator (one killed, one survivor at an
  environment read) and ConditionalExpression (two killed, one of them flaky, three survivors and two flaky Timeouts,
  all at environment-mode guards).
- No mutant placed: ArithmeticOperator, Regex and UpdateOperator.

These 8 stay on. No outcome showed one of them adding survivors outside the three kinds of code below, and a
disable comment covers those. Turning a mutator off hides every mutant it would place, a real test gap included, and
the report does not show it; a mutant that is noise shows as a survivor that a disable comment with a reason
removes. Root [ADR 0006](../../../../docs/adr/0006-place-a-mutant-unless-the-file-proves-it-changes-nothing.md)
takes the same side for the Storybook mutators.

Most mutants that were noise sat in three kinds of code:

- an environment-mode guard: a condition that reads `process.env`, directly or through a module-level constant set
  from it;
- logging: `console.*` calls and msw's `print.*` in `onUnhandledRequest`;
- fixture functions: functions in a handler's module that the test process or a seed script also imports, such as
  one that writes a user to a fixture file. 10 of the 31 mutants that were noise came from them, and so did both
  kills that depended on mutant order.

## Considered options

- Turn the 8 off, as the other test-code packages turn off all 17: four of them had no test outcome at all, and none
  was measured adding noise that a disable comment cannot remove.
- Turn ConditionalExpression off alone: all its noise and both of its flaky Timeouts sat at environment-mode guards,
  which a disable comment covers.

## Consequences

- A configuration that mutates handlers under a `break` of 100 needs a disable comment at each environment-mode
  guard and logging call that survives, and keeps fixture functions out of `mutate`. The README lists these under
  survivors to expect.
- The verdicts rest on one repository. When the handlers of a second one are measured, a built-in whose survivors
  there are mostly noise outside the three kinds above is turned off.

Evidence: the README sections [Stryker's built-in mutators stay on](../../README.md#strykers-built-in-mutators-stay-on)
and [Survivors to expect and limits](../../README.md#survivors-to-expect-and-limits); the corpus is
`tests/mocks` in the open-source epic-stack repository.
