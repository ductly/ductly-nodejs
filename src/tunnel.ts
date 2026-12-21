import { EventEmitter, once } from "node:events";
import { isIP, type Server } from "node:net";

import { DuctlyError, native } from "./errors.js";
import { loadNative, type NativeTunnel } from "./native.js";

/** Where a tunnel is in its life. */
export type TunnelState = "connecting" | "online" | "reconnecting" | "closed";

/** The kinds of {@link TunnelEvent}. */
export type TunnelEventKind =
  | "online"
  | "reconnecting"
  | "reconnected"
  | "moved"
  | "notice"
  | "warning"
  | "error"
  | "closed";

/** Something that happened to a tunnel: it went online, reconnected, moved, closed... */
export interface TunnelEvent {
  kind: TunnelEventKind;
  message: string;
}

/** Called for each {@link TunnelEvent}. May be async; it is awaited before the next event. */
export type EventHandler = (event: TunnelEvent) => void | Promise<void>;

export interface ConnectOptions {
  /** The local host to forward to (default "127.0.0.1"). */
  host?: string;
  /** A reserved hostname to serve (default: your account's permanent URL). */
  hostname?: string;
  /** Use a fresh temporary URL instead of your permanent one. */
  temporary?: boolean;
  /** API key (default: $DUCTLY_API_KEY, then the saved sign-in). */
  apiKey?: string;
  /**
   * Called for each event. Without it, and without `"event"` listeners,
   * warnings and errors are written to stderr.
   */
  onEvent?: EventHandler;
  /** Reconnect attempts after a dropped connection before giving up (default 0: forever). */
  reconnectAttempts?: number;
  /** Abandons the open: the promise rejects and the tunnel is closed once it opens. */
  signal?: AbortSignal;
  /** Portal URL (self-hosted deployments; $DUCTLY_DOMAIN sets it too). */
  portalUrl?: string;
  /** Conduit "host:port" (self-hosted deployments). */
  conduit?: string;
  /** Extra CA certificate (PEM file) to trust, for a private conduit certificate. */
  cacert?: string;
  /** TLS name the conduit's certificate must cover, when `conduit` is an IP. */
  serverName?: string;
}

const LOUD = new Set<string>(["warning", "error", "reconnecting"]);

/**
 * A running tunnel: {@link url} reaches the local service. Get one from
 * {@link connect} or {@link listen}.
 *
 * Emits `"event"` with each {@link TunnelEvent}, from "online" on, to
 * listeners attached right after it resolves
 * (`for await (const [ev] of on(tunnel, "event"))` works too). While open it
 * keeps the process alive, like a listening server; {@link close} it (or use
 * `await using`) to let the process exit.
 */
export class Tunnel extends EventEmitter<{ event: [TunnelEvent] }> implements AsyncDisposable {
  readonly #native: NativeTunnel;
  readonly #onEvent: EventHandler | undefined;
  readonly #pump: Promise<void>;
  #closing: Promise<void> | undefined;

  /** @internal Use {@link connect}. */
  constructor(nativeTunnel: NativeTunnel, onEvent?: EventHandler) {
    super();
    this.#native = nativeTunnel;
    this.#onEvent = onEvent;
    // From the next turn of the loop, so `"event"` listeners attached right
    // after `await connect()` get every event, "online" included.
    this.#pump = new Promise((resolve) => setImmediate(resolve)).then(() => this.#pumpEvents());
  }

  /** The public URL, e.g. "https://myapp.via.ductly.io". */
  get url(): string {
    return this.#native.url;
  }

  get hostname(): string {
    return this.#native.hostname;
  }

  /** The local service, "host:port". */
  get localAddr(): string {
    return this.#native.localAddr;
  }

  /** True for a temporary URL, false for a permanent one. */
  get temporary(): boolean {
    return this.#native.temporary;
  }

  get state(): TunnelState {
    return this.#native.state as TunnelState;
  }

  /** Why the tunnel closed, when it gave up; null otherwise. */
  get error(): string | null {
    return this.#native.error;
  }

  /** Resolves once the tunnel has ended: closed, or given up (see {@link error}). */
  async wait(): Promise<void> {
    await native(this.#native.wait());
  }

  /** Closes the tunnel and frees its hostname. Idempotent; resolves once every event was delivered. */
  close(): Promise<void> {
    this.#closing ??= (async () => {
      await native(this.#native.close());
      await this.#pump;
    })();
    return this.#closing;
  }

  async [Symbol.asyncDispose](): Promise<void> {
    await this.close();
  }

  override toString(): string {
    return `Tunnel(${this.url} -> ${this.localAddr}, ${this.state})`;
  }

  async #pumpEvents(): Promise<void> {
    for (;;) {
      let ev;
      try {
        ev = await this.#native.nextEvent();
      } catch {
        return; // the tunnel is gone
      }
      if (!ev) return;
      const event: TunnelEvent = { kind: ev.kind as TunnelEventKind, message: ev.message };
      try {
        if (this.#onEvent) await this.#onEvent(event);
        else if (this.listenerCount("event") === 0 && LOUD.has(event.kind)) {
          console.warn(`ductly: ${event.message}`);
        }
        this.emit("event", event);
      } catch (err) {
        console.error("ductly: event handler failed:", err);
      }
    }
  }
}

/** "host:port", bracketing an IPv6 host. */
export function localAddr(host: string, port: number): string {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new RangeError(`port must be an integer from 1 to 65535, got ${String(port)}`);
  }
  return isIP(host) === 6 ? `[${host}]:${port}` : `${host}:${port}`;
}

/**
 * Exposes `host:port` (default `127.0.0.1:<port>`) on a public HTTPS URL and
 * resolves to the running tunnel once it is online (typically about a
 * second), without blocking the event loop.
 *
 * By default it serves your account's permanent URL, the same one every run;
 * pass `hostname` for a reserved hostname, or `temporary: true` for a fresh
 * temporary URL. If the permanent URL is already in use by another tunnel, a
 * temporary URL is used instead (a `notice` event says so). Rejects with a
 * {@link DuctlyError} subclass, e.g. {@link AuthRequiredError} when there is
 * no API key and no saved sign-in.
 *
 * ```ts
 * const tunnel = await ductly.connect(3000);
 * console.log("Public URL:", tunnel.url);
 * ```
 */
export async function connect(port: number, options: ConnectOptions = {}): Promise<Tunnel> {
  const addr = localAddr(options.host ?? "127.0.0.1", port);
  const { signal } = options;
  signal?.throwIfAborted();
  const binding = loadNative();
  const opening = native(
    binding.NativeTunnel.open({
      localAddr: addr,
      apiKey: options.apiKey,
      hostname: options.hostname,
      temporary: options.temporary,
      portalUrl: options.portalUrl,
      conduit: options.conduit,
      cacert: options.cacert,
      serverName: options.serverName,
      reconnectAttempts: options.reconnectAttempts,
    }),
  );
  if (!signal) return new Tunnel(await opening, options.onEvent);

  // The open itself can't be interrupted: abandon it, and close the tunnel
  // if it opens anyway.
  let onAbort!: () => void;
  const aborted = new Promise<never>((_, reject) => {
    onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
  });
  try {
    return new Tunnel(await Promise.race([opening, aborted]), options.onEvent);
  } catch (err) {
    if (signal.aborted) opening.then((t) => t.close(), () => {});
    throw err;
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

export interface ListenOptions extends Omit<ConnectOptions, "host"> {
  /** The host to forward to (default: the server's address, loopback for a wildcard one). */
  host?: string;
}

/**
 * Exposes a Node `net.Server` (an `http.Server` from `http.createServer`,
 * Express's `app.listen()`, `fastify.server`, ...) once it is listening, and
 * closes the tunnel when the server closes.
 *
 * ```ts
 * const server = app.listen(3000);
 * const tunnel = await ductly.listen(server);
 * ```
 */
export async function listen(server: Server, options: ListenOptions = {}): Promise<Tunnel> {
  if (!server.listening) await once(server, "listening", { signal: options.signal });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new DuctlyError("ductly.listen() needs a TCP server, not a pipe or socket", "config");
  }
  const host = options.host ?? loopbackFor(address.address);
  const tunnel = await connect(address.port, { ...options, host });
  const onClose = () => void tunnel.close().catch(() => {});
  server.once("close", onClose);
  void tunnel.wait().then(
    () => server.off("close", onClose),
    () => {},
  );
  return tunnel;
}

function loopbackFor(address: string): string {
  if (address === "::" || address === "0.0.0.0" || address === "") return "127.0.0.1";
  return address;
}
