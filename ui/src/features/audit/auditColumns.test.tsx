import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { AuditEventView } from "@/generated/AuditEventView";
import { renderRoutes } from "@/lib/test/router";
import { AUDIT_COLUMNS, recordText } from "./auditColumns";

const EVENT: AuditEventView = {
  stream: "clinical",
  seq: 7,
  occurredAt: "2026-12-07T08:00:00Z",
  recordedAt: "2026-12-07T08:00:00Z",
  principalKind: "user",
  principalId: "user-1",
  action: "specimen.record_excursion",
  outcome: "succeeded",
  recordType: "excursion",
  recordTypeLabel: "Excursion",
  recordId: "01a2505f-7223-733f-83e0-000000000001",
  recordLabel: "Fridge 1 (2–8 °C) · 2026-12-07 08:00 UTC · Temperature 11 °C for 40 min",
  reason: null,
  authority: null,
  correlationId: "corr-1",
  principalDisplay: null,
};

describe("the audit trail's Record column (#5115)", () => {
  it("names an excursion by its place, start and observation, and links to it", () => {
    expect(recordText(EVENT)).toBe(
      "Excursion · Fridge 1 (2–8 °C) · 2026-12-07 08:00 UTC · Temperature 11 °C for 40 min",
    );
    const cell = AUDIT_COLUMNS.find((column) => column.id === "record")?.cell(EVENT);
    renderRoutes([{ path: "/", element: <div>{cell}</div> }], "/");
    expect(screen.getByRole("link").getAttribute("href")).toBe(
      "/specimens/storage?excursionId=01a2505f-7223-733f-83e0-000000000001",
    );
  });

  it("shows a storage location by code and name, and a hold by barcode and kind", () => {
    expect(
      recordText({
        ...EVENT,
        recordType: "location",
        recordTypeLabel: "Location",
        recordLabel: "fridge-1 — Fridge 1 (2–8 °C)",
      }),
    ).toBe("Location fridge-1 — Fridge 1 (2–8 °C)");
    expect(
      recordText({
        ...EVENT,
        recordType: "hold",
        recordTypeLabel: "Hold",
        recordLabel: "C00000001 · Excursion hold",
      }),
    ).toBe("Hold C00000001 · Excursion hold");
  });
});
