import { act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderSummary } from "@/generated/OrderSummary";
import { expectNoA11yViolations } from "@/lib/test/a11y";
import { openRow, openRowWithEnter } from "@/lib/test/grid";
import { engineError, mockCommands } from "@/lib/test/ipc";
import { chooseWithKeyboard, WALKTHROUGH_TIMEOUT_MS } from "@/lib/test/keyboard";
import { mockGridLayout } from "@/lib/test/layout";
import { renderRoutes } from "@/lib/test/router";
import { ACCESSION_ID, ORDER_ID, SUBJECT_ID, SUBJECT_VIEW, sessionWith } from "../testData";
import { OrdersPage } from "./OrdersPage";

const SCREEN = { code: "SYN-DS", name: "Synthetic drug screen", kind: "initial" } as const;
const CONFIRMATION = {
  code: "SYN-OPC",
  name: "Synthetic opiates confirmation",
  kind: "initial",
} as const;

const SUMMARY: OrderSummary = {
  orderId: ORDER_ID,
  subjectId: SUBJECT_ID,
  patientFamilyName: "Testpatient",
  patientGivenNames: "Jane",
  patientBirthDate: "1985-02-15",
  patientIdentifiers: [],
  placerOrderId: "PO-SYN-1000",
  clientName: "Synthetic Family Clinic",
  sampleBarcodes: ["C00000002", "C00000003"],
  accessions: [
    { accessionId: ACCESSION_ID, accessionNumber: "A26000005" },
    { accessionId: `${ACCESSION_ID.slice(0, -1)}2`, accessionNumber: "A26000006" },
  ],
  itemCount: 2,
  orderedTests: [SCREEN, CONFIRMATION],
  progress: null,
  status: "received",
  receivedAt: "2026-10-12T14:05:00Z",
  version: 1,
  revision: 1,
  openHoldCount: 1,
};

function summary(index: number): OrderSummary {
  const id = `00000000-0000-7000-8000-${String(index).padStart(12, "0")}`;
  return {
    ...SUMMARY,
    orderId: id,
    placerOrderId: `PO-SYN-${index}`,
    sampleBarcodes: [],
    accessions: [],
    openHoldCount: 0,
  };
}

function renderPage(listOrders: (args: unknown) => unknown, path = "/orders") {
  // The patient's name in the banner links to the patient for people who enter orders.
  mockCommands({
    list_orders: listOrders,
    get_subject: () => SUBJECT_VIEW,
    current_session: () => sessionWith(["enter_orders"]),
  });
  return renderRoutes([{ path: "/orders", element: <OrdersPage /> }], path);
}

describe("OrdersPage (REQ-ORD-001)", { timeout: WALKTHROUGH_TIMEOUT_MS }, () => {
  beforeEach(() => {
    mockGridLayout();
    // The orders were received on 12 Oct 2026; it is the 13th, in UTC.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-10-13T09:00:00Z") });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(["/orders", "/orders?filter=unknown"])(
    "opens %s with all orders, including accepted orders",
    async (path) => {
      const list = vi.fn(() => [{ ...SUMMARY, status: "accepted" }]);
      renderPage(list, path);
      expect(
        await screen.findByRole("gridcell", { name: "Accepted – specimens received" }),
      ).toBeTruthy();
      expect(screen.getByText("1 order shown")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Clear filter" })).toBeNull();
      expect(list).toHaveBeenCalledWith({
        input: {
          filter: "all",
          subjectId: null,
          limit: 200,
          beforeReceivedAt: null,
          beforeOrderId: null,
          search: null,
        },
      });
    },
  );

  it("shows an accepted order as a success badge and the whole Find text as a tooltip (#4705)", async () => {
    renderPage(vi.fn(() => [{ ...SUMMARY, status: "accepted" }]));
    const cell = await screen.findByRole("gridcell", { name: "Accepted – specimens received" });
    expect(cell.querySelector("[data-tone]")?.getAttribute("data-tone")).toBe("success");
    const find = screen.getByRole("searchbox");
    expect(find.getAttribute("placeholder")).toBe("Patient, barcode, accession, order no., client");
    expect(find.getAttribute("title")).toBe(find.getAttribute("placeholder"));
  });

  it("names each order by patient, order number, client and tests, and opens it with Enter", async () => {
    const list = vi.fn(() => [SUMMARY, { ...summary(2), placerOrderId: null }]);
    const { user, container } = renderPage(list);
    expect(screen.getByText("Loading orders…")).toBeTruthy();
    const grid = await screen.findByRole("grid", { name: "Orders" });
    const headers = within(grid)
      .getAllByRole("columnheader")
      .map((header) => header.textContent);
    // In the order of a laboratory's work, the status last (#4790); the receipt is the
    // order's, not a specimen's (#4748).
    expect(headers).toEqual([
      "Order received (UTC)",
      "Patient",
      "Client",
      "Tests",
      "Accession · container",
      "Holds",
      "Status",
    ]);
    const row = within(grid).getByText("PO-SYN-1000").closest("[role=row]");
    if (!(row instanceof HTMLElement)) throw new Error("no row");
    // The order number is under a short date and time; the full time is the tooltip.
    expect(within(row).getByText("yesterday 14:05").getAttribute("title")).toBe(
      "2026-10-12 14:05 UTC",
    );
    // The patient with the birth date under the name, and no separate columns for them.
    expect(within(row).getByText("Testpatient, Jane")).toBeTruthy();
    expect(within(row).getByText("1985-02-15")).toBeTruthy();
    expect(within(row).getByText("Synthetic Family Clinic")).toBeTruthy();
    expect(within(row).getByText("1 open")).toBeTruthy();
    // Each accession links, with its container under it.
    expect(within(row).getByRole("link", { name: "A26000005" })).toBeTruthy();
    expect(within(row).getByText("C00000002")).toBeTruthy();
    expect(within(row).getByText("C00000003")).toBeTruthy();
    expect(within(row).getByText("Received – not yet accepted")).toBeTruthy();
    // What is not there is a gray dash, never a sentence, and Holds is empty without a hold.
    expect(within(grid).queryByText("Not supplied")).toBeNull();
    expect(within(grid).queryByText("None received")).toBeNull();
    expect(within(grid).getByText("Not received yet").parentElement?.textContent).toContain("—");
    expect(within(grid).queryByText("0")).toBeNull();
    // Stable ID continuation reaches later orders even when timestamps tie.
    expect(list).toHaveBeenCalledWith({
      input: {
        filter: "all",
        subjectId: null,
        limit: 200,
        beforeReceivedAt: null,
        beforeOrderId: null,
        search: null,
      },
    });
    expect(screen.queryByText(/Showing the newest/)).toBeNull();
    expect(screen.getByText("2 orders shown")).toBeTruthy();
    await expectNoA11yViolations(container, { wholePage: true });

    await openRowWithEnter(user, /PO-SYN-1000$/);
    expect(await screen.findByText(`Navigated to /orders/${ORDER_ID}`)).toBeTruthy();
  });

  it("lists the ordered tests when a test count is hovered or its cell focused (#4747)", async () => {
    const single = { ...summary(2), itemCount: 1, orderedTests: [SCREEN] };
    const { user } = renderPage(() => [SUMMARY, single]);
    const cell = await screen.findByRole("gridcell", {
      name: "2 tests ordered: Synthetic drug screen (SYN-DS); Synthetic opiates confirmation (SYN-OPC)",
    });
    await user.hover(within(cell).getByText("2"));
    const tooltip = await screen.findByRole("tooltip");
    expect(within(tooltip).getByText("2 tests ordered")).toBeTruthy();
    expect(
      within(tooltip)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Synthetic drug screen (SYN-DS)", "Synthetic opiates confirmation (SYN-OPC)"]);
    await user.unhover(within(cell).getByText("2"));
    await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());

    const one = screen.getByRole("gridcell", {
      name: "1 test ordered: Synthetic drug screen (SYN-DS)",
    });
    act(() => one.focus());
    const focused = await screen.findByRole("tooltip");
    expect(within(focused).getByText("1 test ordered")).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
  });

  it("sorts orders by accession in both directions", async () => {
    const accession = (number: string) => [
      { accessionId: `id-${number}`, accessionNumber: number },
    ];
    const rows = [
      { ...summary(1), accessions: accession("A26000005") },
      { ...summary(2), accessions: accession("A26000001") },
      summary(3),
    ];
    const { user } = renderPage(() => rows);
    const grid = await screen.findByRole("grid", { name: "Orders" });
    const header = within(grid).getByRole("columnheader", { name: "Accession · container" });
    const placers = () =>
      within(grid)
        .getAllByText(/^PO-SYN-/)
        .map((cell) => cell.textContent);
    await user.click(header);
    expect(header.getAttribute("aria-sort")).toBe("ascending");
    expect(placers()).toEqual(["PO-SYN-3", "PO-SYN-2", "PO-SYN-1"]);
    await user.click(header);
    expect(header.getAttribute("aria-sort")).toBe("descending");
    expect(placers()).toEqual(["PO-SYN-1", "PO-SYN-2", "PO-SYN-3"]);
  });

  it("says where each order is, from what the list knows (#4960)", async () => {
    const waiting = { ...summary(2), status: "accepted" as const };
    const received = { ...summary(3), status: "rejected" as const };
    renderPage(() => [{ ...SUMMARY, status: "accepted" }, waiting, received]);
    const grid = await screen.findByRole("grid", { name: "Orders" });
    const badge = (text: string) => within(grid).getByText(text).closest("[data-tone]");
    expect(badge("Accepted – specimens received")?.getAttribute("data-tone")).toBe("success");
    expect(badge("Accepted – waiting for specimens")?.getAttribute("data-tone")).toBe("info");
    expect(badge("Rejected")?.getAttribute("data-tone")).toBe("danger");
  });

  it("says In testing and Reported from the engine's progress (#4960)", async () => {
    const accepted = { ...SUMMARY, status: "accepted" as const };
    renderPage(() => [
      { ...accepted, progress: "in_testing" as const },
      { ...summary(2), status: "accepted" as const, progress: "reported" as const },
    ]);
    const grid = await screen.findByRole("grid", { name: "Orders" });
    const badge = (text: string) => within(grid).getByText(text).closest("[data-tone]");
    expect(badge("In testing")?.getAttribute("data-tone")).toBe("info");
    expect(badge("Reported")?.getAttribute("data-tone")).toBe("success");
    expect(within(grid).queryByText("Accepted – specimens received")).toBeNull();
  });

  it("shows when the order came in as short as today, yesterday or a date (#4960)", async () => {
    const at = (receivedAt: string, index: number) => ({ ...summary(index), receivedAt });
    renderPage(() => [
      at("2026-10-13T08:30:00Z", 1),
      at("2026-10-12T23:59:00Z", 2),
      at("2026-09-19T21:49:00Z", 3),
      at("2025-12-31T10:00:00Z", 4),
    ]);
    const grid = await screen.findByRole("grid", { name: "Orders" });
    for (const text of ["today 08:30", "yesterday 23:59", "19 Sep 21:49", "31 Dec 2025 10:00"]) {
      expect(within(grid).getByText(text)).toBeTruthy();
    }
  });

  it("lists identical ordered tests once with their count (#4960)", async () => {
    const repeated = {
      ...summary(2),
      itemCount: 4,
      orderedTests: [
        SCREEN,
        { ...SCREEN, kind: "add_on" },
        CONFIRMATION,
        { ...SCREEN, kind: "add_on" },
      ],
    };
    const { user } = renderPage(() => [repeated]);
    const cell = await screen.findByRole("gridcell", {
      name: "4 tests ordered: Synthetic drug screen (SYN-DS) × 3 (1 initial, 2 add-on); Synthetic opiates confirmation (SYN-OPC)",
    });
    await user.hover(within(cell).getByText("4"));
    const tooltip = await screen.findByRole("tooltip");
    expect(within(tooltip).getByText("4 tests ordered")).toBeTruthy();
    expect(
      within(tooltip)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([
      "Synthetic drug screen (SYN-DS) × 31 initial, 2 add-on",
      "Synthetic opiates confirmation (SYN-OPC)",
    ]);
  });

  it("opens an accession from its link in the Accession column", async () => {
    const { user } = renderPage(() => [SUMMARY]);
    await user.click(await screen.findByRole("link", { name: "A26000005" }));
    expect(await screen.findByText(`Navigated to /accessions/${ACCESSION_ID}`)).toBeTruthy();
  });

  it("opens an order with a single click, passing the list for the breadcrumb and Previous and Next", async () => {
    const second = summary(2);
    const { user, router } = renderPage(() => [SUMMARY, second], "/orders?filter=all");
    // The patient is the identifier column, styled as a link but not a link of its own.
    expect(screen.queryByRole("link", { name: "Testpatient, Jane" })).toBeNull();
    await openRow(user, /PO-SYN-2$/);
    expect(await screen.findByText(`Navigated to /orders/${second.orderId}`)).toBeTruthy();
    expect(router.state.location.state).toEqual({
      recordSequence: {
        list: { label: "Orders", href: "/orders?filter=all" },
        ids: [ORDER_ID, second.orderId],
      },
    });
  });

  it("continues beyond a full page at equal timestamps without losing the last order", async () => {
    const firstPage = Array.from({ length: 200 }, (_, index) => summary(index + 1));
    const last = firstPage.at(-1);
    if (!last) throw new Error("Expected a full synthetic order page");
    const list = vi.fn((args: unknown) => {
      const input = (args as { input: { beforeOrderId: string | null } }).input;
      return input.beforeOrderId ? [summary(201)] : firstPage;
    });
    const { user } = renderPage(list);
    await screen.findByRole("grid", { name: "Orders" });
    expect(screen.getByText("200 orders shown · more available")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Load older orders" }));
    await vi.waitFor(() =>
      expect(list).toHaveBeenLastCalledWith({
        input: {
          filter: "all",
          subjectId: null,
          limit: 200,
          beforeReceivedAt: null,
          beforeOrderId: last.orderId,
          search: null,
        },
      }),
    );
    expect(await screen.findByText("201 orders shown")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Load older orders" })).toBeNull();
    expect(screen.getByRole("grid", { name: "Orders" }).getAttribute("aria-rowcount")).toBe("202");
  });

  it("refreshes on request and says when the list was read", async () => {
    const list = vi.fn(() => [SUMMARY]);
    const { user } = renderPage(list);
    await screen.findByRole("grid", { name: "Orders" });
    expect(screen.getByText(/^Updated /)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Refresh" }));
    await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2));
  });

  it("keeps the filter in the address and lists one patient's orders", async () => {
    const list = vi.fn(() => [SUMMARY]);
    const { user, router } = renderPage(list, `/orders?subjectId=${SUBJECT_ID}`);
    expect(await screen.findByRole("link", { name: "Patient, Test" })).toBeTruthy();
    const banner = screen.getByRole("region", { name: "Patient identity" });
    expect(within(banner).getByText("MRN-00001")).toBeTruthy();
    await chooseWithKeyboard(user, /Show orders$/, "Accepted");
    expect(router.state.location.search).toBe(`?subjectId=${SUBJECT_ID}&filter=accepted`);
    expect(list).toHaveBeenLastCalledWith({
      input: {
        filter: "accepted",
        subjectId: SUBJECT_ID,
        limit: 200,
        beforeReceivedAt: null,
        beforeOrderId: null,
        search: null,
      },
    });
    await user.click(screen.getByRole("button", { name: "Clear filter" }));
    expect(router.state.location.search).toBe(`?subjectId=${SUBJECT_ID}&filter=all`);
    await vi.waitFor(() =>
      expect(list).toHaveBeenLastCalledWith({
        input: {
          filter: "all",
          subjectId: SUBJECT_ID,
          limit: 200,
          beforeReceivedAt: null,
          beforeOrderId: null,
          search: null,
        },
      }),
    );
  });

  it("explains the first step when there are no orders and opens patient selection", async () => {
    const { user } = renderPage(() => []);
    expect(await screen.findByText("No orders yet")).toBeTruthy();
    expect(
      screen.getByText("Use New order to choose a patient and enter their order."),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "New order" }));
    expect(await screen.findByText("Navigated to /orders/new")).toBeTruthy();
  });

  it("offers a new order for the scoped patient and can return to all patients", async () => {
    const { user, router } = renderPage(() => [], `/orders?subjectId=${SUBJECT_ID}`);
    expect(await screen.findByText("No orders for this patient yet")).toBeTruthy();
    expect(screen.getByText("Use New order to enter an order for this patient.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Show orders for all patients" }));
    expect(router.state.location.search).toBe("");
    expect(await screen.findByText("No orders yet")).toBeTruthy();
  });

  it("starts a new order with the scoped patient", async () => {
    const { user } = renderPage(() => [], `/orders?subjectId=${SUBJECT_ID}`);
    await screen.findByText("No orders for this patient yet");
    await user.click(screen.getByRole("button", { name: "New order" }));
    expect(
      await screen.findByText(`Navigated to /orders/new?subjectId=${SUBJECT_ID}`),
    ).toBeTruthy();
  });

  it("says when no order needs a decision, without calling it a search, and shows all", async () => {
    const list = vi.fn(() => []);
    const { user, router } = renderPage(list, "/orders?filter=needs_decision");
    expect(await screen.findByText("No orders need a decision")).toBeTruthy();
    expect(screen.queryByText(/match/)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Show all orders" }));
    expect(router.state.location.search).toBe("?filter=all");
    expect(await screen.findByText("No orders yet")).toBeTruthy();
  });

  it("finds orders by the text in the address, says when none match and clears the search", async () => {
    const list = vi.fn((args: unknown) =>
      (args as { input: { search: string | null } }).input.search === "C00000002" ? [SUMMARY] : [],
    );
    const { user, router } = renderPage(list, "/orders?filter=accepted&q=Nobody");
    expect(await screen.findByText("No orders match 'Nobody'")).toBeTruthy();
    expect(list).toHaveBeenLastCalledWith({
      input: {
        filter: "accepted",
        subjectId: null,
        limit: 200,
        beforeReceivedAt: null,
        beforeOrderId: null,
        search: "Nobody",
      },
    });
    // The second Clear search is the empty list's; the first is the field's own.
    const clear = screen.getAllByRole("button", { name: "Clear search" }).at(-1);
    if (!clear) throw new Error("no Clear search");
    await user.click(clear);
    expect(router.state.location.search).toBe("?filter=accepted");
    // A scanner types the barcode and presses Enter, which applies it at once.
    const find = screen.getByRole("searchbox", { name: /Find orders by patient/ });
    await user.type(find, "C00000002{Enter}");
    expect(await screen.findByText("1 order shown")).toBeTruthy();
    expect(router.state.location.search).toBe("?filter=accepted&q=C00000002");
  });

  it("says who can help, without a retry, when the roles do not allow the list", async () => {
    renderPage(() => Promise.reject(engineError("forbidden", "You cannot view orders.")));
    expect(await screen.findByText("You cannot view orders.")).toBeTruthy();
    expect(screen.getByText(/A laboratory administrator can change roles/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Orders" })).toBeTruthy();
  });

  it("retries after another engine error", async () => {
    const list = vi
      .fn()
      .mockRejectedValueOnce(engineError("internal", "The orders could not be read."))
      .mockReturnValue([SUMMARY]);
    const { user } = renderPage(list);
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("grid", { name: "Orders" })).toBeTruthy();
  });
});
