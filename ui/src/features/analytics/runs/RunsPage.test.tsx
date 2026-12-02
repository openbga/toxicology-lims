import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { expectNoA11yViolations } from "@/lib/test/a11y";
import { openRow, openRowActions } from "@/lib/test/grid";
import { mockCommands } from "@/lib/test/ipc";
import { chooseWithKeyboard, WALKTHROUGH_TIMEOUT_MS } from "@/lib/test/keyboard";
import { mockGridLayout } from "@/lib/test/layout";
import { renderRoutes } from "@/lib/test/router";
import { INSTRUMENT, RUN, runSummary, sessionWith } from "../testData";
import { RunPage } from "./RunPage";
import { RunsPage } from "./RunsPage";

const IMPORTED = "2026-11-20T10:00:00Z";
const ACCEPTED = runSummary(RUN, {
  runId: "run-accepted",
  qcAcceptedCount: 3,
  resultsImportedAt: IMPORTED,
  resultCount: 3,
  resultsApprovedCount: 2,
  resultsWaitingCount: 1,
});
const UNASSESSED = runSummary(RUN, {
  runId: "run-unassessed",
  methodVersion: 2,
  resultsImportedAt: IMPORTED,
  resultCount: 2,
  resultsWaitingCount: 2,
});
const REJECTED = runSummary(RUN, {
  runId: "run-rejected",
  qcRejectedCount: 1,
  qcAcceptedCount: 1,
  resultsImportedAt: IMPORTED,
  resultCount: 1,
  resultsApprovedCount: 0,
  resultsWaitingCount: 0,
});
const EMPTY = runSummary(RUN, {
  runId: "run-empty",
  state: "closed",
  closedAt: "2026-11-21T09:30:00Z",
  allowedActions: [],
  patientCount: 0,
  controlCount: 0,
});

function renderPage(
  runs: (args: unknown) => unknown,
  capabilities = ["perform_analysis"],
  path = "/bench/runs",
  commands: Record<string, (args: unknown) => unknown> = {},
) {
  mockCommands({
    current_session: () => sessionWith(capabilities),
    list_runs: runs,
    count_runs: () => ({ open: 3, closed: 1 }),
    list_instrument_readiness: () => [INSTRUMENT],
    list_methods: () => [
      { id: "method-1", code: "SYN-IA", name: "Synthetic", versionInEffect: 1, draftVersion: null },
    ],
    get_run: () => RUN,
    list_lots: () => [],
    list_prep_batches: () => [],
    list_laboratory_profiles: () => [],
    ...commands,
  });
  return renderRoutes(
    [
      { path: "/bench/runs", element: <RunsPage /> },
      { path: "/bench/runs/:runId", element: <RunPage /> },
    ],
    path,
  );
}

const ALL_RUNS = () => [ACCEPTED, UNASSESSED, REJECTED, EMPTY];

describe("RunsPage (#5004)", { timeout: WALKTHROUGH_TIMEOUT_MS }, () => {
  beforeEach(mockGridLayout);

  it("names each run by its method and shows positions, QC, results and state", async () => {
    const { container } = renderPage(ALL_RUNS, ["perform_analysis"], "/bench/runs?state=all");
    const grid = await screen.findByRole("grid", { name: "Runs" });
    expect(within(grid).getAllByRole("gridcell", { name: "SYN-IA · version 1" })).toHaveLength(3);
    expect(within(grid).getByRole("gridcell", { name: "SYN-IA · version 2" })).toBeTruthy();
    expect(within(grid).getAllByText("1 patient · 1 control").length).toBe(3);
    expect(within(grid).getByText("None yet")).toBeTruthy();
    expect(within(grid).getByText("3 of 3 accepted")).toBeTruthy();
    expect(within(grid).getByText("Not assessed")).toBeTruthy();
    expect(within(grid).getByText("Rejected")).toBeTruthy();
    expect(within(grid).getByText("2 approved · 1 waiting for review")).toBeTruthy();
    expect(within(grid).getAllByText("No results yet").length).toBeGreaterThan(0);
    expect(
      within(grid).getByText(
        (_, element) =>
          element?.tagName === "SPAN" && element.textContent?.startsWith("Closed 21 Nov") === true,
      ),
    ).toBeTruthy();
    await expectNoA11yViolations(container, { wholePage: true });
  });

  it("colors QC by the one color rule: accepted green, not assessed yellow, rejected red", async () => {
    renderPage(ALL_RUNS, ["perform_analysis"], "/bench/runs?state=all");
    const tone = async (text: string) =>
      (await screen.findByText(text)).closest("[data-tone]")?.getAttribute("data-tone");
    expect(await tone("3 of 3 accepted")).toBe("success");
    expect(await tone("Not assessed")).toBe("warning");
    expect(await tone("Rejected")).toBe("danger");
  });

  it("shows how many runs each Show choice holds", async () => {
    renderPage(ALL_RUNS);
    expect(await screen.findByRole("button", { name: /Open runs \(3\)/ })).toBeTruthy();
  });

  it("sends the find text and the instrument and method filters to the engine", async () => {
    const list = vi.fn(() => []);
    renderPage(
      list,
      ["perform_analysis"],
      `/bench/runs?state=all&q=C000&instrument=${INSTRUMENT.instrumentId}&method=SYN-IA`,
    );
    await waitFor(() =>
      expect(list).toHaveBeenCalledWith({
        input: {
          state: undefined,
          instrumentId: INSTRUMENT.instrumentId,
          methodCode: "SYN-IA",
          search: "C000",
          afterRunId: undefined,
          limit: 200,
        },
      }),
    );
    expect(await screen.findByText(/No runs match/)).toBeTruthy();
  });

  it("chooses the instrument and method and clears both", async () => {
    const { user, router } = renderPage(ALL_RUNS);
    await screen.findByRole("grid", { name: "Runs" });
    await chooseWithKeyboard(user, /Instrument/, INSTRUMENT.name);
    expect(router.state.location.search).toContain(`instrument=${INSTRUMENT.instrumentId}`);
    await chooseWithKeyboard(user, /Method/, "SYN-IA");
    expect(router.state.location.search).toContain("method=SYN-IA");
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(router.state.location.search).not.toContain("instrument=");
    expect(router.state.location.search).not.toContain("method=");
  });

  it("opens a run from its row and keeps Runs in the breadcrumb", async () => {
    const { user } = renderPage(() => [ACCEPTED]);
    await openRow(user, "SYN-IA · version 1");
    expect(
      await screen.findByRole("heading", { level: 1, name: /SYN-IA version 1 on/ }),
    ).toBeTruthy();
  });

  it("offers each action the session and the engine allow", async () => {
    const { user } = renderPage(
      () => [ACCEPTED],
      ["perform_analysis", "manage_quality", "view_audit"],
    );
    const menu = await openRowActions(user, "SYN-IA · version 1");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Open", "QC review", "Open worklist", "Close run", "View in audit trail"]);
  });

  it("offers no QC review, audit trail or Close run when they are not allowed", async () => {
    const { user } = renderPage(() => [EMPTY], ["perform_analysis"], "/bench/runs?state=closed");
    const menu = await openRowActions(user, "SYN-IA · version 1");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Open", "Open worklist"]);
  });

  it("closes a run from its row with a reason, sending the row's revision", async () => {
    const close = vi.fn(() => ({ ...RUN, state: "closed", allowedActions: [] }));
    const { user } = renderPage(() => [ACCEPTED], ["perform_analysis"], "/bench/runs", {
      close_run: close,
    });
    const menu = await openRowActions(user, "SYN-IA · version 1");
    await user.click(within(menu).getByRole("menuitem", { name: "Close run" }));
    const confirm = await screen.findByRole("alertdialog", { name: "Close run" });
    await user.type(within(confirm).getByRole("textbox", { name: /Reason/ }), "All received");
    await user.click(within(confirm).getByRole("button", { name: "Close run" }));
    expect(await screen.findByText("Run closed")).toBeTruthy();
    expect(close).toHaveBeenCalledWith({
      input: { runId: "run-accepted", expectedRevision: RUN.revision, reason: "All received" },
    });
  });

  it("opens the run's audit trail and the worklist of its method", async () => {
    const { user, router } = renderPage(() => [ACCEPTED], ["perform_analysis", "view_audit"]);
    let menu = await openRowActions(user, "SYN-IA · version 1");
    await user.click(within(menu).getByRole("menuitem", { name: "Open worklist" }));
    await waitFor(() =>
      expect(router.state.location.search).toBe(
        `?method=method-1&version=${ACCEPTED.methodVersionId}`,
      ),
    );
    await router.navigate("/bench/runs");
    menu = await openRowActions(user, "SYN-IA · version 1");
    await user.click(within(menu).getByRole("menuitem", { name: "View in audit trail" }));
    await waitFor(() =>
      expect(router.state.location.search).toBe("?recordType=run&recordId=run-accepted"),
    );
  });
});
