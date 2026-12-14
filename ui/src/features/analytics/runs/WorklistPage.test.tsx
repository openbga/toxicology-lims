import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WorklistEntry } from "@/generated/WorklistEntry";
import type { WorklistMethod } from "@/generated/WorklistMethod";
import type { WorklistOverview } from "@/generated/WorklistOverview";
import { expectNoA11yViolations } from "@/lib/test/a11y";
import { openRow, openRowWithEnter } from "@/lib/test/grid";
import { engineError, mockCommands } from "@/lib/test/ipc";
import { chooseWithKeyboard, WALKTHROUGH_TIMEOUT_MS } from "@/lib/test/keyboard";
import { mockGridLayout } from "@/lib/test/layout";
import { renderRoutes } from "@/lib/test/router";
import {
  CONTROL_LOT,
  INSTRUMENT,
  METHOD_VERSION_ID,
  RUN,
  RUN_ID,
  runSummary,
  sessionWith,
} from "../testData";
import { RunsPage } from "./RunsPage";
import { WorklistPage } from "./WorklistPage";

const METHOD = {
  id: "00000000-0000-7000-8000-000000000c01",
  code: "SYN-IA",
  name: "Synthetic immunoassay",
  versionInEffect: 1,
  draftVersion: null,
};

const ENTRY: WorklistEntry = {
  containerId: "container-1",
  labelCode: "C00000001",
  accessionNumber: "A26000001",
  specimenTypeCode: "urine",
  componentIds: ["component-1"],
  orderables: ["SYN-SCR"],
  receivedAt: "2026-10-12T09:30:00Z",
};

const OLDER_VERSION_ID = "00000000-0000-7000-8000-000000000d00";
const CONFIRMATION_ID = "00000000-0000-7000-8000-000000000c02";

const overviewOf = (methods: WorklistMethod[]): WorklistOverview => ({
  methods,
  waiting: methods.reduce((sum, method) => sum + method.waiting, 0),
});

const OVERVIEW: WorklistMethod[] = [
  {
    methodId: METHOD.id,
    code: "SYN-IA",
    name: "Synthetic immunoassay",
    versions: [{ methodVersionId: METHOD_VERSION_ID, version: 1, current: true, waiting: 1 }],
    waiting: 1,
    oldestReceivedAt: ENTRY.receivedAt,
    lastUsed: true,
  },
  {
    methodId: CONFIRMATION_ID,
    code: "SYN-CONF",
    name: "Synthetic confirmation",
    versions: [
      {
        methodVersionId: "00000000-0000-7000-8000-000000000d09",
        version: 1,
        current: true,
        waiting: 0,
      },
    ],
    waiting: 0,
    oldestReceivedAt: null,
    lastUsed: false,
  },
];

function renderPage(path: string, commands: Record<string, (args: unknown) => unknown> = {}) {
  mockCommands({
    current_session: () => sessionWith(["perform_analysis"]),
    get_worklist_overview: () => overviewOf(OVERVIEW),
    list_worklist: () => [ENTRY],
    list_instrument_readiness: () => [INSTRUMENT],
    list_lots: () => [CONTROL_LOT],
    list_prep_batches: () => [],
    list_runs: () => [runSummary(RUN)],
    ...commands,
  });
  return renderRoutes(
    [
      { path: "/bench/worklist", element: <WorklistPage /> },
      { path: "/bench/runs", element: <RunsPage /> },
    ],
    path,
  );
}

describe("WorklistPage (REQ-ANA-001)", { timeout: WALKTHROUGH_TIMEOUT_MS }, () => {
  beforeEach(mockGridLayout);

  it("opens on one card per method, with the waiting containers and the last used method", async () => {
    const worklist = vi.fn(() => [ENTRY]);
    const { container } = renderPage("/bench/worklist", { list_worklist: worklist });
    expect(
      await screen.findByText(/^Accepted containers waiting for a run, by method/),
    ).toBeTruthy();
    const cards = await screen.findByRole("list", { name: "Methods" });
    const [busy, idle] = within(cards).getAllByRole("listitem");
    expect(
      within(busy as HTMLElement).getByRole("heading", { name: "Synthetic immunoassay" }),
    ).toBeTruthy();
    expect(within(busy as HTMLElement).getByText("Version 1 in effect")).toBeTruthy();
    expect(within(busy as HTMLElement).getByText("1")).toBeTruthy();
    expect(within(busy as HTMLElement).getByText("containers waiting")).toBeTruthy();
    expect(within(busy as HTMLElement).getByText(/^Oldest received /)).toBeTruthy();
    expect(within(busy as HTMLElement).getByText("Last used")).toBeTruthy();
    expect(within(busy as HTMLElement).getByRole("button", { name: "Open worklist" })).toBeTruthy();
    expect(within(busy as HTMLElement).getByRole("button", { name: "Create run" })).toBeTruthy();
    // Nothing waiting: visible, with 0 and no buttons.
    expect(
      within(idle as HTMLElement).getByRole("heading", { name: "Synthetic confirmation" }),
    ).toBeTruthy();
    expect(within(idle as HTMLElement).getByText("0")).toBeTruthy();
    expect(within(idle as HTMLElement).getByText("Nothing to run")).toBeTruthy();
    expect(within(idle as HTMLElement).queryByRole("button")).toBeNull();
    expect(within(idle as HTMLElement).queryByText("Last used")).toBeNull();
    expect(worklist).not.toHaveBeenCalled();
    await expectNoA11yViolations(container, { wholePage: true });
  });

  it("opens a method's worklist from its card, picks the version itself and goes back", async () => {
    const worklist = vi.fn(() => [ENTRY]);
    const { user, container, router } = renderPage("/bench/worklist", { list_worklist: worklist });
    await user.click(await screen.findByRole("button", { name: "Open worklist" }));
    expect(await screen.findByRole("gridcell", { name: "C00000001" })).toBeTruthy();
    expect(worklist).toHaveBeenCalledWith({ input: { methodVersionId: METHOD_VERSION_ID } });
    expect(router.state.location.search).toBe(`?method=${METHOD.id}`);
    expect(screen.getByText("Version 1 in effect (chosen automatically)")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Version/ })).toBeNull();
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: "All methods" })).toBeTruthy();
    expect(within(crumbs).getByText("Synthetic immunoassay")).toBeTruthy();
    // The worklist and the preparation batches below it each say when they were read.
    expect(screen.getAllByText(/^Updated /).length).toBeGreaterThan(0);
    expect(screen.queryByText(/^Accepted containers waiting for a run, by method/)).toBeNull();
    // The method choice says how many containers wait for each method.
    await user.click(screen.getByRole("button", { name: /Method/ }));
    const listbox = await screen.findByRole("listbox");
    expect(
      within(listbox).getByRole("option", { name: "Synthetic immunoassay · 1 waiting" }),
    ).toBeTruthy();
    expect(
      within(listbox).getByRole("option", { name: "Synthetic confirmation · 0 waiting" }),
    ).toBeTruthy();
    await user.keyboard("{Escape}");
    await expectNoA11yViolations(container, { wholePage: true });

    await user.click(within(crumbs).getByRole("link", { name: "All methods" }));
    expect(await screen.findByRole("list", { name: "Methods" })).toBeTruthy();
    expect(router.state.location.search).toBe("");
  });

  it("creates a run from a worklist", async () => {
    const create = vi.fn(() => RUN);
    const { user } = renderPage(`/bench/worklist?method=${METHOD.id}`, { create_run: create });
    await user.click(await screen.findByRole("button", { name: "Create run" }));
    const dialog = await screen.findByRole("dialog", { name: "Create run" });
    await chooseWithKeyboard(user, /Instrument$/, "Synthetic analyzer 1: in service");
    await user.click(
      within(dialog).getByRole("checkbox", { name: /Synthetic control, lot CTL-001/ }),
    );
    await user.click(within(dialog).getByRole("button", { name: "Create run" }));
    expect(await screen.findByText(`Navigated to /bench/runs/${RUN_ID}`)).toBeTruthy();
    expect(create).toHaveBeenCalledWith({
      input: {
        instrumentId: INSTRUMENT.instrumentId,
        methodVersionId: METHOD_VERSION_ID,
        lotIds: [CONTROL_LOT.lotId],
      },
    });
  });

  it("creates a run straight from a method's card, for the version in effect", async () => {
    const create = vi.fn(() => RUN);
    const { user } = renderPage("/bench/worklist", { create_run: create });
    const card = (await screen.findAllByRole("listitem"))[0] as HTMLElement;
    await user.click(within(card).getByRole("button", { name: "Create run" }));
    const dialog = await screen.findByRole("dialog", { name: "Create run" });
    await chooseWithKeyboard(user, /Instrument$/, "Synthetic analyzer 1: in service");
    await user.click(within(dialog).getByRole("button", { name: "Create run" }));
    expect(await screen.findByText(`Navigated to /bench/runs/${RUN_ID}`)).toBeTruthy();
    expect(create).toHaveBeenCalledWith({
      input: {
        instrumentId: INSTRUMENT.instrumentId,
        methodVersionId: METHOD_VERSION_ID,
        lotIds: [],
      },
    });
  });

  it("opens straight on the worklist when there is a single method, with no way back", async () => {
    renderPage("/bench/worklist", {
      get_worklist_overview: () => overviewOf([OVERVIEW[0] as WorklistMethod]),
    });
    expect(await screen.findByRole("gridcell", { name: "C00000001" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Breadcrumb" })).toBeNull();
    expect(screen.queryByText(/^Accepted containers waiting for a run, by method/)).toBeNull();
  });

  it("offers a Version choice only when the method has several versions in effect", async () => {
    const two: WorklistMethod = {
      ...(OVERVIEW[0] as WorklistMethod),
      versions: [
        { methodVersionId: OLDER_VERSION_ID, version: 1, current: false, waiting: 1 },
        { methodVersionId: METHOD_VERSION_ID, version: 2, current: true, waiting: 1 },
      ],
      waiting: 2,
    };
    const worklist = vi.fn(() => [ENTRY]);
    const { user, router } = renderPage(`/bench/worklist?method=${METHOD.id}`, {
      get_worklist_overview: () => overviewOf([two]),
      list_worklist: worklist,
    });
    await screen.findByRole("gridcell", { name: "C00000001" });
    expect(worklist).toHaveBeenLastCalledWith({ input: { methodVersionId: METHOD_VERSION_ID } });
    expect(screen.queryByText(/chosen automatically/)).toBeNull();
    await user.click(screen.getByRole("button", { name: /Version/ }));
    const listbox = await screen.findByRole("listbox");
    await user.click(
      within(listbox).getByRole("option", { name: "Version 1 — existing orders · 1 waiting" }),
    );
    expect(worklist).toHaveBeenLastCalledWith({ input: { methodVersionId: OLDER_VERSION_ID } });
    expect(router.state.location.search).toContain(`version=${OLDER_VERSION_ID}`);
  });

  it("says on a card when its containers wait under several approved versions", async () => {
    const split: WorklistMethod = {
      ...(OVERVIEW[0] as WorklistMethod),
      versions: [
        { methodVersionId: OLDER_VERSION_ID, version: 1, current: false, waiting: 1 },
        { methodVersionId: METHOD_VERSION_ID, version: 2, current: true, waiting: 1 },
      ],
      waiting: 2,
    };
    renderPage("/bench/worklist", {
      get_worklist_overview: () => overviewOf([split, OVERVIEW[1] as WorklistMethod]),
    });
    expect(await screen.findByText("Waiting under 2 approved versions")).toBeTruthy();
  });

  it("warns, without blocking, when a chosen lot expires soon", async () => {
    const create = vi.fn(() => RUN);
    const soon = { ...CONTROL_LOT, daysLeft: 3, expiringSoon: true, expiresOn: "2026-10-15" };
    const { user } = renderPage(
      `/bench/worklist?method=${METHOD.id}&version=${METHOD_VERSION_ID}`,
      {
        create_run: create,
        list_lots: () => [soon],
      },
    );
    await user.click(await screen.findByRole("button", { name: "Create run" }));
    const dialog = await screen.findByRole("dialog", { name: "Create run" });
    expect(within(dialog).queryByText("A lot on this run expires soon")).toBeNull();
    await chooseWithKeyboard(user, /Instrument$/, "Synthetic analyzer 1: in service");
    await user.click(
      within(dialog).getByRole("checkbox", { name: /Synthetic control, lot CTL-001/ }),
    );
    expect(within(dialog).getByText("A lot on this run expires soon")).toBeTruthy();
    expect(
      within(dialog).getByText(/Synthetic control, lot CTL-001: expires in 3 days \(2026-10-15\)/),
    ).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Create run" }));
    expect(await screen.findByText(`Navigated to /bench/runs/${RUN_ID}`)).toBeTruthy();
    expect(create).toHaveBeenCalledOnce();
  });

  it("does not offer an expired lot and names it with its expiry date (#5178)", async () => {
    const expired = { ...CONTROL_LOT, expired: true, daysLeft: null, expiresOn: "2026-11-26" };
    const { user } = renderPage(
      `/bench/worklist?method=${METHOD.id}&version=${METHOD_VERSION_ID}`,
      { list_lots: () => [expired] },
    );
    await user.click(await screen.findByRole("button", { name: "Create run" }));
    const dialog = await screen.findByRole("dialog", { name: "Create run" });
    expect(within(dialog).getByText("Expired lots are not offered")).toBeTruthy();
    expect(
      within(dialog).getByText("Synthetic control, lot CTL-001 expired on 2026-11-26."),
    ).toBeTruthy();
    expect(within(dialog).queryByRole("checkbox", { name: /CTL-001/ })).toBeNull();
  });

  it("lists why the engine refuses a run", async () => {
    const { user } = renderPage(
      `/bench/worklist?method=${METHOD.id}&version=${METHOD_VERSION_ID}`,
      {
        create_run: () =>
          Promise.reject(
            engineError("gate_blocked", "The run cannot be created.", {
              gateReasons: [
                { code: "instrument_out_of_service", message: "The instrument is out of service." },
              ],
            }),
          ),
      },
    );
    await user.click(await screen.findByRole("button", { name: "Create run" }));
    const dialog = await screen.findByRole("dialog");
    await chooseWithKeyboard(user, /Instrument$/, "Synthetic analyzer 1: in service");
    await user.click(within(dialog).getByRole("button", { name: "Create run" }));
    const gates = await within(dialog).findByRole("list", { name: "Blocked by" });
    expect(gates.textContent).toContain("The instrument is out of service.");
  });

  it("keeps the waiting containers as the one growing grid, two identifiers per row", async () => {
    renderPage(`/bench/worklist?method=${METHOD.id}&version=${METHOD_VERSION_ID}`);
    const grid = await screen.findByRole("grid", { name: "Waiting containers" });
    expect(grid.hasAttribute("data-fill")).toBe(true);
    expect(within(grid).getByRole("gridcell", { name: "C00000001" })).toBeTruthy();
    expect(within(grid).getByRole("gridcell", { name: "A26000001" })).toBeTruthy();
  });

  it("says when nothing is waiting", async () => {
    renderPage(`/bench/worklist?method=${METHOD.id}&version=${METHOD_VERSION_ID}`, {
      list_worklist: () => [],
    });
    expect(await screen.findByText("No containers waiting")).toBeTruthy();
  });
});

describe("RunsPage (REQ-ANA-001)", { timeout: WALKTHROUGH_TIMEOUT_MS }, () => {
  beforeEach(mockGridLayout);

  it("lists open runs with their instrument and opens one with Enter", async () => {
    const { user, container } = renderPage("/bench/runs");
    await screen.findByRole("gridcell", { name: "Synthetic analyzer 1" });
    expect(screen.getByText(/^Updated /)).toBeTruthy();
    await expectNoA11yViolations(container, { wholePage: true });
    await openRowWithEnter(user, "SYN-IA · version 1");
    expect(await screen.findByText(`Navigated to /bench/runs/${RUN_ID}`)).toBeTruthy();
  });

  it("opens a run with a single click, passing the list's address and order", async () => {
    const { user, router } = renderPage("/bench/runs?state=all");
    await openRow(user, "Synthetic analyzer 1");
    expect(await screen.findByText(`Navigated to /bench/runs/${RUN_ID}`)).toBeTruthy();
    expect(router.state.location.state).toEqual({
      recordSequence: { list: { label: "Runs", href: "/bench/runs?state=all" }, ids: [RUN_ID] },
    });
  });

  it("shows empty and error states", async () => {
    renderPage("/bench/runs?state=closed", { list_runs: () => [] });
    expect(await screen.findByText("No runs")).toBeTruthy();
  });

  it("shows the engine's refusal without a retry", async () => {
    renderPage("/bench/runs", {
      list_runs: () => Promise.reject(engineError("forbidden", "You cannot list runs.")),
    });
    expect(await screen.findByText("You cannot list runs.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});
