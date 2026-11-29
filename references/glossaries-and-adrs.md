# Writing glossary entries and ADRs

`AGENTS.md` says when a change updates a glossary, the glossary map or an ADR. This page says how.

## Glossary entries

- Write each entry as `**Term**:`, then one or two sentences that say what it is, then `_Avoid_:` with the rejected
  synonyms. Group entries under subheadings when clusters form.
- Add only terms specific to this project. A Stryker, Playwright or Storybook term belongs only where this project
  gives it a narrower or different meaning, and the definition says how.
- Keep entries to what the term means. Behaviour goes in the code and, where the package has one, its README;
  reasons go in an ADR.
- Give each concept one name across the glossaries. Define it in the context that owns it, and describe the
  hand-off in the map's relationships rather than defining it twice. An _Avoid_ list never bans a word that another
  glossary uses as its term.
- When a term is renamed, rename the code, tests and docs that use it in the same commit, and list the old name
  under `_Avoid_`. When the last thing a term names is removed, delete the entry.
- A new package either becomes a context, with `packages/<package>/GLOSSARY.md` and a map entry, or joins the
  context that owns its concepts, and the map names it under that context.

## ADRs

[adr.md](adr.md) says where an ADR goes, when to write one, how to update one that a change reverses, narrows or
widens, and the template.
