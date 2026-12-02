<p align="center">
  <img src="https://raw.githubusercontent.com/muirjs/muir/main/docs/images/muirjs-badge-small.png" alt="Muir logo" width="200">
</p>

# @muirjs/shadowcat-storybook-vitest

A StrykerJS ignorer for Storybook story files that run as tests through Storybook's Vitest addon. The
`muir-shadowcat-storybook-vitest` ignorer, the stub ignorer, reports as Ignored the mutants of spy stubs that the
addon's mock reset erases before the story renders: no test can see a change to them.

The package is private and not on npm yet.

## Requirements

- StrykerJS 10.1 with its Vitest runner, and Vitest 4 or 5.
- Storybook 10.6 or a later 10.x minor with `@storybook/addon-vitest`. The package states both ranges as optional
  peer dependencies (`storybook` `^10.6.0`, `vitest` `^4.0.0 || ^5.0.0`), so an install with another version fails.
- One copy of `@babel/traverse`, as the
  [`@muirjs/shadowcat-storybook` requirements](../shadowcat-storybook/README.md#requirements) describe.
- Node.js 22.18 or a later 22.x, 24.11 or a later 24.x, or 26.13 or a later 26.x.

## Set it up

Use it beside `@muirjs/shadowcat-storybook`, whose
[README](../shadowcat-storybook/README.md#set-up-two-stryker-configurations) describes the whole Storybook setup. In
both Stryker configurations, load the package and name the ignorer:

```ts
// stryker.config.mjs
export default {
  testRunner: 'vitest',
  vitest: { configFile: 'vitest.config.ts' },
  appendPlugins: ['@muirjs/shadowcat-storybook', '@muirjs/shadowcat-storybook-vitest'],
  ignorers: ['muir-shadowcat-storybook-csf', 'muir-shadowcat-storybook-vitest'],
  muirShadowcatStorybook: { configDir: '.storybook' },
};
```

The ignorer reads the Storybook config folder from `muirShadowcatStorybook.configDir`, the option that
`@muirjs/shadowcat-storybook` declares, and the tested stories from the Vitest configuration that `vitest.configFile`
names.

## Find the stubs the mock reset erases

Storybook resets, clears or restores every spy before a story renders, as `parameters.test` chooses. It restores by
default. A spy stub that runs when the story file loads, such as `onSave: fn().mockResolvedValue(note)` in `args`, is
a definition-time stub. The mock reset can erase it, so the story renders with a spy that returns `undefined`.

The ignorer reads the reset settings of the preview, the meta and each story, and gives each definition-time stub a
verdict. It reports the mutants of every stub that is not kept as Ignored, with a reason that starts with
`muir-shadowcat-storybook-vitest:` and names the verdict. Two verdicts are exceptions:

- An `order-dependent` stub's mutants are placed: Vitest runs a file's tests in the order its stories are defined,
  and in that order the stub takes effect before the story that erases it renders. Only when the Vitest project that
  runs the stories sets `sequence.shuffle` are they Ignored, as a shuffled run can render the erasing story first.
- An `unknown` stub's mutants are placed. The file sets the story's `parameters.test`, tags or story object in a way
  that cannot be read without running it, so the mutation run decides: the mutant is Killed when the stub takes
  effect and a play checks it, and Survives when no play checks it or the reset erases it.

| Verdict                       | Meaning                                                                                                                                       |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `erased`                      | The mock reset runs before the story renders, so the stub never takes effect.                                                                 |
| `order-dependent`             | Vitest shuffles the tests, and another story in the file resets mocks before it renders, which erases the stub when that story renders first. |
| `once-not-rewritten`          | The mock transformer does not rewrite `Once` stubs, so the reset still erases this one.                                                       |
| `chain-not-rewritten`         | The mock transformer rewrites only the first stub of a chain.                                                                                 |
| `spy-arguments-not-rewritten` | The mock transformer does not rewrite a stub on a spy call that takes arguments, as in `fn(impl)`.                                            |

The last three verdicts appear only when the mock transformer of `@muirjs/pixie-storybook-vite` runs, and only for a
stub the reset erases; an `order-dependent` stub that the transformer does not rewrite keeps its verdict. Every finding
gives the same fix: pass the implementation to `fn()`, as in `fn(() => value)`, return the value from the function
`fn()` already takes, or set the stub in `beforeEach`.

## License

MIT
