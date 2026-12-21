# Quickstart

## Sign in

The SDK shares its sign-in with the `ductly` CLI: the API key saved in
`~/.ductly/config.json`.

```bash
npx ductly auth login              # through the browser
npx ductly auth login --with-key   # paste an API key, for servers
```

`DUCTLY_API_KEY` in the environment takes precedence over the saved key. From
code, see [`login()`](../reference/api/functions/login.md),
[`loginWithKey()`](../reference/api/functions/loginWithKey.md) and
[`signedIn()`](../reference/api/functions/signedIn.md).

## Put a server online

[`listen()`](../reference/api/functions/listen.md) takes any Node `net.Server`
(Express, Koa, `http.createServer()`, …), opens a tunnel once it is listening,
and closes the tunnel when the server closes:

```js
import express from "express";
import * as ductly from "ductly";

const app = express();
app.get("/", (req, res) => res.send("Hello from my laptop"));

const server = app.listen(3000);
const tunnel = await ductly.listen(server);
console.log("Public URL:", tunnel.url);
```

## Or a port

[`connect()`](../reference/api/functions/connect.md) exposes a local port and
resolves once the tunnel is online:

```js
const tunnel = await ductly.connect(3000);
console.log(tunnel.url);
await tunnel.wait(); // until closed, or the tunnel gives up
```

See [`ConnectOptions`](../reference/api/interfaces/ConnectOptions.md) for the
options and [`Tunnel`](../reference/api/classes/Tunnel.md) for what you get back.
