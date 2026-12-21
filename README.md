# ductly-nodejs

The official Node.js SDK for [Ductly](https://ductly.io): serve a local app on
a public HTTPS URL from inside your Node process, with no separate CLI.

```bash
npm install ductly
```

```js
import express from "express";
import * as ductly from "ductly";

const app = express();
app.get("/", (req, res) => res.send("Hello from my laptop"));

const server = app.listen(3000);
const tunnel = await ductly.listen(server);
console.log("Public URL:", tunnel.url); // https://calm-otter.via.ductly.io
```

The tunnel runs in a native core (Rust, on its own threads), reconnects by
itself and moves to a new conduit without downtime when its conduit restarts.
Nothing blocks the event loop. Requires Node.js 22 or later. Ships ESM,
CommonJS and TypeScript types.

## Signing in

The SDK, the `ductly` CLI and the Mac app share one sign-in, the API key in
`~/.ductly/config.json`. Signing in with any of them signs in all of them.

```bash
npx ductly auth login              # through the browser (or create a free account)
npx ductly auth login --with-key   # paste an API key from the portal, for servers
```

From code: `await ductly.login()` and `ductly.loginWithKey(key)`;
`ductly.signedIn()` says whether a key is available. `DUCTLY_API_KEY` in the
environment takes precedence over the saved key. Without any key, opening a
tunnel throws `AuthRequiredError`.

## Any server: `listen()`

`ductly.listen(server)` takes any Node `net.Server`: `http.createServer()`,
Express's `app.listen()`, Koa's `app.listen()`, `fastify.server` (after
`await fastify.listen(...)`), a Next.js or Nuxt custom server. It waits until
the server is listening, so the first request already reaches it, and closes
the tunnel when the server closes.

## A port: `connect()`

```js
const tunnel = await ductly.connect(3000);
console.log(tunnel.url);
await tunnel.wait(); // until closed, or the tunnel gives up
```

`connect(port, options)` exposes `127.0.0.1:<port>` (or `options.host`) and
resolves once the tunnel is online, typically about a second.

| Option | |
|---|---|
| `hostname` | A reserved hostname (default: your account's permanent URL, the same one every run) |
| `temporary` | A fresh temporary URL instead |
| `apiKey` | Default `DUCTLY_API_KEY`, then the saved sign-in |
| `onEvent` | `(event) => void \| Promise<void>`, see below |
| `reconnectAttempts` | Reconnects after a dropped connection before giving up (default 0, forever) |
| `signal` | An `AbortSignal` (e.g. `AbortSignal.timeout(10_000)`) to abandon the open |
| `host` | The local host to forward to (default `127.0.0.1`) |
| `portalUrl`, `conduit`, `cacert`, `serverName` | Self-hosted deployments only (`DUCTLY_DOMAIN` sets the first two) |

If the permanent URL is already served by another tunnel (say, a second copy
of your app), a temporary URL is used instead and a `notice` event says so.

## The tunnel

A `Tunnel` has `url`, `hostname`, `localAddr`, `temporary`, `state`
(`connecting`, `online`, `reconnecting` or `closed`) and `error` (why it gave
up). `await tunnel.wait()` resolves when it ends; `await tunnel.close()`
closes it and frees the hostname (idempotent). It supports `await using`:

```js
{
  await using tunnel = await ductly.connect(3000);
  // ...
} // closed here
```

An open tunnel keeps the process alive, like a listening server.

## Events

`online`, `reconnecting`, `reconnected`, `moved`, `notice`, `warning`,
`error`, `closed`, each `{ kind, message }`. Pass `onEvent` (it may be async;
events are delivered in order, each awaited), or listen:

```js
tunnel.on("event", ({ kind, message }) => console.log(kind, message));

import { on } from "node:events";
for await (const [event] of on(tunnel, "event")) { /* ... */ }
```

Listeners attached right after `connect()` or `listen()` resolves get every
event, `online` included. With no `onEvent` and no listener, warnings and
errors go to stderr.

## Errors

Failures throw `ductly.DuctlyError`, with a stable `kind` code, or one of its
subclasses: `AuthRequiredError`, `InvalidApiKeyError`, `HostnameInUseError`,
`ConcurrentLimitError` and `BlockedError` (final: don't retry).

## The `ductly` command

The package includes the full Ductly CLI, the same native binary as the
standalone download:

```bash
npx ductly http 3000
npx ductly -- npm run dev    # runs the command and exposes the port it opens
```

`DUCTLY_BINARY` overrides the binary.

## How it fits together

`ductly` is this repository's TypeScript. The tunnel itself is a native
Node-API addon, closed source, built in the Ductly monorepo and published per
platform as `@ductly/native-<platform>` together with the CLI. The published
`ductly` pins each one, at its own version, as an optional dependency (added
at publish time by `scripts/pin-native.mjs`), and npm installs only the one
for your platform: macOS (arm64, x64), Linux (x64, arm64; glibc 2.28+ or musl/Alpine)
and Windows (x64).

If you install with `--omit=optional`, or copy `node_modules` or a lockfile
made on another platform, the native package for your platform may be
missing: `ductly` then throws a `DuctlyError` (kind `native_missing`) that
says so. Reinstall on the target platform.

## Documentation

The docs site lives in [`docs/`](docs/) and is published on Read the Docs. See [`docs/contributing.md`](docs/contributing.md#working-on-these-docs) to build it locally.

## Development

```bash
npm ci
npm run typecheck
npm test               # against an in-memory fake of the native core
npm run build
npm run lint:package   # publint + are-the-types-wrong checks on the packed tarball
```

To run against a real native core, point `DUCTLY_NATIVE` at a built addon
(`.node` file) and, for the CLI, `DUCTLY_BINARY` at a `ductly` binary. The
Ductly monorepo's SDK workflow tests this package against the real core and
a real conduit on every change to either side.

## Releasing

Releases are published to npm by `.github/workflows/publish.yml` when a GitHub
Release is published.

1. In the Ductly monorepo, tag `ductly-node-v<version>` and let it publish the
   `@ductly/native-*` packages at that version.
2. Here, `npm run set-version <version>` (sets the version and `VERSION`),
   `npm install`, update `CHANGELOG.md`, and merge to `main`.
3. Create a GitHub Release with tag `v<version>`. The workflow checks that the
   tag matches `package.json`, pins every native package at that version and
   checks that each is on npm before publishing.
4. Versions with a prerelease suffix (e.g. `v0.2.0-beta.1`) are published
   under the `next` dist-tag. All others go to `latest`.

Publishing uses npm trusted publishing (OIDC), so the repository stores no npm
token, and every release carries a provenance attestation.

## License

MIT for this package's source (see `LICENSE`). The native core and CLI in the
`@ductly/native-*` packages are proprietary; see the license in each.
