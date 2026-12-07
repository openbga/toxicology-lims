import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { AvailableBuild } from "@/generated/AvailableBuild";
import type { InstalledVersionView } from "@/generated/InstalledVersionView";
import { BuildStatus } from "./buildLabels";
import { versionColumns } from "./versionColumns";

// Ticket #5084: the running version is green wherever it is marked; statusTones.test.ts
// exempts the word "running" because a running backup is blue, so it is pinned here.
describe("the Running badge of the running version", () => {
  it("is green in the Installed versions list", () => {
    const column = versionColumns("UTC").find(({ id }) => id === "version");
    const row = { version: "0.1.3", running: true } as InstalledVersionView;
    render(<div>{column?.cell(row)}</div>);
    expect(screen.getByText("Running").getAttribute("data-tone")).toBe("success");
  });

  it("is green in the Available updates list", () => {
    const build = { version: "0.1.3", newer: false } as AvailableBuild;
    render(<BuildStatus build={build} running="0.1.3" />);
    expect(screen.getByText("Running").getAttribute("data-tone")).toBe("success");
  });
});
