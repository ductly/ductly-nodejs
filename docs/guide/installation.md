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

## Module formats

The package ships both an ES module build and a CommonJS build, selected
automatically through the `exports` field in `package.json`.

ES modules:

```js
import { VERSION } from "ductly";
```

CommonJS:

```js
const { VERSION } = require("ductly");
```

## TypeScript

Type declarations are bundled for both builds (`.d.ts` and `.d.cts`); there is no
separate `@types` package to install. The types resolve correctly under the
`node16`, `nodenext` and `bundler` settings of `moduleResolution`.
