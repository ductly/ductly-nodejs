// An in-memory stand-in for the native addon (the NativeBinding contract in
// src/native.ts), so the JS layer is tested without the Rust core.
import type {
  NativeBinding,
  NativeEvent,
  NativeLoginFlow,
  NativeOpenOptions,
  NativeTunnel,
} from "../src/native";

export class FakeTunnel implements NativeTunnel {
  readonly url: string;
  readonly hostname: string;
  readonly localAddr: string;
  readonly temporary: boolean;
  state = "online";
  error: string | null = null;
  closeCalls = 0;
  readonly #events: NativeEvent[] = [];
  #wake: (() => void) | undefined;
  #ended: Promise<void>;
  #end!: () => void;

  constructor(readonly options: NativeOpenOptions) {
    this.temporary = Boolean(options.temporary);
    this.hostname = options.hostname ?? (this.temporary ? "tmp-1234.via.ductly.test" : "calm-otter.via.ductly.test");
    this.url = `https://${this.hostname}`;
    this.localAddr = options.localAddr;
    this.#ended = new Promise((r) => (this.#end = r));
    this.push("online", `Online: ${this.url} -> ${this.localAddr}`);
  }

  push(kind: string, message: string): void {
    this.#events.push({ kind, message });
    this.#wake?.();
  }

  /** Ends the tunnel as the core would when it gives up. */
  giveUp(error: string): void {
    this.error = error;
    this.#finish("error", error);
  }

  async nextEvent(): Promise<NativeEvent | null> {
    for (;;) {
      const ev = this.#events.shift();
      if (ev) return ev;
      if (this.state === "closed") return null;
      await new Promise<void>((r) => (this.#wake = r));
    }
  }

  wait(): Promise<void> {
    return this.#ended;
  }

  async close(): Promise<void> {
    this.closeCalls++;
    if (this.state !== "closed") this.#finish("closed", "Tunnel closed");
  }

  #finish(kind: string, message: string): void {
    this.state = "closed";
    this.push(kind, message);
    this.#end();
  }
}

export class FakeNative implements NativeBinding {
  tunnels: FakeTunnel[] = [];
  savedKey: string | undefined;
  /** Delay before open resolves, in ms. */
  openDelay = 0;
  loginFinished = false;

  NativeTunnel = {
    open: async (options: NativeOpenOptions): Promise<NativeTunnel> => {
      if (this.openDelay) await new Promise((r) => setTimeout(r, this.openDelay));
      if (!options.apiKey && !this.savedKey && !process.env.DUCTLY_API_KEY) {
        throw new Error("ductly:auth_required:no Ductly account: run `ductly auth login`");
      }
      if (options.apiKey === "bad") throw new Error("ductly:invalid_api_key:the portal rejected the API key");
      if (options.hostname === "taken.via.ductly.test") throw new Error("ductly:hostname_in_use:hostname in use");
      const t = new FakeTunnel(options);
      this.tunnels.push(t);
      return t;
    },
  };

  startLogin = async (portalUrl?: string | null): Promise<NativeLoginFlow> => {
    const authorizeUrl = `${portalUrl ?? "https://app.ductly.test"}/oauth/authorize?client_id=ductly-cli`;
    return {
      authorizeUrl,
      finish: async () => {
        this.loginFinished = true;
        this.savedKey = "from-browser";
        return "/home/test/.ductly/config.json";
      },
    };
  };

  saveApiKey = (apiKey: string): string => {
    if (!apiKey.trim()) throw new Error("ductly:config:empty API key");
    this.savedKey = apiKey;
    return "/home/test/.ductly/config.json";
  };

  signedIn = (apiKey?: string | null): boolean => Boolean(apiKey || this.savedKey);

  nativeVersion = (): string => "0.0.0-fake";
}
