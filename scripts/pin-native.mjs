// Adds the native core to package.json: every @ductly/native-<platform>
// package (NATIVE_PLATFORMS in src/native.ts) as an optional dependency,
// pinned at this package's version. publish.yml runs it just before
// `npm publish`; it is never committed, because a lockfile can't hold
// packages that aren't published yet (npm 11's `npm ci` refuses one that
// lacks them), so the repository's own installs stay independent of npm.
//
//   node scripts/pin-native.mjs           # write package.json
//   node scripts/pin-native.mjs --print   # print the dependencies as JSON
import { readFileSync, writeFileSync } from "node:fs";

const source = readFileSync(new URL("../src/native.ts", import.meta.url), "utf8");
const list = /export const NATIVE_PLATFORMS = \[([\s\S]*?)\] as const;/.exec(source);
const platforms = list ? [...list[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]) : [];
if (platforms.length === 0) throw new Error("NATIVE_PLATFORMS not found in src/native.ts");

const pkgPath = new URL("../package.json", import.meta.url);
const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
const deps = Object.fromEntries(platforms.map((p) => [`@ductly/native-${p}`, pkg.version]));

if (process.argv.includes("--print")) {
  console.log(JSON.stringify(deps));
} else {
  pkg.optionalDependencies = deps;
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
  for (const [name, v] of Object.entries(deps)) console.log(`${name}@${v}`);
}
