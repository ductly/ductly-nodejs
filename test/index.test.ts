import { describe, expect, it } from "vitest";
import { VERSION } from "../src/index";
import pkg from "../package.json" with { type: "json" };

describe("ductly", () => {
  it("exports a VERSION matching package.json", () => {
    expect(VERSION).toBe(pkg.version);
  });
});
