/**
 * Official Node.js SDK for Ductly: serve a local app on a public HTTPS URL.
 *
 * ```ts
 * import * as ductly from "ductly";
 *
 * const server = app.listen(3000);
 * const tunnel = await ductly.listen(server);
 * console.log("Public URL:", tunnel.url);
 * ```
 *
 * The tunnel runs in a native core (Rust, on its own threads), reconnects by
 * itself and moves to a new conduit without downtime; nothing blocks the
 * event loop.
 *
 * @packageDocumentation
 */

/**
 * The version of the `ductly` package, kept in step with `package.json`.
 */
export const VERSION: string = "0.1.0";

export {
  connect,
  listen,
  Tunnel,
  type ConnectOptions,
  type EventHandler,
  type ListenOptions,
  type TunnelEvent,
  type TunnelEventKind,
  type TunnelState,
} from "./tunnel.js";
export { login, loginWithKey, signedIn, type LoginOptions } from "./auth.js";
export {
  AuthRequiredError,
  BlockedError,
  ConcurrentLimitError,
  DuctlyError,
  HostnameInUseError,
  InvalidApiKeyError,
} from "./errors.js";
