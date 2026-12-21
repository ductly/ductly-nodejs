# Installation

Install the package from npm with your package manager of choice:


```bash
npm install ductly
```

```bash
pnpm add ductly
```

```bash
yarn add ductly
```

## Requirements

- **Node.js 22 or later.** The package declares `"engines": { "node": ">=22" }`.
- **A supported platform:** macOS (arm64, x64), Linux (x64, arm64; glibc 2.28+
  or musl/Alpine) or Windows (x64).

## The native core

The tunnel runs in a native Node-API addon, published per platform as
`@ductly/native-<platform>` together with the `ductly` CLI. `ductly` lists each
one as an optional dependency, and npm installs only the one for your platform.

If you install with `--omit=optional`, or copy `node_modules` or a lockfile
made on another platform, the native package for your platform may be missing:
`ductly` then throws a [`DuctlyError`](../reference/api/classes/DuctlyError.md) with kind
`native_missing`. Reinstall on the target platform.

## Module formats

The package ships both an ES module build and a CommonJS build, selected
automatically through the `exports` field in `package.json`.

ES modules:

```js
import * as ductly from "ductly";
```

CommonJS:

```js
const ductly = require("ductly");
```

## TypeScript

Type declarations are bundled for both builds (`.d.ts` and `.d.cts`); there is no
separate `@types` package to install. The types resolve correctly under the
`node16`, `nodenext` and `bundler` settings of `moduleResolution`.
