import { execFileSync } from "node:child_process";
import { once, on } from "node:events";
import { createServer } from "node:http";
import { Writable } from "node:stream";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as ductly from "../src/index";
import { fromNative } from "../src/errors";
import { nativePackageName, NATIVE_PLATFORMS, platformKey, setNativeForTesting } from "../src/native";
import { localAddr } from "../src/tunnel";
import pkg from "../package.json" with { type: "json" };
import { FakeNative } from "./fake-native";

let fake: FakeNative;
beforeEach(() => {
  fake = new FakeNative();
  fake.savedKey = "saved";
  setNativeForTesting(fake);
});
afterEach(() => {
  setNativeForTesting(undefined);
  vi.restoreAllMocks();
});

describe("package", () => {
  it("exports a VERSION matching package.json", () => {
    expect(ductly.VERSION).toBe(pkg.version);
  });

  it("pins every native package at this version when publishing", () => {
    const out = execFileSync(process.execPath, ["scripts/pin-native.mjs", "--print"], { encoding: "utf8" });
    const pins = JSON.parse(out) as Record<string, string>;
    expect(Object.keys(pins).sort()).toEqual(NATIVE_PLATFORMS.map((k) => nativePackageName(k)).sort());
    for (const v of Object.values(pins)) expect(v).toBe(pkg.version);
  });

  it("names the native package for each platform", () => {
    expect(platformKey("linux", "x64", () => false)).toBe("linux-x64-gnu");
    expect(platformKey("linux", "arm64", () => true)).toBe("linux-arm64-musl");
    expect(platformKey("darwin", "arm64")).toBe("darwin-arm64");
    expect(platformKey("win32", "x64")).toBe("win32-x64-msvc");
    expect(nativePackageName("darwin-x64")).toBe("@ductly/native-darwin-x64");
  });
});

describe("connect", () => {
  it("opens a tunnel and closes it", async () => {
    const tunnel = await ductly.connect(3000);
    expect(tunnel).toBeInstanceOf(ductly.Tunnel);
    expect(tunnel.url).toBe("https://calm-otter.via.ductly.test");
    expect(tunnel.localAddr).toBe("127.0.0.1:3000");
    expect(tunnel.state).toBe("online");
    expect(tunnel.temporary).toBe(false);
    await tunnel.close();
    await tunnel.close(); // idempotent
    expect(tunnel.state).toBe("closed");
    expect(fake.tunnels[0]!.closeCalls).toBe(1);
    await tunnel.wait();
  });

  it("passes the options through", async () => {
    const tunnel = await ductly.connect(8080, {
      host: "::1",
      hostname: "api.via.ductly.test",
      apiKey: "k",
      portalUrl: "https://app.example",
      conduit: "out.example:443",
      cacert: "/ca.pem",
      serverName: "localhost",
      reconnectAttempts: 3,
    });
    expect(fake.tunnels[0]!.options).toMatchObject({
      localAddr: "[::1]:8080",
      hostname: "api.via.ductly.test",
      apiKey: "k",
      portalUrl: "https://app.example",
      conduit: "out.example:443",
      cacert: "/ca.pem",
      serverName: "localhost",
      reconnectAttempts: 3,
    });
    await tunnel.close();
  });

  it("rejects bad ports before opening anything", async () => {
    for (const port of [0, 65536, 1.5, Number.NaN]) {
      await expect(ductly.connect(port)).rejects.toBeInstanceOf(RangeError);
    }
    expect(fake.tunnels).toHaveLength(0);
    expect(localAddr("example.test", 80)).toBe("example.test:80");
  });

  it("throws typed errors", async () => {
    fake.savedKey = undefined;
    const err = await ductly.connect(3000).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ductly.AuthRequiredError);
    expect(err).toBeInstanceOf(ductly.DuctlyError);
    expect((err as ductly.DuctlyError).kind).toBe("auth_required");
    expect((err as Error).message).toContain("ductly auth login");
    await expect(ductly.connect(3000, { apiKey: "bad" })).rejects.toBeInstanceOf(ductly.InvalidApiKeyError);
    await expect(ductly.connect(3000, { apiKey: "k", hostname: "taken.via.ductly.test" })).rejects.toBeInstanceOf(
      ductly.HostnameInUseError,
    );
  });

  it("maps unknown kinds to DuctlyError and leaves other errors alone", () => {
    const e = fromNative(new Error("ductly:tls:certificate expired"));
    expect(e).toBeInstanceOf(ductly.DuctlyError);
    expect(e).toMatchObject({ kind: "tls", message: "certificate expired", name: "DuctlyError" });
    const plain = new TypeError("nope");
    expect(fromNative(plain)).toBe(plain);
  });

  it("can be abandoned with an AbortSignal", async () => {
    fake.openDelay = 50;
    const ac = new AbortController();
    const p = ductly.connect(3000, { signal: ac.signal });
    ac.abort(new Error("gave up"));
    await expect(p).rejects.toThrow("gave up");
    await new Promise((r) => setTimeout(r, 80));
    expect(fake.tunnels[0]!.closeCalls).toBe(1); // closed once it opened
    await expect(ductly.connect(3000, { signal: AbortSignal.abort() })).rejects.toThrow();
  });

  it("supports await using", async () => {
    {
      await using tunnel = await ductly.connect(3000);
      expect(tunnel.state).toBe("online");
    }
    expect(fake.tunnels[0]!.state).toBe("closed");
  });
});

describe("events", () => {
  it("delivers events to onEvent (awaited, in order) and to listeners", async () => {
    const seen: string[] = [];
    const tunnel = await ductly.connect(3000, {
      onEvent: async (ev) => {
        await new Promise((r) => setTimeout(r, 1));
        seen.push(`handler:${ev.kind}`);
      },
    });
    tunnel.on("event", (ev) => seen.push(`listener:${ev.kind}`));
    fake.tunnels[0]!.push("reconnecting", "Connection lost, reconnecting");
    fake.tunnels[0]!.push("reconnected", "Back online");
    await tunnel.close();
    expect(seen.filter((s) => s.startsWith("handler:"))).toEqual([
      "handler:online",
      "handler:reconnecting",
      "handler:reconnected",
      "handler:closed",
    ]);
    expect(seen).toContain("listener:closed");
  });

  it("is an async iterable through events.on", async () => {
    const tunnel = await ductly.connect(3000, { onEvent: () => {} });
    const ac = new AbortController();
    const kinds: string[] = [];
    const reading = (async () => {
      try {
        for await (const [ev] of on(tunnel, "event", { signal: ac.signal })) {
          kinds.push((ev as ductly.TunnelEvent).kind);
          if (kinds.includes("closed")) ac.abort();
        }
      } catch {
        // aborted
      }
    })();
    await new Promise((r) => setTimeout(r, 5));
    fake.tunnels[0]!.push("notice", "hello");
    await tunnel.close();
    await reading;
    expect(kinds).toEqual(["online", "notice", "closed"]);
  });

  it("writes warnings to stderr when nothing listens", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const tunnel = await ductly.connect(3000);
    fake.tunnels[0]!.push("warning", "DNS is slow");
    fake.tunnels[0]!.push("notice", "quiet");
    await tunnel.close();
    expect(warn.mock.calls.map((c) => c[0])).toEqual(["ductly: DNS is slow"]);
  });

  it("survives a failing handler", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const kinds: string[] = [];
    const tunnel = await ductly.connect(3000, {
      onEvent: (ev) => {
        kinds.push(ev.kind);
        if (ev.kind === "online") throw new Error("boom");
      },
    });
    await tunnel.close();
    expect(kinds).toEqual(["online", "closed"]);
    expect(error).toHaveBeenCalledWith("ductly: event handler failed:", expect.any(Error));
  });

  it("wait() resolves when the tunnel gives up", async () => {
    const tunnel = await ductly.connect(3000, { onEvent: () => {} });
    fake.tunnels[0]!.giveUp("blocked for violating the terms");
    await tunnel.wait();
    expect(tunnel.state).toBe("closed");
    expect(tunnel.error).toBe("blocked for violating the terms");
  });
});

describe("listen", () => {
  it("exposes a server once it listens and closes with it", async () => {
    const server = createServer((_, res) => res.end("ok"));
    server.listen(0); // all interfaces
    const tunnel = await ductly.listen(server, { onEvent: () => {} });
    const port = (server.address() as { port: number }).port;
    expect(tunnel.localAddr).toBe(`127.0.0.1:${port}`);
    server.close();
    await once(server, "close");
    await tunnel.wait();
    expect(fake.tunnels[0]!.closeCalls).toBe(1);
  });

  it("uses a specific listen address", async () => {
    const server = createServer();
    // (127.0.0.2 is loopback on Linux; elsewhere, plain 127.0.0.1.)
    const host = process.platform === "linux" ? "127.0.0.2" : "127.0.0.1";
    await new Promise<void>((r) => server.listen(0, host, r));
    const tunnel = await ductly.listen(server, { onEvent: () => {} });
    expect(tunnel.localAddr).toMatch(new RegExp(`^${host.replaceAll(".", "\\.")}:\\d+$`));
    await tunnel.close();
    server.close();
  });

  it("refuses a pipe", async () => {
    const server = createServer();
    const path = `${process.platform === "win32" ? "\\\\.\\pipe\\" : "/tmp/"}ductly-test-${process.pid}.sock`;
    await new Promise<void>((r) => server.listen(path, r));
    await expect(ductly.listen(server)).rejects.toMatchObject({ kind: "config" });
    server.close();
  });
});

describe("sign-in", () => {
  it("login prints the URL, waits for the browser and reports the path", async () => {
    let out = "";
    const output = new Writable({
      write(chunk, _enc, cb) {
        out += String(chunk);
        cb();
      },
    });
    const path = await ductly.login({ openBrowser: false, output, portalUrl: "https://app.example" });
    expect(path).toBe("/home/test/.ductly/config.json");
    expect(out).toContain("https://app.example/oauth/authorize");
    expect(out).toContain("Signed in. API key saved to /home/test/.ductly/config.json");
    expect(fake.loginFinished).toBe(true);
  });

  it("loginWithKey saves the key and maps errors", () => {
    expect(ductly.loginWithKey("dk_123")).toBe("/home/test/.ductly/config.json");
    expect(fake.savedKey).toBe("dk_123");
    expect(() => ductly.loginWithKey(" ")).toThrow(ductly.DuctlyError);
  });

  it("signedIn", () => {
    expect(ductly.signedIn()).toBe(true);
    fake.savedKey = undefined;
    expect(ductly.signedIn()).toBe(false);
    expect(ductly.signedIn("k")).toBe(true);
  });
});
