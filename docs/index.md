# Ductly Node.js SDK

The official Node.js SDK for [Ductly](https://ductly.io): serve a local app on
a public HTTPS URL from inside your Node process.

```bash
npm install ductly
```

- Node.js 22 or later
- ESM and CommonJS builds
- TypeScript types included

:::{note}
The SDK is in early development (version `0.x`). Its public API is not stable yet
and may change between minor releases.
:::

## Next steps

- [Install the SDK](guide/installation.md) and pick a module format.
- [Quickstart](guide/quickstart.md): sign in and put a server online.
- [API reference](reference/api/index.md): everything the package exports.

```{toctree}
:caption: Guide
:hidden:
:maxdepth: 2

guide/installation
guide/quickstart
```

```{toctree}
:caption: Reference
:hidden:
:maxdepth: 2
:glob:

reference/api/index
reference/api/*/*
```

```{toctree}
:caption: Project
:hidden:
:maxdepth: 1

contributing
releasing
Changelog <https://github.com/ductly/ductly-nodejs/releases>
GitHub <https://github.com/ductly/ductly-nodejs>
npm <https://www.npmjs.com/package/ductly>
```
