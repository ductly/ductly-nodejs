// npm run set-version <version>: sets the package version, the exact pins of
// the @ductly/native-* packages (which must be published at that version
// from the Ductly monorepo first) and VERSION in src/index.ts.
import { readFileSync, writeFileSync } from "node:fs";

const version = process.argv[2];
if (!version || !/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) {
  console.error("usage: npm run set-version <version>   (e.g. 0.2.0 or 0.2.0-beta.1)");
  process.exit(2);
}
const pkgPath = new URL("../package.json", import.meta.url);
const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
pkg.version = version;
for (const name of Object.keys(pkg.optionalDependencies)) pkg.optionalDependencies[name] = version;
writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);

const indexPath = new URL("../src/index.ts", import.meta.url);
const index = readFileSync(indexPath, "utf8");
const updated = index.replace(/export const VERSION: string = "[^"]*";/, `export const VERSION: string = "${version}";`);
if (updated === index && !index.includes(`"${version}"`)) throw new Error("VERSION not found in src/index.ts");
writeFileSync(indexPath, updated);
console.log(`ductly ${version}; now run npm install to update package-lock.json`);
