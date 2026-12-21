# ductly-nodejs
Official Node.js SDK for Ductly

## Installation

```bash
npm install ductly
```

Requires Node.js 22 or later. Ships both ESM and CommonJS builds with TypeScript types.

## Documentation

The docs site lives in [`docs/`](docs/) and is published on Read the Docs. See [`docs/contributing.md`](docs/contributing.md#working-on-these-docs) to build it locally.

## Development

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run lint:package   # publint + are-the-types-wrong checks on the packed tarball
```

## Releasing

Releases are published to npm by `.github/workflows/publish.yml` when a GitHub Release is published.

1. Bump the version: `npm version <patch|minor|major|prerelease> --no-git-tag-version`, and update `VERSION` in `src/index.ts` to match.
2. Merge that change to `main`.
3. Create a GitHub Release with tag `v<version>` (e.g. `v0.1.0`). The workflow checks that the tag matches `package.json`.
4. Versions with a prerelease suffix (e.g. `v0.2.0-beta.1`) are published under the `next` dist-tag. All others go to `latest`.

Publishing uses npm trusted publishing (OIDC), so the repository stores no npm token, and every release carries a provenance attestation.
