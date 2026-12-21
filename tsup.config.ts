import { defineConfig } from "tsup";

export default defineConfig({
  // index: the SDK; cli: the `ductly` command (package.json "bin").
  entry: ["src/index.ts", "src/cli.ts"],
  format: ["esm", "cjs"],
  dts: { entry: "src/index.ts" },
  sourcemap: true,
  clean: true,
  target: "node22",
  // import.meta.url (used to load the native core) in the CommonJS build.
  shims: true,
});
