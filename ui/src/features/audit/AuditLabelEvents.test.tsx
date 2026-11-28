import { screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import type { AuditEventView } from "@/generated/AuditEventView";
import { openRow } from "@/lib/test/grid";
import { mockCommands } from "@/lib/test/ipc";
import { mockGridLayout } from "@/lib/test/layout";
import { renderWithProviders } from "@/lib/test/render";
import { AuditTrailPage } from "./AuditTrailPage";
import { findHint } from "./findHints";

const BASE: AuditEventView = {
  stream: "clinical",
  seq: 1,
  occurredAt: "2026-11-26T11:57:05Z",
  recordedAt: "2026-11-26T11:57:06Z",
  principalKind: "user",
  principalId: "00000000-0000-7000-8000-000000000101",
  principalDisplay: "Test Accessioner",
  action: "specimen.print_label",
  actionLabel: "Print label",
  outcome: "succeeded",
  recordType: "label_job",
  recordTypeLabel: "Label job",
  recordId: "job-1",
  recordLabel: "for C00000002 · print 2026-11-26 11:57 UTC",
  reason: null,
  authority: null,
  correlationId: "corr",
  availableActions: [],
  availableRecordTypes: [["label_job", "Label job"]],
  availableUsers: [],
  // The engine sends `null`, not an absent field, for an event without a recorded result.
  ...({ resultLabel: null, resultFailed: null } as unknown as Pick<
    AuditEventView,
    "resultLabel" | "resultFailed"
  >),
};

const EVENTS: AuditEventView[] = [
  {
    ...BASE,
    seq: 3,
    action: "specimen.record_label_outcome",
    actionLabel: "Record label outcome",
    resultLabel: "Failed – Printer refused the connection",
    resultFailed: true,
    recordId: "job-2",
    recordLabel: "for C00000002 · reprint 2026-11-26 11:59 UTC",
  },
  {
    ...BASE,
    seq: 2,
    actionLabel: "Reprint label",
    reason: "Label smudged",
    recordId: "job-2",
    recordLabel: "for C00000002 · reprint 2026-11-26 11:59 UTC",
  },
  BASE,
];

describe("AuditTrailPage label events (#4997)", () => {
  beforeEach(mockGridLayout);

  it("words a reprint, shows a failed hand-off as failed and names the container", async () => {
    mockCommands({
      list_audit_events: () => EVENTS,
      get_audit_event_changes: () => ({
        status: "no_change",
        oldRevision: null,
        newRevision: null,
        patient: null,
        fields: [],
        facts: [["Printer", "fake-off — QA fake printer off"]],
        readCapabilities: [],
      }),
    });
    const router = createMemoryRouter([{ path: "/audit", element: <AuditTrailPage /> }], {
      initialEntries: ["/audit"],
    });
    const { user } = renderWithProviders(<RouterProvider router={router} />);
    expect(await screen.findByRole("gridcell", { name: "Reprint label" })).toBeTruthy();
    expect(screen.getByRole("gridcell", { name: "Print label" })).toBeTruthy();
    const failed = screen.getByRole("gridcell", {
      name: "Record label outcome: Failed – Printer refused the connection",
    });
    expect(failed).toBeTruthy();
    // Events with `null` result fields keep their own outcome badge.
    expect(screen.getAllByRole("gridcell", { name: "Succeeded" }).length).toBe(2);
    const badge = screen.getByRole("gridcell", { name: "Failed" });
    expect(badge.querySelector("[data-tone]")?.getAttribute("data-tone")).toBe("danger");
    expect(screen.getAllByText(/Label job for C00000002 · reprint/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Label job job-/)).toBeNull();

    await openRow(user, "3");
    const panel = screen.getByRole("region", { name: "Clinical event 3" });
    expect(within(panel).getByText("Succeeded: the outcome was recorded")).toBeTruthy();
    expect(within(panel).getByText("Failed – Printer refused the connection")).toBeTruthy();
    expect(await within(panel).findByText("fake-off — QA fake printer off")).toBeTruthy();
  });

  it("tells Find what it matches for label jobs", () => {
    expect(findHint("label_job", false).placeholder).toBe(
      "Container label or accession or record ID",
    );
  });

  it("tells Find what it matches for Bench records (#5021)", () => {
    expect(findHint("lot", false).placeholder).toContain("Lot number, product or sample label");
    expect(findHint("run", false).label).toContain("Method or instrument");
    expect(findHint("run_position", false).label).toContain("Position or sample label");
    expect(findHint("source_registration", false).label).toContain("Sender or instrument");
    // A deviation has no readable value to search by: its record ID only.
    expect(findHint("deviation", false).placeholder).toBe("Record ID");
  });
});
