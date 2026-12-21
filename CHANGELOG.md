# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

- Tunnels from Node.js: `ductly.connect(port)` serves a local port on your
  account's permanent URL (or a reserved or temporary one), and
  `ductly.listen(server)` exposes any `net.Server` (Express, Koa, Fastify,
  `http.createServer`) once it listens and closes with it. Promise-based on a
  native core that never blocks the event loop; reconnects and
  zero-downtime conduit moves; `await using`; an `AbortSignal` for the open.
- Events (`onEvent`, async allowed, or `tunnel.on("event")`), and typed
  errors (`DuctlyError` with a `kind`, `AuthRequiredError`, ...).
- Sign-in shared with the CLI: `npx ductly auth login [--with-key]`, or
  `ductly.login()` / `ductly.loginWithKey()` / `ductly.signedIn()`.
- The full Ductly CLI as the `ductly` command (`npx ductly`).
- The native core and CLI ship per platform as `@ductly/native-<platform>`
  optional dependencies, built in the Ductly monorepo: macOS arm64/x64, Linux
  x64/arm64 (glibc and musl), Windows x64.
- `npm run set-version <version>` for releases; the native packages are
  pinned at the release version when publishing.
