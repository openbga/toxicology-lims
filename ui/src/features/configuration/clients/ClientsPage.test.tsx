import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClientView } from "@/generated/ClientView";
import { expectNoA11yViolations } from "@/lib/test/a11y";
import { openRow, openRowWithEnter } from "@/lib/test/grid";
import { engineError, mockCommands } from "@/lib/test/ipc";
import { chooseWithKeyboard, WALKTHROUGH_TIMEOUT_MS } from "@/lib/test/keyboard";
import { mockGridLayout } from "@/lib/test/layout";
import { renderRoutes } from "@/lib/test/router";
import type { DestinationView } from "../destinations/contract";
import { MANAGER, sessionWith } from "../testConfiguration";
import { ClientPage } from "./ClientPage";
import { ClientsPage } from "./ClientsPage";

const NORTH: ClientView = {
  active: true,
  revision: 1,
  id: "00000000-0000-7000-8000-000000000601",
  code: "syn-clinic",
  name: "Synthetic Clinic",
  locations: [
    {
      active: true,
      revision: 1,
      id: "00000000-0000-7000-8000-000000000602",
      code: "north",
      name: "North Office",
    },
    {
      active: true,
      revision: 1,
      id: "00000000-0000-7000-8000-000000000603",
      code: "south",
      name: "South Office",
    },
  ],
};

const FAX: DestinationView = {
  destinationId: "00000000-0000-7000-8000-000000000c01",
  clientId: NORTH.id,
  clientLocationId: null,
  channel: "fax",
  address: "312-555-0100",
  label: "Main fax",
  verified: null,
  state: "unverified",
  retired: false,
  retireReason: null,
  replacesId: null,
  createdBy: { userId: "00000000-0000-7000-8000-000000000e08", displayName: "Test Configurer" },
  revision: 1,
  allowedActions: [],
};

const EAST: ClientView = {
  active: true,
  revision: 1,
  id: "00000000-0000-7000-8000-000000000611",
  code: "syn-east",
  name: "Synthetic East Practice",
  locations: [],
};

function renderPage(commands: Record<string, (args: unknown) => unknown> = {}, path = "") {
  mockCommands({
    current_session: () => sessionWith(MANAGER),
    list_clients: () => [NORTH, EAST],
    list_delivery_destinations: () => [],
    list_client_activity: () => [
      {
        clientId: NORTH.id,
        lastOrderAt: "2020-01-02T10:00:00Z",
        lastOrderRef: "ORD-1006",
        ordersLast30Days: 0,
        reportsReleased: 3,
      },
    ],
    ...commands,
  });
  return renderRoutes(
    [
      { path: "/configuration/clients", element: <ClientsPage /> },
      { path: "/configuration/clients/:clientId", element: <ClientPage /> },
    ],
    `/configuration/clients${path}`,
  );
}

describe("ClientsPage (REQ-ORD-001 references)", { timeout: WALKTHROUGH_TIMEOUT_MS }, () => {
  beforeEach(mockGridLayout);

  it("says so when the destinations or the latest orders could not be loaded", async () => {
    renderPage({
      list_delivery_destinations: () => Promise.reject(engineError("internal", "No destinations.")),
      list_client_activity: () => Promise.reject(engineError("internal", "No activity.")),
    });
    expect(await screen.findByText("Where reports go could not be loaded")).toBeTruthy();
    expect(await screen.findByText("The latest orders could not be loaded")).toBeTruthy();
  });

  it("lists clients with their count of locations", async () => {
    const { container } = renderPage();
    expect(await screen.findByRole("gridcell", { name: /Synthetic Clinic/ })).toBeTruthy();
    expect(screen.getByRole("gridcell", { name: /Synthetic East Practice/ })).toBeTruthy();
    expect(screen.getByRole("gridcell", { name: "2 · North Office, South Office" })).toBeTruthy();
    expect(screen.getByText("2 clients")).toBeTruthy();
    expect(screen.queryByText(/Select/)).toBeNull();
    await expectNoA11yViolations(container);
  });

  it("opens a client in a side panel by click or Enter, and from there its page", async () => {
    const { user, router } = renderPage();
    await openRow(user, /Synthetic Clinic/);
    const panel = await screen.findByRole("region", { name: "Synthetic Clinic" });
    expect(router.state.location.search).toBe(`?open=${NORTH.id}`);
    expect(within(panel).getByText("North Office · South Office")).toBeTruthy();
    await user.click(within(panel).getByRole("button", { name: "Next" }));
    expect(await screen.findByRole("region", { name: "Synthetic East Practice" })).toBeTruthy();
    await openRowWithEnter(user, /Synthetic Clinic/);
    await user.click(
      within(await screen.findByRole("region", { name: "Synthetic Clinic" })).getByRole("button", {
        name: "Open client page",
      }),
    );
    expect(await screen.findByRole("heading", { level: 1, name: "Synthetic Clinic" })).toBeTruthy();
    expect(router.state.location.pathname).toBe(`/configuration/clients/${NORTH.id}`);
  });

  it("shows availability and delivery state, filters by Show with counts and has a row menu", async () => {
    const blocked: DestinationView = { ...FAX, clientId: NORTH.id, state: "reported_wrong" };
    const { user } = renderPage({
      list_clients: () => [NORTH, { ...EAST, active: false }],
      list_delivery_destinations: () => [
        blocked,
        { ...blocked, destinationId: "b", state: "verified" },
        { ...blocked, destinationId: "c", state: "unverified" },
      ],
    });
    await screen.findByRole("gridcell", { name: /Synthetic Clinic/ });
    expect(screen.getByText("1 blocked")).toBeTruthy();
    expect(screen.getByText("1 verified")).toBeTruthy();
    expect(screen.getByText("1 not verified")).toBeTruthy();
    expect(screen.getByText("Retired")).toBeTruthy();
    expect(screen.getByText("2 Jan 2020")).toBeTruthy();
    expect(screen.getByText("Active (1) · Retired (1) · Destination blocked (1)")).toBeTruthy();
    await chooseWithKeyboard(user, /Show$/, "Destination blocked (1)");
    expect(await screen.findByText("1 of 2 clients")).toBeTruthy();
    expect(screen.queryByRole("gridcell", { name: /East Practice/ })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Actions for Synthetic Clinic" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "Open",
      "Correct client",
      "Add location",
      "Add destination",
    ]);
  });

  it("offers Add client only with manage_configuration", async () => {
    renderPage({ current_session: () => sessionWith([]) });
    await screen.findByRole("gridcell", { name: /Synthetic Clinic/ });
    expect(screen.queryByRole("button", { name: "Add client" })).toBeNull();
  });

  it("finds clients by code or name, and says when none match", async () => {
    const { user, router } = renderPage();
    await screen.findByRole("gridcell", { name: /Synthetic Clinic/ });
    const find = screen.getByRole("searchbox", { name: "Find clients" });
    await user.type(find, "east{Enter}");
    expect(await screen.findByText("1 of 2 clients")).toBeTruthy();
    expect(router.state.location.search).toBe("?q=east");
    await user.type(find, "x{Enter}");
    expect(await screen.findByText("No clients match 'eastx'")).toBeTruthy();
  });

  it("adds a client, then opens its page", async () => {
    const added: ClientView = {
      active: true,
      revision: 1,
      id: "00000000-0000-7000-8000-000000000621",
      code: "syn-west",
      name: "Synthetic West",
      locations: [],
    };
    const create = vi.fn(() => added.id);
    const list = vi.fn(() => [NORTH, EAST]);
    const { user, router } = renderPage({ create_client: create, list_clients: list });
    await screen.findByRole("gridcell", { name: /Synthetic Clinic/ });
    list.mockReturnValue([NORTH, EAST, added]);
    await user.click(screen.getByRole("button", { name: "Add client" }));
    const dialog = await screen.findByRole("dialog", { name: "Add client" });
    await user.type(within(dialog).getByRole("textbox", { name: /^Code/ }), " syn-west ");
    await user.type(within(dialog).getByRole("textbox", { name: /^Name/ }), "Synthetic West");
    await user.click(within(dialog).getByRole("button", { name: "Add client" }));
    expect(await screen.findByText("Client Synthetic West added")).toBeTruthy();
    expect(create).toHaveBeenCalledWith({ input: { code: "syn-west", name: "Synthetic West" } });
    expect(await screen.findByRole("heading", { level: 1, name: "Synthetic West" })).toBeTruthy();
    expect(router.state.location.pathname).toBe(`/configuration/clients/${added.id}`);
  });

  it("refuses a client Code with other characters and names them (#5230)", async () => {
    const create = vi.fn(() => "id");
    const { user } = renderPage({ create_client: create, list_clients: () => [NORTH] });
    await screen.findByRole("gridcell", { name: /Synthetic Clinic/ });
    await user.click(screen.getByRole("button", { name: "Add client" }));
    const dialog = await screen.findByRole("dialog", { name: "Add client" });
    await user.type(within(dialog).getByRole("textbox", { name: /^Code/ }), "bad code!");
    await user.type(within(dialog).getByRole("textbox", { name: /^Name/ }), "QA client x");
    await user.click(within(dialog).getByRole("button", { name: "Add client" }));
    expect(
      await within(dialog).findByText(
        "Use letters, digits, dot, underscore or hyphen: a space and '!' are not allowed.",
      ),
    ).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  });

  it("shows the empty state with the first action", async () => {
    renderPage({ list_clients: () => [] });
    expect(screen.getByRole("heading", { level: 1, name: "Clients" })).toBeTruthy();
    expect(screen.getByText("Loading clients…")).toBeTruthy();
    expect(await screen.findByText("No clients yet")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Add client" })).toHaveLength(2);
  });

  it("shows the engine's error, and who can help when it refuses", async () => {
    renderPage({
      list_clients: () => Promise.reject(engineError("forbidden", "You cannot see clients.")),
    });
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("You cannot see clients.");
    expect(alert.textContent).toContain("A laboratory administrator can change roles.");
  });
});
