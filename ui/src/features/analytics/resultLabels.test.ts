import { describe, expect, it } from "vitest";
import { quarantineReasonText } from "./resultLabels";

describe("quarantineReasonText", () => {
  it("names the value cases as the template check does", () => {
    expect(quarantineReasonText("zero_or_negative_value")).toBe(
      "Zero or negative value – map it to an approved value word",
    );
    expect(quarantineReasonText("unmapped_value_word")).toContain("Unmapped value word");
    expect(quarantineReasonText("empty_value")).toContain("Empty value");
  });

  it("keeps the reason of rows stored earlier readable", () => {
    expect(quarantineReasonText("malformed_value")).toBe("The value could not be read");
  });
});
