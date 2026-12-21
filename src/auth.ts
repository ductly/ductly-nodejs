import { spawn } from "node:child_process";

import { fromNative, native } from "./errors.js";
import { loadNative } from "./native.js";

/**
 * Sign-in is shared with the `ductly` CLI and the Mac app: the API key in
 * ~/.ductly/config.json. Signing in with any of them signs in all of them.
 */

export interface LoginOptions {
  /** Portal URL (self-hosted deployments; $DUCTLY_DOMAIN sets it too). */
  portalUrl?: string;
  /** Open the sign-in URL in the default browser (default true). */
  openBrowser?: boolean;
  /** How long to wait for the browser, in milliseconds (default 15 minutes). */
  timeoutMs?: number;
  /** Where to print the sign-in URL (default process.stdout). */
  output?: NodeJS.WritableStream;
}

/**
 * Signs in through the browser (or creates a free account) and saves the API
 * key. Prints the sign-in URL, opens it unless `openBrowser` is false, and
 * resolves to the path the key was saved to once the browser comes back.
 */
export async function login(options: LoginOptions = {}): Promise<string> {
  const out = options.output ?? process.stdout;
  const flow = await native(loadNative().startLogin(options.portalUrl));
  out.write(
    "Opening your browser to sign in to Ductly (or create a free account)...\n" +
      "If it doesn't open, visit this URL:\n\n" +
      `  ${flow.authorizeUrl}\n\n`,
  );
  if (options.openBrowser ?? true) openBrowser(flow.authorizeUrl);
  const path = await native(flow.finish(options.timeoutMs));
  out.write(`Signed in. API key saved to ${path}\n`);
  return path;
}

/** Saves an API key from the portal's API Keys page. Returns the path written. */
export function loginWithKey(apiKey: string, options: { portalUrl?: string } = {}): string {
  try {
    return loadNative().saveApiKey(apiKey, options.portalUrl);
  } catch (err) {
    throw fromNative(err);
  }
}

/**
 * Whether an API key is available (`apiKey`, $DUCTLY_API_KEY, or a saved
 * sign-in), i.e. whether {@link connect} would not need a sign-in first.
 */
export function signedIn(apiKey?: string): boolean {
  return loadNative().signedIn(apiKey);
}

function openBrowser(url: string): void {
  const [cmd, args] =
    process.platform === "darwin"
      ? ["open", [url]]
      : process.platform === "win32"
        ? ["rundll32", ["url.dll,FileProtocolHandler", url]]
        : ["xdg-open", [url]];
  try {
    // No browser is fine: the URL is printed.
    const child = spawn(cmd, args, { stdio: "ignore", detached: true });
    child.on("error", () => {});
    child.unref();
  } catch {
    // ignore
  }
}
