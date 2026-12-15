import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LabelPrinterView } from "@/generated/LabelPrinterView";
import type { StorageLocationView } from "@/generated/StorageLocationView";
import { openRow, openRowActions } from "@/lib/test/grid";
import { mockCommands } from "@/lib/test/ipc";
import { mockGridLayout } from "@/lib/test/layout";
import { renderRoutes } from "@/lib/test/router";
import { sessionWith } from "../testData";
import { MaterialConfigurationPage } from "./MaterialConfigurationPage";

const PRINTER: LabelPrinterView = {
  printerId: "00000000-0000-7000-8000-000000000b01",
  code: "bench",
  name: "Synthetic bench printer",
  transport: "tcp",
  ipAddress: "192.168.1.20",
  port: 9100,
  queue: null,
  active: true,
  revision: 2,
};
const OLD_PRINTER: LabelPrinterView = {
  ...PRINTER,
  printerId: "00000000-0000-7000-8000-000000000b02",
  code: "old",
  name: "Synthetic old printer",
  active: false,
};
const FRIDGE: StorageLocationView = {
  locationId: "00000000-0000-7000-8000-000000000c01",
  code: "fridge-1",
  name: "Synthetic fridge",
  storageCondition: "2-8 C",
  active: true,
  parentId: null,
  locationType: null,
  usesParentRange: false,
  lowestCelsius: null,
  highestCelsius: null,
  effectiveLowestCelsius: null,
  effectiveHighestCelsius: null,
  capacity: null,
  revision: 1,
};

function renderPage(capabilities: string[], commands = {}, path = "/setup/material") {
  mockCommands({
    current_session: () => sessionWith(capabilities),
    list_printers: () => [PRINTER, OLD_PRINTER],
    list_locations: () => [FRIDGE],
    list_printer_activity: () => [],
    list_location_activity: () => [],
    ...commands,
  });
  return renderRoutes(
    [
      { path: "/setup/material", element: <MaterialConfigurationPage /> },
      { path: "/audit", element: <p>audit page</p> },
      { path: "/specimens/storage", element: <p>excursions page</p> },
    ],
    path,
  );
}

describe("Printers and storage", () => {
  beforeEach(mockGridLayout);

  it("completes empty printer setup using an explicit local destination", async () => {
    const save = vi.fn(() => ({}));
    const { user } = renderPage(["manage_configuration"], {
      list_printers: () => [],
      configure_printer: save,
    });
    expect(await screen.findByText("No label printers yet")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Storage excursions" })).toBeNull();
    const [add] = await screen.findAllByRole("button", { name: "Add label printer" });
    if (!add) throw new Error("no Add label printer button");
    await user.click(add);
    await user.type(screen.getByRole("textbox", { name: "Code" }), "bench");
    await user.type(screen.getByRole("textbox", { name: "Name" }), "Synthetic bench printer");
    await user.type(screen.getByRole("textbox", { name: "Printer IP address" }), "192.168.1.20");
    await user.click(screen.getByRole("button", { name: "Save printer" }));
    expect(await screen.findByText("Label printer saved")).toBeTruthy();
    expect(save).toHaveBeenCalledWith({
      input: {
        code: "bench",
        name: "Synthetic bench printer",
        transport: "tcp",
        ipAddress: "192.168.1.20",
        port: 9100,
        active: true,
      },
    });
  });

  it("names the wrong character of a printer Code before saving, with no Support reference (#5231)", async () => {
    const save = vi.fn(() => ({}));
    const { user } = renderPage(["manage_configuration"], {
      list_printers: () => [],
      configure_printer: save,
    });
    const [add] = await screen.findAllByRole("button", { name: "Add label printer" });
    if (!add) throw new Error("no Add label printer button");
    await user.click(add);
    await user.type(screen.getByRole("textbox", { name: "Code" }), "Zebra-1");
    await user.type(screen.getByRole("textbox", { name: "Name" }), "Front desk Zebra");
    await user.type(screen.getByRole("textbox", { name: "Printer IP address" }), "10.0.0.5");
    await user.click(screen.getByRole("button", { name: "Save printer" }));
    expect(await screen.findByText("Use lowercase letters only: Z is uppercase.")).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
    expect(screen.queryByText("Not recorded")).toBeNull();
    expect(screen.queryByText(/Support reference/)).toBeNull();
  });

  it("keeps configuration actions unavailable to receiving staff", async () => {
    renderPage(["accession"], { list_locations: () => [] }, "/setup/material?tab=locations");
    expect(await screen.findByText("No storage locations yet")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add storage location" })).toBeNull();
    expect(screen.getByRole("link", { name: "Storage excursions" })).toBeTruthy();
  });

  it("lists printers with an availability badge and hides retired ones until shown", async () => {
    const { user } = renderPage(["manage_configuration"]);
    expect(await screen.findByRole("gridcell", { name: "bench" })).toBeTruthy();
    expect(screen.queryByRole("gridcell", { name: "old" })).toBeNull();
    expect(screen.getByText("Active").closest("[data-tone]")?.getAttribute("data-tone")).toBe(
      "success",
    );
    expect(screen.getByRole("button", { name: /Refresh/ })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "More filters" }));
    await user.click(screen.getByRole("checkbox", { name: "Show retired" }));
    expect(await screen.findByRole("gridcell", { name: "old" })).toBeTruthy();
    expect(screen.getByText("Retired")).toBeTruthy();
  });

  it("opens a side panel for a user who cannot configure, without an edit action", async () => {
    const { user } = renderPage(["accession"]);
    await openRow(user, "bench");
    const panel = await screen.findByRole("region", { name: "bench" });
    expect(within(panel).getByText("192.168.1.20:9100")).toBeTruthy();
    expect(within(panel).queryByRole("button", { name: "Configure printer" })).toBeNull();
    expect(within(panel).queryByRole("link", { name: "View in audit trail" })).toBeNull();
  });

  it("configures a printer from the panel and from the row menu, and links to its audit trail", async () => {
    const { user } = renderPage(["manage_configuration", "view_audit"]);
    const menu = await openRowActions(user, "bench");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Open", "Configure printer", "View in audit trail"]);
    await user.click(within(menu).getByRole("menuitem", { name: "Configure printer" }));
    expect(await screen.findByRole("dialog", { name: "Configure printer bench" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    const panel = await screen.findByRole("region", { name: "bench" });
    await user.click(within(panel).getByRole("link", { name: "View in audit trail" }));
    expect(await screen.findByText("audit page")).toBeTruthy();
  });

  it("lists storage locations with their own panel, excursions link and Find", async () => {
    const { user } = renderPage(
      ["manage_configuration", "manage_quality"],
      {},
      "/setup/material?tab=locations",
    );
    expect(await screen.findByRole("gridcell", { name: "fridge-1" })).toBeTruthy();
    const menu = await openRowActions(user, "fridge-1");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Open", "View containers here", "View storage excursions", "Configure location"]);
    await user.click(within(menu).getByRole("menuitem", { name: "Open" }));
    const panel = await screen.findByRole("region", { name: "fridge-1" });
    expect(within(panel).getByText("2-8 C")).toBeTruthy();
    await user.type(screen.getByRole("searchbox", { name: "Find locations" }), "zzz");
    expect(await screen.findByText("No locations match 'zzz'")).toBeTruthy();
  });

  it("says what is wrong with a storage location Code when it is left, and names Retired (#5111, #5112)", async () => {
    const save = vi.fn(() => ({}));
    const { user } = renderPage(
      ["manage_configuration"],
      { list_locations: () => [], configure_location: save },
      "/setup/material?tab=locations",
    );
    const [add] = await screen.findAllByRole("button", { name: "Add storage location" });
    if (!add) throw new Error("no Add storage location button");
    await user.click(add);
    const code = screen.getByRole("textbox", { name: "Code" });
    for (const [value, message] of [
      ["Fridge-1", "Use lowercase letters only: F is uppercase."],
      ["fridge 1", "Spaces are not allowed; use a dash or underscore."],
      ["fridge@1", "Character @ is not allowed."],
      ["a".repeat(70), "Use at most 64 characters (now 70)."],
    ] as const) {
      await user.clear(code);
      await user.type(code, value);
      await user.tab();
      expect(await screen.findByText(message)).toBeTruthy();
    }
    await user.clear(code);
    await user.type(code, "fridge-1");
    await user.tab();
    expect(screen.queryByText(/lowercase letters only|not allowed|at most 64/)).toBeNull();
    await user.click(screen.getByRole("button", { name: /^Active/ }));
    expect(await screen.findByRole("option", { name: "Retired" })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Inactive" })).toBeNull();
    expect(
      screen.getByText(
        /Retired locations remain in material history and are not offered for moves or excursions\./,
      ),
    ).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
  });

  it("shows a printer's last print, today's failures and recent jobs, and sends a test label (#5020)", async () => {
    const sendTest = vi.fn(() => ({ outcome: "handed_off", errorCode: null }));
    const { user } = renderPage(["manage_configuration", "accession"], {
      list_printer_activity: () => [
        {
          printerId: PRINTER.printerId,
          lastPrintAt: "2026-10-12T09:30:00Z",
          lastPrintOutcome: "failed",
          lastPrintError: "connect_timeout",
          lastHandedOffAt: null,
          failedToday: 2,
        },
      ],
      list_printer_jobs: () => [
        {
          jobId: "00000000-0000-7000-8000-000000000e01",
          kind: "reprint",
          requestedAt: "2026-10-12T09:30:00Z",
          outcome: "failed",
          errorCode: "connection_refused",
          labelCode: "C00000002",
        },
      ],
      print_test_label: sendTest,
    });
    expect(await screen.findByRole("columnheader", { name: /Last print/ })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: /Failed today/ })).toBeTruthy();
    const failed = (await screen.findAllByText("2")).find((node) => node.closest("[data-tone]"));
    expect(failed?.closest("[data-tone]")?.getAttribute("data-tone")).toBe("warning");
    await openRow(user, "bench");
    expect(await screen.findByText("Failed – Printer did not answer")).toBeTruthy();
    expect(screen.getByText("Never")).toBeTruthy();
    // The list's Last print column has the time inside its badge; the failed job has its own.
    expect(screen.getByText(/^Failed · /)).toBeTruthy();
    expect(await screen.findByText("Failed")).toBeTruthy();
    expect(screen.getByText(/Reprint C00000002/)).toBeTruthy();
    expect(screen.getByText(/connection_refused/)).toBeTruthy();
    expect(screen.getByText("A handed-off job does not prove a label printed.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Print test label" }));
    expect(sendTest).toHaveBeenCalledWith({ input: { printerId: PRINTER.printerId } });
    expect(await screen.findByText("Test label sent to bench")).toBeTruthy();
  });

  it("shows a location's containers and open excursions, and lists them in its panel (#5020)", async () => {
    const { user } = renderPage(
      ["accession"],
      {
        list_location_activity: () => [
          { locationId: FRIDGE.locationId, containersHere: 3, openExcursions: 1 },
        ],
        list_location_containers: () => [
          {
            containerId: "00000000-0000-7000-8000-000000000f01",
            labelCode: "C00000007",
            accessionNumber: "A26000007",
            movedAt: "2026-10-12T09:30:00Z",
          },
        ],
        list_location_excursions: () => [
          {
            excursionId: "00000000-0000-7000-8000-000000000f02",
            observedFrom: "2026-10-12T07:00:00Z",
            observedTo: null,
            description: "Synthetic temperature alarm",
          },
        ],
      },
      "/setup/material?tab=locations",
    );
    expect(
      await screen.findByRole("columnheader", { name: /Containers \(used of capacity\)/ }),
    ).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: /Open excursions/ })).toBeTruthy();
    await openRow(user, "fridge-1");
    expect(await screen.findByText("C00000007")).toBeTruthy();
    expect(screen.getByText("Containers here (3)")).toBeTruthy();
    expect(screen.getByText(/Synthetic temperature alarm/)).toBeTruthy();
    expect(screen.getByText("+2 more")).toBeTruthy();
  });

  it("lists locations as a tree with type, range and used of capacity (#5234)", async () => {
    const room: StorageLocationView = {
      ...FRIDGE,
      locationId: "00000000-0000-7000-8000-000000000c10",
      code: "lab-main",
      name: "Synthetic room",
      locationType: "room",
    };
    const fridge: StorageLocationView = {
      ...FRIDGE,
      parentId: room.locationId,
      locationType: "refrigerator",
      lowestCelsius: "2",
      highestCelsius: "8",
      effectiveLowestCelsius: "2",
      effectiveHighestCelsius: "8",
      capacity: 3,
    };
    const shelf: StorageLocationView = {
      ...FRIDGE,
      locationId: "00000000-0000-7000-8000-000000000c11",
      code: "fridge-1.shelf-a",
      name: "Synthetic shelf",
      parentId: fridge.locationId,
      locationType: "shelf",
      usesParentRange: true,
      effectiveLowestCelsius: "2",
      effectiveHighestCelsius: "8",
    };
    const { user } = renderPage(
      ["manage_configuration"],
      {
        list_locations: () => [fridge, room, shelf],
        list_location_activity: () => [
          { locationId: fridge.locationId, containersHere: 1, openExcursions: 0 },
          { locationId: shelf.locationId, containersHere: 2, openExcursions: 0 },
        ],
      },
      "/setup/material?tab=locations",
    );
    await screen.findByRole("gridcell", { name: "fridge-1.shelf-a" });
    expect(screen.getAllByText("2 to 8 °C")).toHaveLength(2);
    expect(screen.getByText("Refrigerator")).toBeTruthy();
    expect(screen.getByText("3 of 3")).toBeTruthy();
    expect(screen.getByText("Full")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Collapse fridge-1" }));
    expect(screen.queryByRole("gridcell", { name: "fridge-1.shelf-a" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Expand fridge-1" }));
    expect(screen.getByRole("gridcell", { name: "fridge-1.shelf-a" })).toBeTruthy();
  });
});
