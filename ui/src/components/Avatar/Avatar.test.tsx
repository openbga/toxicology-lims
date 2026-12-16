import { describe, expect, it } from "vitest";
import { initialsOf } from "./Avatar";

describe("initialsOf", () => {
  it("takes the first and the last word", () => {
    expect(initialsOf("Robert D.")).toBe("RD");
    expect(initialsOf("Ana Maria Popescu")).toBe("AP");
  });

  it("handles one word, extra spaces and an empty name", () => {
    expect(initialsOf("robertdanila")).toBe("R");
    expect(initialsOf("  mada   testie ")).toBe("MT");
    expect(initialsOf("")).toBe("");
  });
});
