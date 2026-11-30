<p align="center">
  <img src="https://raw.githubusercontent.com/muirjs/muir/main/docs/images/muirjs-badge-small.png" alt="Muir logo" width="200">
</p>

# @muirsiryn/nodetest

The name that StrykerJS's initializer lists for [`@muirjs/siryn-node-test`](https://www.npmjs.com/package/@muirjs/siryn-node-test),
a [StrykerJS](https://stryker-mutator.io/) test runner for `node:test`. This package holds no runner of its own: it
depends on `@muirjs/siryn-node-test` at the same version and exports what that package exports.

## Why this package exists

`npm init stryker` lists the test runners on npm by a short name. The initializer of StrykerJS 10.1.1 makes that name
from the package name: it removes `@stryker-mutator/` and the first `stryker-`, then keeps the text before the first
hyphen. Both Muir runners, `@muirjs/siryn-node-test` and `@muirjs/siryn-playwright`, shorten to `@muirjs/siryn`, and
when you pick either one, the initializer installs whichever of the two npm lists first.

So the initializer lists two packages whose names have no hyphen: `@muirsiryn/nodetest` for the `node:test` runner
and `@muirsiryn/playwright` for the Playwright runner. The two runner packages are not listed. Pick
`@muirsiryn/nodetest`, and the initializer installs this package, which brings in `@muirjs/siryn-node-test`, and
writes a configuration that loads `@muirjs/siryn-node-test`:

```json
{
  "testRunner": "muir-siryn-node-test",
  "appendPlugins": ["@muirjs/siryn-node-test"]
}
```

With pnpm, the initializer also lists `@muirsiryn/nodetest` in `plugins`. Keep both `plugins` and `appendPlugins`.

## Use the runner package instead

Outside the initializer, install and configure `@muirjs/siryn-node-test` itself, as
[its README](https://github.com/muirjs/muir/tree/main/packages/siryn-node-test#readme) shows. To move a project that
the initializer set up to the runner package:

```sh
npm install --save-dev @muirjs/siryn-node-test
npm uninstall @muirsiryn/nodetest
```

Then remove `@muirsiryn/nodetest` from `plugins` if the initializer added it. The rest of the configuration stays as
it is.

## Documentation

Options, Nx setup, and the supported Node.js and StrykerJS versions:
[`@muirjs/siryn-node-test`](https://github.com/muirjs/muir/tree/main/packages/siryn-node-test#readme).
