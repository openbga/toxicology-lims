import { describe, expect, it } from "vitest";
import { DECIMAL_FORMAT } from "./formats";

describe("DECIMAL_FORMAT (#5155)", () => {
  it.each(["0", "0.50", "100", "999.900"])("accepts %s", (text) => {
    expect(DECIMAL_FORMAT.pattern.test(text)).toBe(true);
  });

  it.each(["-50", "-0.5", "1e3", "1,000", "+1", "", "abc"])("refuses %s", (text) => {
    expect(DECIMAL_FORMAT.pattern.test(text)).toBe(false);
  });

  it("says a limit cannot be negative", () => {
    expect(DECIMAL_FORMAT.message).toContain("a limit cannot be negative");
  });
});
