<p align="center">
  <img src="https://raw.githubusercontent.com/muirjs/muir/main/docs/images/muirjs-badge-small.png" alt="Muir logo" width="200">
</p>

# @muirsiryn/playwright

The name that StrykerJS's initializer lists for [`@muirjs/siryn-playwright`](https://www.npmjs.com/package/@muirjs/siryn-playwright),
a [StrykerJS](https://stryker-mutator.io/) test runner for Playwright Test. This package holds no runner of its own:
it depends on `@muirjs/siryn-playwright` at the same version and exports what that package exports.

## Why this package exists

`npm init stryker` lists the test runners on npm by a short name. The initializer of StrykerJS 10.1.1 makes that name
from the package name: it removes `@stryker-mutator/` and the first `stryker-`, then keeps the text before the first
hyphen. Both Muir runners, `@muirjs/siryn-node-test` and `@muirjs/siryn-playwright`, shorten to `@muirjs/siryn`, and
when you pick either one, the initializer installs whichever of the two npm lists first.

So the initializer lists two packages whose names have no hyphen: `@muirsiryn/nodetest` for the `node:test` runner
and `@muirsiryn/playwright` for the Playwright runner. The two runner packages are not listed. Pick
`@muirsiryn/playwright`, and the initializer installs this package, which brings in `@muirjs/siryn-playwright`, and
writes a configuration that loads `@muirjs/siryn-playwright`:

```json
{
  "appendPlugins": ["@muirjs/siryn-playwright"],
  "testRunner": "muir-siryn-playwright",
  "coverageAnalysis": "perTest",
  "concurrency": 1,
  "timeoutMS": 11000
}
```

With pnpm, the initializer also lists `@muirsiryn/playwright` in `plugins`. Keep both `plugins` and `appendPlugins`.
Install `@playwright/test` yourself if the project does not have it yet: the runner needs it as a peer dependency.

## Use the runner package instead

Outside the initializer, install and configure `@muirjs/siryn-playwright` itself, as
[its README](https://github.com/muirjs/muir/tree/main/packages/siryn-playwright#readme) shows. To move a project that
the initializer set up to the runner package:

```sh
npm install --save-dev @muirjs/siryn-playwright
npm uninstall @muirsiryn/playwright
```

Then remove `@muirsiryn/playwright` from `plugins` if the initializer added it. The rest of the configuration stays as
it is.

## Documentation

Options, Nx setup, and the supported Node.js, Playwright and StrykerJS versions:
[`@muirjs/siryn-playwright`](https://github.com/muirjs/muir/tree/main/packages/siryn-playwright#readme).
