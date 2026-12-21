# Releasing

Releases are published to npm by `.github/workflows/publish.yml` when a GitHub
Release is published.

1. Bump the version: `npm version <patch|minor|major|prerelease> --no-git-tag-version`,
   and update `VERSION` in `src/index.ts` to match.
2. Merge that change to `main`.
3. Create a GitHub Release with tag `v<version>` (for example `v0.1.0`). The
   workflow checks that the tag matches `package.json`.
4. Versions with a prerelease suffix (for example `v0.2.0-beta.1`) are published
   under the `next` dist-tag. All others go to `latest`.

Publishing uses npm trusted publishing (OIDC), so the repository stores no npm
token, and every release carries a provenance attestation.

## Docs versions

Read the Docs builds `latest` from `main`. To keep docs for each release, enable
versions for the `v*` tags in the project's Read the Docs settings (an automation
rule can activate new tags as they are pushed).
