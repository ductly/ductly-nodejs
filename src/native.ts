/**
 * The native core: a Node-API addon (Rust) published as one
 * `@ductly/native-<platform>` package per platform, which also carries the
 * `ductly` CLI binary. npm installs only the one matching this machine, as an
 * optional dependency of `ductly`.
 *
 * The interface below is the contract with the addon (built in the Ductly
 * monorepo); test/fake-native.ts implements it for the unit tests.
 */
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import { DuctlyError } from "./errors.js";

export interface NativeOpenOptions {
  /** The local service, "host:port". */
  localAddr: string;
  apiKey?: string | null;
  hostname?: string | null;
  temporary?: boolean | null;
  portalUrl?: string | null;
  conduit?: string | null;
  cacert?: string | null;
  serverName?: string | null;
  clientCert?: string | null;
  clientKey?: string | null;
  reconnectAttempts?: number | null;
}

export interface NativeEvent {
  kind: string;
  message: string;
}

export interface NativeTunnel {
  readonly url: string;
  readonly hostname: string;
  readonly localAddr: string;
  readonly temporary: boolean;
  readonly state: string;
  readonly error: string | null;
  /** The oldest queued event; null once the tunnel ended and all were taken. */
  nextEvent(): Promise<NativeEvent | null>;
  wait(): Promise<void>;
  close(): Promise<void>;
}

export interface NativeLoginFlow {
  readonly authorizeUrl: string;
  finish(timeoutMs?: number | null): Promise<string>;
}

export interface NativeBinding {
  NativeTunnel: { open(options: NativeOpenOptions): Promise<NativeTunnel> };
  startLogin(portalUrl?: string | null): Promise<NativeLoginFlow>;
  saveApiKey(apiKey: string, portalUrl?: string | null): string;
  signedIn(apiKey?: string | null): boolean;
  nativeVersion(): string;
}

/** The platforms with a native package, by `<platform>-<arch>[-<abi>]`. */
export const NATIVE_PLATFORMS = [
  "darwin-arm64",
  "darwin-x64",
  "linux-arm64-gnu",
  "linux-arm64-musl",
  "linux-x64-gnu",
  "linux-x64-musl",
  "win32-x64-msvc",
] as const;

function isMusl(): boolean {
  // glibc reports its version in the process report; musl doesn't.
  try {
    const report = process.report as
      | { excludeNetwork?: boolean; getReport(): { header?: { glibcVersionRuntime?: string } } }
      | undefined;
    if (!report) return false;
    report.excludeNetwork = true; // no DNS lookups for the report
    return !report.getReport().header?.glibcVersionRuntime;
  } catch {
    return false;
  }
}

/** This machine's platform key (see {@link NATIVE_PLATFORMS}). */
export function platformKey(
  platform: string = process.platform,
  arch: string = process.arch,
  musl: () => boolean = isMusl,
): string {
  if (platform === "linux") return `${platform}-${arch}-${musl() ? "musl" : "gnu"}`;
  if (platform === "win32") return `${platform}-${arch}-msvc`;
  return `${platform}-${arch}`;
}

/** The npm package holding the native core for a platform key. */
export function nativePackageName(key: string = platformKey()): string {
  return `@ductly/native-${key}`;
}

const require = createRequire(import.meta.url);
let binding: NativeBinding | undefined;

function missing(cause?: unknown): DuctlyError {
  const key = platformKey();
  const supported = (NATIVE_PLATFORMS as readonly string[]).includes(key);
  const why = supported
    ? `Its native core, ${nativePackageName(key)}, is not installed. It is an ` +
      "optional dependency of ductly: reinstall without --omit=optional / " +
      "--no-optional, and don't copy node_modules or a lockfile made on " +
      "another platform."
    : `There is no native core for ${key} (supported: ${NATIVE_PLATFORMS.join(", ")}).`;
  return new DuctlyError(`The Ductly SDK can't run here. ${why}`, "native_missing", { cause });
}

/** Loads the native core: $DUCTLY_NATIVE (a .node file), else this platform's package. */
export function loadNative(): NativeBinding {
  if (binding) return binding;
  const override = process.env.DUCTLY_NATIVE;
  try {
    binding = require(override || nativePackageName()) as NativeBinding;
  } catch (err) {
    if (override) {
      throw new DuctlyError(`Can't load DUCTLY_NATIVE=${override}`, "native_missing", {
        cause: err,
      });
    }
    throw missing(err);
  }
  return binding;
}

/**
 * The bundled `ductly` CLI binary: $DUCTLY_BINARY, else the one in this
 * platform's native package, else `ductly` next to $DUCTLY_NATIVE.
 */
export function cliPath(): string {
  if (process.env.DUCTLY_BINARY) return process.env.DUCTLY_BINARY;
  const exe = process.platform === "win32" ? "ductly.exe" : "ductly";
  if (process.env.DUCTLY_NATIVE) return join(dirname(process.env.DUCTLY_NATIVE), "bin", exe);
  let pkgJson: string;
  try {
    pkgJson = require.resolve(`${nativePackageName()}/package.json`);
  } catch (err) {
    throw missing(err);
  }
  return join(dirname(pkgJson), "bin", exe);
}

/** For tests: use `fake` instead of the native addon (undefined to reset). */
export function setNativeForTesting(fake: NativeBinding | undefined): void {
  binding = fake;
}
