import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The path is relative to the repository root, where the npm scripts run Vitest. Styles are not
// applied in jsdom, so the rule is read from the stylesheet.
const shellCss = readFileSync("ui/src/app/AppShell.module.css", "utf8");

describe("Scan or search focus (#4988)", () => {
  it("draws the focus ring on the field's border, like the other fields", () => {
    const rule = /\.scanInput\[data-focused\]\s*\{([^}]*)\}/.exec(shellCss)?.[1] ?? "";
    expect(rule).toContain("outline: var(--focus-ring-width) solid var(--color-focus)");
    expect(rule).toContain("outline-offset: 0");
  });
});
