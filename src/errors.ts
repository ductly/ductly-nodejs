/**
 * Errors thrown by the SDK. Every failure from the native core is a
 * {@link DuctlyError} with a stable {@link DuctlyError.kind} code; the
 * common ones have their own subclass.
 */

/** A Ductly tunnel or sign-in failure. */
export class DuctlyError extends Error {
  /**
   * A stable code for the failure: `auth_required`, `invalid_api_key`,
   * `hostname_in_use`, `concurrent_limit`, `blocked`, `config`, `register`,
   * `transport_refused`, `handshake`, `portal`, `tls`, `login`, `closed`,
   * `io`, `native_missing` or `internal`.
   */
  readonly kind: string;

  constructor(message: string, kind = "internal", options?: ErrorOptions) {
    super(message, options);
    this.name = new.target.name;
    this.kind = kind;
  }
}

/** No Ductly account: sign in first (`npx ductly auth login`, or {@link login}). */
export class AuthRequiredError extends DuctlyError {}

/** The portal rejected the API key. */
export class InvalidApiKeyError extends DuctlyError {}

/** The hostname is already served by another tunnel. */
export class HostnameInUseError extends DuctlyError {}

/** The plan's concurrent tunnel limit is reached. */
export class ConcurrentLimitError extends DuctlyError {}

/** Blocked for violating the terms of service. Final: don't retry. */
export class BlockedError extends DuctlyError {}

const SUBCLASSES: Record<string, typeof DuctlyError> = {
  auth_required: AuthRequiredError,
  invalid_api_key: InvalidApiKeyError,
  hostname_in_use: HostnameInUseError,
  concurrent_limit: ConcurrentLimitError,
  blocked: BlockedError,
};

// The native addon rejects with `Error("ductly:<kind>:<message>")`: N-API
// promise rejections can't carry a custom code.
const NATIVE_ERROR = /^ductly:([a-z_]+):([\s\S]*)$/;

/** Turns an error from the native addon into a typed {@link DuctlyError}. */
export function fromNative(err: unknown): unknown {
  if (!(err instanceof Error)) return err;
  const m = NATIVE_ERROR.exec(err.message);
  if (!m) return err;
  const [, kind, message] = m as unknown as [string, string, string];
  const Cls = SUBCLASSES[kind] ?? DuctlyError;
  return new Cls(message, kind);
}

/** Awaits `p`, rethrowing native failures as typed errors. */
export async function native<T>(p: Promise<T> | (() => T)): Promise<T> {
  try {
    return await (typeof p === "function" ? p() : p);
  } catch (err) {
    throw fromNative(err);
  }
}
