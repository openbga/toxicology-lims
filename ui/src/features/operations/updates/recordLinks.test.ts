import { describe, expect, it } from "vitest";
import { openPath } from "./recordLinks";

describe("openPath", () => {
  it("opens a record by its ID and encodes characters a query would misread", () => {
    expect(openPath("/operations/versions/installed", "0.4.0")).toBe(
      "/operations/versions/installed?open=0.4.0",
    );
    expect(openPath("/operations/versions/installed", "1.2.0+build 5")).toBe(
      "/operations/versions/installed?open=1.2.0%2Bbuild+5",
    );
  });
});
