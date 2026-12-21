# Releasing

Releases are published to npm by `.github/workflows/publish.yml` when a GitHub
Release is published.

1. In the Ductly monorepo, tag `ductly-node-v<version>` and let it publish the
   `@ductly/native-*` packages at that version.
2. Here, `npm run set-version <version>` (sets the version and `VERSION`),
   `npm install`, update `CHANGELOG.md`, and merge to `main`.
3. Create a GitHub Release with tag `v<version>`. The workflow checks that the
   tag matches `package.json`, pins every native package at that version and
   checks that each is on npm before publishing.
4. Versions with a prerelease suffix (for example `v0.2.0-beta.1`) are published
   under the `next` dist-tag. All others go to `latest`.

Publishing uses npm trusted publishing (OIDC), so the repository stores no npm
token, and every release carries a provenance attestation.

## Docs versions

Read the Docs builds `latest` from `main`. To keep docs for each release, enable
versions for the `v*` tags in the project's Read the Docs settings (an automation
rule can activate new tags as they are pushed).
