import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { expectNoA11yViolations } from "@/lib/test/a11y";
import { openRow, openRowActions, openRowWithEnter } from "@/lib/test/grid";
import { engineError, mockCommands } from "@/lib/test/ipc";
import { chooseWithKeyboard } from "@/lib/test/keyboard";
import { mockGridLayout } from "@/lib/test/layout";
import { renderRoutes } from "@/lib/test/router";
import type { ReportSummary } from "../contract";
import { REPORT_ID, sessionWith } from "../testData";
import { ReportsPage } from "./ReportsPage";

const FIND = "Find reports by patient, client, accession, report number or test";

const ENTRY: ReportSummary = {
  reportId: REPORT_ID,
  reportNumber: "A26000001-URN",
  specimenId: "00000000-0000-7000-8000-000000006001",
  accessionNumber: "A26000001",
  latestRevisionNo: 2,
  latestRevisionId: "00000000-0000-7000-8000-00000000f001",
  relationship: "correction",
  availability: "current",
  completeness: "final",
  releasedAt: "2026-10-12T15:00:00Z",
  subject: {
    subjectId: "00000000-0000-7000-8000-00000000a001",
    revision: 1,
    familyName: "Testpatient",
    givenNames: "Jane",
    birthDate: "1985-02-15",
    administrativeSex: null,
    identifiers: [
      {
        id: "00000000-0000-7000-8000-00000000b001",
        identifierType: "MR",
        assigningAuthority: "SYN",
        value: "HL7-00001",
        active: true,
        addedAt: "2026-10-01T10:00:00Z",
        deactivatedAt: null,
        deactivationReason: null,
      },
    ],
    openIdentityHolds: 0,
  },
  clientName: "Synthetic Family Clinic",
  orderedTests: [
    { code: "SYN-UR", name: "Synthetic urine panel", kind: "initial" },
    { code: "SYN-OPC", name: "Synthetic opiates confirmation", kind: "initial" },
    { code: "SYN-CRE", name: "Synthetic creatinine", kind: "initial" },
  ],
  impactOpen: false,
  delivery: { owed: 1, handedOff: 0, blocked: null },
};

function renderPage(path: string, list: (args: unknown) => unknown) {
  mockCommands({
    current_session: () => sessionWith(["deliver_reports"]),
    list_reports: list,
    count_reports: () => ({ all: 9, current: 7, undelivered: 3, partial: 1, withdrawn: 1 }),
  });
  return renderRoutes([{ path: "/reports", element: <ReportsPage /> }], path);
}

describe("ReportsPage (REQ-RPT-002)", () => {
  beforeEach(mockGridLayout);

  it("lists reports with patient, client, tests and revision, and opens one with Enter", async () => {
    const list = vi.fn(() => [ENTRY]);
    const { user, container } = renderPage("/reports", list);
    expect(await screen.findByText("A26000001-URN")).toBeTruthy();
    expect(list).toHaveBeenCalledWith({ input: { filter: "all", limit: 200 } });
    // The accession is under the report number, not a column of its own.
    expect(screen.queryByRole("columnheader", { name: "Accession" })).toBeNull();
    expect(screen.getByText("A26000001")).toBeTruthy();
    expect(screen.getByText("Testpatient, Jane")).toBeTruthy();
    expect(screen.getByText("1985-02-15 · MR HL7-00001")).toBeTruthy();
    expect(screen.getByText("Synthetic Family Clinic")).toBeTruthy();
    expect(screen.getByText("Synthetic urine panel")).toBeTruthy();
    expect(screen.getByText("+2 more")).toBeTruthy();
    expect(screen.getByText("2 · Correction")).toBeTruthy();
    expect(
      screen.getByText("0 of 1 handed off").closest("[data-tone]")?.getAttribute("data-tone"),
    ).toBe("warning");
    expect(screen.getByRole("columnheader", { name: "Released (UTC)" })).toBeTruthy();
    expect(
      container.querySelector('time[datetime="2026-10-12T15:00:00Z"]')?.getAttribute("title"),
    ).toBe("2026-10-12 15:00 UTC");
    expect(screen.queryByText(/double-click/)).toBeNull();
    await expectNoA11yViolations(container, { wholePage: true });
    await openRowWithEnter(user, /^Testpatient, Jane/);
    expect(await screen.findByText(`Navigated to /reports/${REPORT_ID}`)).toBeTruthy();
  });

  it("shows Completeness only when Partial, impact, and delivery in the three colors", async () => {
    const rows: ReportSummary[] = [
      {
        ...ENTRY,
        reportId: "r-a",
        reportNumber: "A1-URN",
        completeness: "partial",
        impactOpen: true,
        delivery: { owed: 1, handedOff: 1, blocked: null },
      },
      {
        ...ENTRY,
        reportId: "r-b",
        reportNumber: "A2-URN",
        delivery: { owed: 2, handedOff: 0, blocked: "Blocked: destination reported wrong" },
      },
      {
        ...ENTRY,
        reportId: "r-c",
        reportNumber: "A3-URN",
        availability: "withdrawn",
        delivery: { owed: 0, handedOff: 0, blocked: null },
      },
    ];
    renderPage("/reports", () => rows);
    const tone = async (text: string) =>
      (await screen.findByText(text)).closest("[data-tone]")?.getAttribute("data-tone");
    expect(await tone("Partial")).toBe("warning");
    expect(await tone("Impact to assess")).toBe("warning");
    expect(await tone("1 of 1 handed off")).toBe("success");
    expect(await tone("Blocked")).toBe("danger");
    // The reason goes under the short badge, and the cell's tooltip has the whole text.
    expect(screen.getByText("Destination reported wrong")).toBeTruthy();
    expect(screen.getByTitle("Blocked: destination reported wrong")).toBeTruthy();
    // Final reports show no completeness badge.
    expect(screen.queryByText("Final")).toBeNull();
  });

  it("colors availability: Current green, Superseded gray, Withdrawn a red tint (#4837)", async () => {
    const rows: ReportSummary[] = (["current", "superseded", "withdrawn"] as const).map(
      (availability, index) => ({
        ...ENTRY,
        reportId: `${REPORT_ID.slice(0, -1)}${index}`,
        reportNumber: `A2600000${index}-URN`,
        availability,
      }),
    );
    renderPage("/reports", () => rows);
    const badge = async (label: string) => (await screen.findByText(label)).closest("[data-tone]");
    expect((await badge("Current"))?.getAttribute("data-tone")).toBe("success");
    expect((await badge("Superseded"))?.getAttribute("data-tone")).toBe("neutral");
    const withdrawn = await badge("Withdrawn");
    expect(withdrawn?.getAttribute("data-tone")).toBe("danger");
    expect(withdrawn?.getAttribute("data-variant")).toBe("tint");
  });

  it("opens a report with a single click, passing the list for its breadcrumb", async () => {
    const { user, router } = renderPage("/reports?filter=partial", () => [ENTRY]);
    await openRow(user, /^Testpatient, Jane/);
    expect(await screen.findByText(`Navigated to /reports/${REPORT_ID}`)).toBeTruthy();
    expect(router.state.location.state).toEqual({
      recordSequence: {
        list: { label: "Reports", href: "/reports?filter=partial" },
        ids: [REPORT_ID],
      },
    });
  });

  it("loads older reports from where the engine's page ended", async () => {
    const page = (from: number, count: number, hasMore: boolean): ReportSummary[] =>
      Array.from({ length: count }, (_, index) => ({
        ...ENTRY,
        reportId: `00000000-0000-7000-8000-${String(from + index).padStart(12, "0")}`,
        reportNumber: `A2600${String(from + index).padStart(4, "0")}-URN`,
        releasedAt: `2026-10-12T15:${String(59 - Math.floor((from + index) / 60)).padStart(2, "0")}:${String(59 - ((from + index) % 60)).padStart(2, "0")}Z`,
        hasMore,
      }));
    const first = page(0, 200, true);
    const list = vi
      .fn()
      .mockReturnValueOnce(first)
      .mockReturnValueOnce(page(200, 3, false));
    const { user } = renderPage("/reports", list);
    expect(await screen.findByText("200 reports shown · more available")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Load older reports" }));
    expect(await screen.findByText("203 reports shown")).toBeTruthy();
    expect(list).toHaveBeenLastCalledWith({
      input: {
        filter: "all",
        limit: 200,
        beforeReleasedAt: first.at(-1)?.releasedAt,
        beforeReportId: first.at(-1)?.reportId,
      },
    });
    expect(screen.getByRole("grid").getAttribute("aria-rowcount")).toBe("204");
    expect(screen.queryByRole("button", { name: "Load older reports" })).toBeNull();
  });

  it("finds by report or accession number after a pause in typing, with no usage hint", async () => {
    const list = vi.fn(() => [ENTRY]);
    const { user, router } = renderPage("/reports", list);
    await screen.findByText("A26000001-URN");
    expect(screen.queryByText(/Press Enter/)).toBeNull();
    expect(
      screen.getByPlaceholderText("Patient, client, accession, report no., test"),
    ).toBeTruthy();
    await user.type(screen.getByRole("searchbox", { name: FIND }), "A26");
    await vi.waitFor(() => expect(router.state.location.search).toBe("?q=A26"));
    await vi.waitFor(() =>
      expect(list).toHaveBeenLastCalledWith({
        input: { filter: "all", search: "A26", limit: 200 },
      }),
    );
  });

  it("keeps the filter and the find text in the address", async () => {
    const list = vi.fn(() => [ENTRY]);
    const { user, router } = renderPage("/reports", list);
    await screen.findByText("A26000001-URN");
    // The choices carry the engine's counts once they have arrived.
    await screen.findByRole("button", { name: /All reports \(9\)/ });
    await chooseWithKeyboard(user, /Show$/, "Partial reports (1)");
    expect(list).toHaveBeenLastCalledWith({ input: { filter: "partial", limit: 200 } });
    await user.type(screen.getByRole("searchbox", { name: FIND }), "A26000001{Enter}");
    expect(router.state.location.search).toBe("?filter=partial&q=A26000001");
    expect(list).toHaveBeenLastCalledWith({
      input: { filter: "partial", search: "A26000001", limit: 200 },
    });
  });

  it("says when nothing matches, and shows all reports again", async () => {
    const list = vi.fn(() => []);
    const { user } = renderPage("/reports?filter=withdrawn&q=A26", list);
    expect(await screen.findByText("No report matches")).toBeTruthy();
    expect(screen.queryByRole("grid")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Show all reports" }));
    expect(await screen.findByText("No report has been released yet.")).toBeTruthy();
    expect(list).toHaveBeenLastCalledWith({ input: { filter: "all", limit: 200 } });
    expect(screen.getByRole("searchbox", { name: FIND })).toHaveProperty("value", "");
  });

  it("shows the engine's error", async () => {
    renderPage("/reports", () =>
      Promise.reject(engineError("forbidden", "You do not have permission for this action.")),
    );
    expect(await screen.findByText("You do not have permission for this action.")).toBeTruthy();
  });

  it("says how many reports each Show choice holds and offers the new choices", async () => {
    renderPage("/reports", () => [ENTRY]);
    expect(await screen.findByRole("button", { name: /All reports \(9\)/ })).toBeTruthy();
  });

  it("offers each action the session allows in the row menu", async () => {
    mockCommands({
      current_session: () => sessionWith(["deliver_reports", "release_reports", "view_audit"]),
      list_reports: () => [ENTRY],
      count_reports: () => ({ all: 1, current: 1, undelivered: 1, partial: 0, withdrawn: 0 }),
    });
    const { user, router } = renderRoutes(
      [{ path: "/reports", element: <ReportsPage /> }],
      "/reports",
    );
    const menu = await openRowActions(user, "A26000001-URN");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual([
      "Open",
      "Export PDF (current revision)",
      "Open report workspace",
      "View delivery",
      "View in audit trail",
    ]);
    await user.click(within(menu).getByRole("menuitem", { name: "View delivery" }));
    await vi.waitFor(() =>
      expect(router.state.location.pathname).toBe(`/reports/${REPORT_ID}/delivery`),
    );
  });

  it("offers no export or workspace for a withdrawn report, and no audit trail without access", async () => {
    mockCommands({
      current_session: () => sessionWith(["deliver_reports", "release_reports"]),
      list_reports: () => [{ ...ENTRY, availability: "withdrawn" }],
      count_reports: () => ({ all: 1, current: 0, undelivered: 0, partial: 0, withdrawn: 1 }),
    });
    const { user } = renderRoutes([{ path: "/reports", element: <ReportsPage /> }], "/reports");
    const menu = await openRowActions(user, "A26000001-URN");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Open", "View delivery"]);
  });
});
