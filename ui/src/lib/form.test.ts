import { describe, expect, it } from "vitest";
import { validateDirectoryCode } from "./form";

describe("validateDirectoryCode", () => {
  it("accepts letters, digits, dot, underscore and hyphen, and ignores outer spaces", () => {
    expect(validateDirectoryCode(" QA-1.a_b ")).toBe(true);
  });

  it("names a space in words and any other wrong character in quotes", () => {
    expect(validateDirectoryCode("bad code!")).toBe(
      "Use letters, digits, dot, underscore or hyphen: a space and '!' are not allowed.",
    );
    expect(validateDirectoryCode("QA|CL^2")).toBe(
      "Use letters, digits, dot, underscore or hyphen: '|' and '^' are not allowed.",
    );
  });

  it("refuses a code longer than the engine accepts", () => {
    expect(validateDirectoryCode("A".repeat(64))).toBe(true);
    expect(validateDirectoryCode("A".repeat(65))).toBe("Use at most 64 characters (now 65).");
  });
});
