# Keeping the ADRs current

An architecture decision record (ADR) records that a decision was made and why, so that nobody undoes it without
knowing what it cost.

## Where

- `docs/adr/` holds decisions that span the workspace: module format, how packages load each other, the mutation gate,
  CI.
- `<project>/docs/adr/`, such as `packages/siryn-node-test/docs/adr/`, holds decisions inside one context of
  [GLOSSARY-MAP.md](../GLOSSARY-MAP.md). A context's folder sits next to its `GLOSSARY.md`, so
  `packages/shadowcat-storybook/docs/adr/` holds the Storybook context's decisions, `pixie-storybook-vite`'s included.

Each folder numbers its own ADRs: `0001-slug.md`, `0002-slug.md`. Take the highest number in the folder and add one;
numbers are never reused. Create the folder when its first ADR is written.

## When

Write an ADR only when all three hold:

1. **Hard to reverse**: changing course later costs real work or breaks users.
2. **Surprising without context**: a reader of the code would ask why it is done this way, or would "fix" it.
3. **A real trade-off**: there were genuine alternatives, and this one was chosen for reasons.

Typical cases here: how the runner runs and times test files, how it credits coverage, how mutators reach Stryker,
what a package publishes, what the workspace gates on, a package boundary, a plugin contract with Stryker or
Playwright, and an alternative rejected for a reason someone would miss. A decision that fails one test goes in the
commit message instead.

Update an existing ADR in the same commit when a change:

- reverses or replaces all of it: write the new ADR, set the old one's status to `superseded by ADR-NNNN`, and leave
  the old text as it was;
- narrows or widens it, or replaces only part of it, such as one consequence: leave its status and text as they are,
  and add a dated line under `## Consequences` that says what changed and links the ADR or names the commit that
  changed it, such as `- 2026-11-25: widened by [ADR-0016](0016-slug.md). ...`;
- removes what it decides: set its status to `deprecated` and say why in one line.

Read the ADRs of the context you work in before you change what one decides. A change that goes against an accepted
ADR needs the maintainer's agreement first.

## How

```md
---
status: accepted
---

# {Short title that states the decision}

{One to three sentences: the context, what was decided, and why.}

## Considered options

- {Option}: {why it lost, with the measurement or fact that decided it}

## Consequences

- {A downstream effect a reader would not guess}

Evidence: {commit hashes, README sections, upstream issues or source at a tag}
```

- **Lead with the decision.** The title states it ("Run each test file in its own process"), not the topic.
- **Keep `Considered options` and `Consequences` only when they add something.** An ADR can be one paragraph.
- **State the reason in the ADR itself, and cite evidence a reader can open**: commit hashes, README sections,
  upstream issues or source at a tag. Chat, planning labels and the records in gitignored folders such as `.scratch/`
  are not in the repository, so never cite them.
- **State measurements with their numbers and conditions**, as the commit that made them states them.
- **Use the glossary's terms.**

Run `npx prettier --check` on every file you changed before you commit.
