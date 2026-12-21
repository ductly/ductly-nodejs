#!/usr/bin/env node
/**
 * `ductly` / `npx ductly`: runs the Ductly CLI bundled in this platform's
 * native package (the same binary as the standalone download), passing the
 * arguments, stdio and exit status through. $DUCTLY_BINARY overrides it.
 */
import { spawn } from "node:child_process";

import { DuctlyError } from "./errors.js";
import { cliPath } from "./native.js";

let bin: string;
try {
  bin = cliPath();
} catch (err) {
  console.error(err instanceof DuctlyError ? err.message : err);
  process.exit(1);
}

const child = spawn(bin, process.argv.slice(2), { stdio: "inherit" });

// Ctrl-C reaches the CLI directly (same process group): let it shut down and
// exit with it. Signals sent to this process alone are passed on.
const forward = (signal: NodeJS.Signals) => () => {
  if (signal !== "SIGINT") child.kill(signal);
};
const signals: NodeJS.Signals[] = ["SIGINT", "SIGTERM", "SIGHUP"];
const handlers = signals.map((s) => [s, forward(s)] as const);
for (const [s, h] of handlers) process.on(s, h);

child.on("error", (err) => {
  console.error(`ductly: can't run ${bin}: ${err.message}`);
  process.exit(1);
});
child.on("exit", (code, signal) => {
  for (const [s, h] of handlers) process.off(s, h);
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 1);
});
