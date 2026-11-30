---
status: accepted
---

# stryker init lists an alias package for each runner, in the @muirsiryn scope

StrykerJS 10.1.1's initializer lists a test runner by the text before the first `-` of its package name (`getName` in
`packages/core/src/initializer/npm-client.ts`) and maps the pick back to a package with the first match of that text
(`options.find` in `stryker-inquirer.ts`). Both `@muirjs/siryn-node-test` and `@muirjs/siryn-playwright` shorten to
`@muirjs/siryn`, so either pick installs whichever runner npm's search returns first. So `@muirsiryn/nodetest` and
`@muirsiryn/playwright` carry the `@stryker-mutator/test-runner-plugin` keyword that the initializer searches by, the
runner packages do not, and each alias depends on its runner at the shared version, re-exports it, and gives the
initializer the runner's own `initStrykerConfig`.

## Considered options

- Keep the names, document the clash, and ask StrykerJS to keep a scoped name whole: the maintainer ruled out filing
  upstream or waiting for a fix.
- Rename the runners: their names follow ADR 0012 and ADR 0015, and the alias leaves them as they are.
- `@muir-siryn/*` or `muir-siryn-*` aliases: `getName` cuts both at their first `-`, so both runners still show as
  `@muir` or `muir`.
- `@muirjs/siryn_node_test` and `@muirjs/siryn_playwright`: listed whole, but users can mistake `_` for `-`.
- `@muirjs/siryn.node.test` and `@muirjs/siryn.playwright`: listed whole in the `@muirjs` scope; the maintainer chose
  a scope of its own for the aliases.

## Consequences

- Each release publishes two more packages. They are in the `muir` release group, so they share the runners' version,
  and Nx release updates their exact dependency on the runner.
- `initStrykerConfig` names the runner package in `appendPlugins`, so the configuration the initializer writes is the
  one a user writes by hand. With pnpm the initializer also lists the alias in `plugins`; StrykerJS loads both
  entries, and both give the same plugin.
- A test in each alias package fails when its `initStrykerConfig` differs from its runner's, when its runner carries
  the initializer's keyword again, or when its name holds a `-`.
