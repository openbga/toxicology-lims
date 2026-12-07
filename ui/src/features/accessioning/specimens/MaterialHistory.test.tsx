import { screen, within } from "@testing-library/react";
import { useSearchParams } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ContainerView } from "@/generated/ContainerView";
import type { MaterialHistoryPage } from "@/generated/MaterialHistoryPage";
import { expectNoA11yViolations } from "@/lib/test/a11y";
import { mockCommands } from "@/lib/test/ipc";
import { mockGridLayout } from "@/lib/test/layout";
import { renderRoutes } from "@/lib/test/router";
import { container, labelJob, sessionWith } from "../testData";
import {
  HISTORY_TABS,
  type HistoryTab,
  MaterialHistory,
  useMaterialHistory,
} from "./MaterialHistory";

const HOLDER = "00000000-0000-7000-8000-000000000e11";

const HOLD = {
  id: "1:placed",
  kind: "hold_placed",
  actor: HOLDER,
  actorDisplay: "Test Quality Holder",
  recordedAt: "2026-11-05T10:00:00.000000000Z",
  description: "Hold placed",
  reason: "Synthetic leaking container.",
  causalSequence: null,
  holdKind: "excursion" as const,
  excursionId: "excursion-1",
};

const RELEASE = {
  ...HOLD,
  id: "1:released",
  kind: "hold_released",
  recordedAt: "2026-11-05T10:03:00.000000000Z",
  description: "Hold released",
  reason: "Reviewed, sample acceptable.",
};

const PAGE: MaterialHistoryPage = {
  snapshot: { maxMoveRowId: "0", maxHoldRowId: "1", maxReleasedAt: "" },
  totals: { moves: 0, holds: 2 },
  moves: [],
  holds: [HOLD, RELEASE],
  disposal: null,
  depletion: null,
  hasMore: false,
};

/** The History card as Container lookup shows it, with its tab in the address. */
function Harness({ material }: { material: ContainerView }) {
  const [params] = useSearchParams();
  const history = useMaterialHistory(material.containerId);
  const named = params.get("history");
  const tab: HistoryTab = HISTORY_TABS.find((each) => each === named) ?? "moves";
  return (
    <MaterialHistory
      container={material}
      history={history}
      tab={tab}
      tabHref={(id) => `/containers?history=${id}`}
      routerOptions={{}}
    />
  );
}

function renderHistory(page: (args: unknown) => unknown, material = container(), path = "") {
  const read = vi.fn(page);
  mockCommands({
    current_session: () => sessionWith(["accession", "view_audit"]),
    get_container_history: read,
  });
  const rendered = renderRoutes(
    [{ path: "/containers", element: <Harness material={material} /> }],
    `/containers${path}`,
  );
  return { ...rendered, read };
}

describe("MaterialHistory (#4794)", () => {
  beforeEach(mockGridLayout);

  it("shows each stream in its own tab with its true count", async () => {
    const material = container({
      labelJobs: [
        labelJob({ requestedAt: "2026-11-05T10:00:00.000000000Z" }),
        labelJob({
          jobId: "job-2",
          kind: "reprint",
          requestedAt: "2026-11-05T11:00:00.000000000Z",
          outcome: "failed",
          errorCode: "connection_refused",
          reason: "Label smudged",
          printerCode: "fake-off",
          printerName: "QA fake printer off",
          requestedByDisplay: "Test Accessioner",
        }),
      ],
    });
    const { user, container: page } = renderHistory(() => PAGE, material);
    const tabs = await screen.findByRole("tablist", { name: "History" });
    expect(await within(tabs).findByRole("tab", { name: "Location moves (0)" })).toBeTruthy();
    expect(within(tabs).getByRole("tab", { name: "Holds and releases (2)" })).toBeTruthy();
    expect(within(tabs).getByRole("tab", { name: "Terminal events (0)" })).toBeTruthy();
    expect(within(tabs).getByRole("tab", { name: "Label jobs (2)" })).toBeTruthy();
    // An empty tab says so once, without paging.
    expect(screen.getByText("No location moves recorded for this container.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /history$/ })).toBeNull();
    await expectNoA11yViolations(page);

    await user.click(within(tabs).getByRole("tab", { name: "Holds and releases (2)" }));
    // Names who recorded each event instead of the account ID.
    // One line for each event, oldest first: the kind as a badge, the time, the person's name
    // and the reason with a single full stop.
    const lines = (await screen.findAllByRole("listitem")).filter((li) =>
      /hold (placed|released)/.test(li.textContent ?? ""),
    );
    expect(lines).toHaveLength(2);
    expect(lines[0]?.textContent).toMatch(
      /^Excursion hold placed – .+ – Test Quality Holder – Synthetic leaking container\.(?!\.)/,
    );
    expect(lines[1]?.textContent).toMatch(
      /^Excursion hold released – .+ – Test Quality Holder – Reviewed, sample acceptable\.(?!\.)/,
    );
    expect(screen.getAllByRole("link", { name: "View excursion" })[0]?.getAttribute("href")).toBe(
      "/specimens/storage?excursionId=excursion-1",
    );
    expect(screen.queryByText(new RegExp(HOLDER))).toBeNull();

    await user.click(within(tabs).getByRole("tab", { name: "Label jobs (2)" }));
    const grid = await screen.findByRole("grid", { name: "Label jobs of C00000001" });
    const rows = within(grid).getAllByRole("row");
    // Newest first: the failed reprint, then the first print.
    expect(within(rows[1] as HTMLElement).getByText("fake-off — QA fake printer off")).toBeTruthy();
    expect(within(rows[1] as HTMLElement).getByText("Label smudged")).toBeTruthy();
    expect(
      within(rows[1] as HTMLElement).getByText("Failed (Printer refused the connection)"),
    ).toBeTruthy();
    expect(within(rows[2] as HTMLElement).getByText("bench-1 — Bench printer")).toBeTruthy();
    expect(within(rows[2] as HTMLElement).getByText("Handed off to printer")).toBeTruthy();
    expect(within(grid).getAllByText("Test Accessioner")).toHaveLength(2);
    const links = within(grid).getAllByRole("link", { name: "View in audit trail" });
    expect(links[0]?.getAttribute("href")).toBe("/audit?recordType=label_job&recordId=job-2");
    expect(
      screen.getByText("A queued or handed-off job does not prove a label printed."),
    ).toBeTruthy();
  });

  it("counts every page from the engine's totals and pages only a stream that has more", async () => {
    const moves = Array.from({ length: 50 }, (_, index) => ({
      ...HOLD,
      id: `move-${index}`,
      kind: "move",
      description: `Moved to shelf ${index}`,
      causalSequence: 60 - index,
    }));
    const { user, read } = renderHistory(() => ({
      ...PAGE,
      totals: { moves: 60, holds: 1 },
      moves,
      hasMore: true,
    }));
    expect(await screen.findByRole("tab", { name: "Location moves (60)" })).toBeTruthy();
    const previous = screen.getByRole("button", { name: "Previous history" });
    expect(previous.hasAttribute("disabled")).toBe(true);
    await user.click(screen.getByRole("button", { name: "Next history" }));
    expect(read).toHaveBeenLastCalledWith({
      input: { containerId: container().containerId, offset: 50, snapshot: PAGE.snapshot },
    });
  });

  it("keeps the long explanation behind the ? beside a short note", async () => {
    const { user } = renderHistory(() => PAGE);
    expect(
      await screen.findByText("Times come from separate streams and don't set a shared order."),
    ).toBeTruthy();
    expect(screen.queryByText(/Moves follow committed sequence/)).toBeNull();
    await user.click(screen.getByRole("button", { name: "About history order" }));
    const details = await screen.findByRole("dialog", { name: "About history order" });
    expect(within(details).getByText(/Moves follow committed sequence/)).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "About history order" })).toBeNull();
  });
});
