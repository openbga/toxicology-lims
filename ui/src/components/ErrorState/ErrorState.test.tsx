import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { expectNoA11yViolations } from "@/lib/test/a11y";
import { engineError } from "@/lib/test/ipc";
import { renderWithProviders } from "@/lib/test/render";
import { renderRoutes } from "@/lib/test/router";
import { ErrorState } from "./ErrorState";

describe("ErrorState", () => {
  it("shows the message, the support reference and a retry", async () => {
    const onRetry = vi.fn();
    const error = engineError("internal", "The app could not complete the action.", {
      correlationId: "corr-42",
    });
    const { user, container } = renderWithProviders(<ErrorState error={error} onRetry={onRetry} />);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("The app could not complete the action.");
    expect(alert.textContent).toContain("Support reference: corr-42");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
    await expectNoA11yViolations(container);
  });

  it("lists the gates that blocked the action", async () => {
    const error = engineError(
      "gate_blocked",
      "This action is blocked by one or more review gates.",
      {
        gateReasons: [
          { code: "qc_not_accepted", message: "Run QC is not accepted." },
          { code: "identity_hold", message: "The patient has an open identity hold." },
          { code: "qc_conflict", message: "A changed QC row for this analyte awaits a decision." },
        ],
      },
    );
    const { container } = renderWithProviders(<ErrorState error={error} />);
    const gates = screen.getByRole("list", { name: "Blocked by" });
    expect(gates.textContent).toContain("Run QC is not accepted.");
    expect(gates.textContent).toContain("The patient has an open identity hold.");
    // A known code leads with its plain label; an unknown one shows the message alone.
    expect(gates.textContent).toContain(
      "Changed QC row awaits a decision: A changed QC row for this analyte awaits a decision.",
    );
    expect(gates.textContent).not.toContain("identity_hold");
    await expectNoA11yViolations(container);
  });

  it("links a gate to the record where its cause is resolved", () => {
    const error = engineError("gate_blocked", "This action is blocked.", {
      gateReasons: [
        {
          code: "qc_pending",
          message: "QC for this analyte is not assessed.",
          record: { kind: "run", id: "run-1", name: "Run of LCMS version 2 on LCMS" },
        },
        {
          code: "component_cancelled",
          message: "The ordered component was cancelled.",
          record: { kind: "order", id: "order-1" },
        },
      ],
    });
    renderRoutes([{ path: "/", element: <ErrorState error={error} /> }], "/");
    const run = screen.getByRole("link", {
      name: "Open QC review of Run of LCMS version 2 on LCMS",
    });
    expect(run.getAttribute("href")).toBe("/bench/runs/run-1/qc");
    expect(screen.getByRole("link", { name: "Open the order" }).getAttribute("href")).toBe(
      "/orders/order-1",
    );
  });

  it("links each run when the same QC gate names two runs", () => {
    const gate = { code: "qc_pending", message: "QC for this analyte is not assessed." };
    const error = engineError("gate_blocked", "This action is blocked.", {
      gateReasons: [
        { ...gate, record: { kind: "run", id: "run-1", name: "Run one" } },
        { ...gate, record: { kind: "run", id: "run-2", name: "Run two" } },
      ],
    });
    renderRoutes([{ path: "/", element: <ErrorState error={error} /> }], "/");
    expect(screen.getByRole("link", { name: "Open QC review of Run one" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open QC review of Run two" })).toBeTruthy();
  });

  it("shows a gate repeated by several causal records once", () => {
    const changed = {
      code: "collection_time_changed",
      message: "The specimen collection time changed after review.",
    };
    const error = engineError(
      "gate_blocked",
      "This action is blocked by one or more review gates.",
      {
        gateReasons: [changed, changed, changed, changed],
      },
    );
    renderWithProviders(<ErrorState error={error} />);
    const gates = screen.getByRole("list", { name: "Blocked by" });
    expect(gates.querySelectorAll("li")).toHaveLength(1);
  });

  it("titles a container hold and links the held container's barcode (#5118)", () => {
    const error = engineError("gate_blocked", "Blocked.", {
      gateReasons: [
        {
          code: "container_on_hold",
          message: "Container C00000001 has an open excursion hold.",
          container: { barcode: "C00000001", holdKind: "excursion" },
        },
      ],
    });
    renderRoutes([{ path: "/", element: <ErrorState error={error} /> }], "/");
    const item = screen.getByRole("listitem");
    expect(item.textContent).toBe(
      "Container on hold: Container C00000001 has an open excursion hold.",
    );
    expect(screen.getByRole("link", { name: "C00000001" }).getAttribute("href")).toBe(
      "/containers?labelCode=C00000001",
    );
  });

  it("names a test or panel that blocks a method change and links it (#5154)", () => {
    const error = engineError("gate_blocked", "This method version is used by a current panel.", {
      gateReasons: [
        {
          code: "method_in_use",
          message: "PANELCODE01 Amphetamines Panel (version 2)",
          orderable: {
            id: "00000000-0000-0000-0000-000000000001",
            code: "PANELCODE01",
            name: "Amphetamines Panel",
            version: 2,
          },
        },
      ],
    });
    renderRoutes([{ path: "/", element: <ErrorState error={error} /> }], "/");
    expect(screen.getByRole("listitem").textContent).toBe(
      "Used by: PANELCODE01 Amphetamines Panel (version 2)",
    );
    expect(
      screen
        .getByRole("link", { name: "PANELCODE01 Amphetamines Panel (version 2)" })
        .getAttribute("href"),
    ).toBe("/configuration/orderables/00000000-0000-0000-0000-000000000001");
  });

  it("omits an empty support reference", () => {
    renderWithProviders(
      <ErrorState error={engineError("unavailable", "Not available.", { correlationId: "" })} />,
    );
    expect(screen.getByRole("alert").textContent).not.toContain("Support reference");
  });

  it("offers no retry when the roles do not allow the work, and says who can help", async () => {
    const onRetry = vi.fn();
    const { container } = renderWithProviders(
      <ErrorState
        error={engineError("forbidden", "You do not have permission for this action.")}
        onRetry={onRetry}
      />,
    );
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain(
      "Your roles do not include this work. A laboratory administrator can change roles.",
    );
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    await expectNoA11yViolations(container);
  });
});
