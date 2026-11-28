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
  revision: 1,
};

function renderPage(capabilities: string[], commands = {}, path = "/setup/material") {
  mockCommands({
    current_session: () => sessionWith(capabilities),
    list_printers: () => [PRINTER, OLD_PRINTER],
    list_locations: () => [FRIDGE],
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
    ).toEqual(["Open", "Configure location", "View storage excursions"]);
    await user.click(within(menu).getByRole("menuitem", { name: "Open" }));
    const panel = await screen.findByRole("region", { name: "fridge-1" });
    expect(within(panel).getByText("2-8 C")).toBeTruthy();
    await user.type(screen.getByRole("searchbox", { name: "Find locations" }), "zzz");
    expect(await screen.findByText("No locations match 'zzz'")).toBeTruthy();
  });
});
