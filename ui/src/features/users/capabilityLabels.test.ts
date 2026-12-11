import { describe, expect, it } from "vitest";
import { capabilityLabel } from "./capabilityLabels";

const engineSource = import.meta.glob("../../../../crates/lis-core/src/principal.rs", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

/** The capability codes the engine defines, read from its one list (`Capability::as_str`). */
function engineCapabilityCodes(): string[] {
  const source = Object.values(engineSource)[0] ?? "";
  const body = source.slice(source.indexOf("pub fn as_str(self)"));
  return [...body.slice(0, body.indexOf("}\n    }")).matchAll(/=> "([a-z_]+)"/g)].map(
    (match) => match[1] as string,
  );
}

describe("capabilityLabel (#5132)", () => {
  it("names deliver_reports in words", () => {
    expect(capabilityLabel("deliver_reports")).toBe("Deliver reports");
  });

  it("has a readable label for every capability the engine defines, so no code shows raw", () => {
    const codes = engineCapabilityCodes();
    expect(codes.length).toBeGreaterThanOrEqual(15);
    for (const code of codes) expect(capabilityLabel(code), code).not.toBe(code);
  });

  it("shows an unknown code as given", () => {
    expect(capabilityLabel("future_code")).toBe("future_code");
  });
});
