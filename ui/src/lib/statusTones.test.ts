import { describe, expect, it } from "vitest";
import { orderStatus } from "@/features/accessioning/orders/labels";
import { acceptanceStatus } from "@/features/accessioning/specimens/labels";
import { qcOutcomeStatus } from "@/features/analytics/labels";
import { quarantineStatus, reviewStatus } from "@/features/analytics/resultLabels";
import { derivationState, itemStatus } from "@/features/billing/labels";
import { destinationStatus } from "@/features/configuration/destinations/labels";
import { versionStatus } from "@/features/configuration/labels";
import { healthState } from "@/features/operations/labels";

// ui-standards, Status badge colors: a status word has one tone on every screen, and
// Rejected is red everywhere.
describe("shared status tones", () => {
  it("shows succeeded, accepted and verified outcomes as success", () => {
    expect(qcOutcomeStatus("accepted").tone).toBe("success");
    expect(quarantineStatus("accepted_as_reprocessing").tone).toBe("success");
    expect(reviewStatus({ status: "current" } as never).tone).toBe("success");
    expect(destinationStatus({ state: "verified" } as never).tone).toBe("success");
    expect(healthState("ok").tone).toBe("success");
    expect(derivationState("handed_off").tone).toBe("success");
    expect(itemStatus("acknowledged").tone).toBe("success");
  });

  it("shows Rejected in the danger tone on every screen", () => {
    expect(qcOutcomeStatus("rejected").tone).toBe("danger");
    expect(quarantineStatus("rejected").tone).toBe("danger");
    expect(itemStatus("rejected").tone).toBe("danger");
    expect(orderStatus("rejected").tone).toBe("danger");
    expect(acceptanceStatus("rejected").tone).toBe("danger");
  });

  it("keeps finished or retired states neutral", () => {
    expect(versionStatus({ status: "retired", replacedBy: null }).tone).toBe("neutral");
    expect(derivationState("superseded").tone).toBe("neutral");
  });
});
