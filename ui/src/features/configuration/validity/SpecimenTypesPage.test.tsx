import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { expectNoA11yViolations } from "@/lib/test/a11y";
import { openRow, openRowActions, openRowWithEnter } from "@/lib/test/grid";
import { engineError, mockCommands } from "@/lib/test/ipc";
import { mockGridLayout } from "@/lib/test/layout";
import { renderRoutes } from "@/lib/test/router";
import { APPROVER, MANAGER, sessionWith, URINE } from "../testConfiguration";
import { SpecimenTypesPage } from "./SpecimenTypesPage";

const ORAL_FLUID = {
  id: "00000000-0000-7000-8000-000000000a02",
  code: "oral",
  name: "Oral fluid",
  versionInEffect: null,
  draftVersion: 1,
  active: true,
  revision: 1,
  methodsUsing: 0,
  testsUsing: 0,
};

function renderPage(
  commands: Record<string, (args: unknown) => unknown> = {},
  capabilities = MANAGER,
  path = "/configuration/specimen-types",
) {
  mockCommands({
    current_session: () => sessionWith(capabilities),
    list_specimen_types: () => [URINE, ORAL_FLUID],
    ...commands,
  });
  return renderRoutes(
    [{ path: "/configuration/specimen-types", element: <SpecimenTypesPage /> }],
    path,
  );
}

describe("SpecimenTypesPage (REQ-SPC-008)", () => {
  beforeEach(mockGridLayout);

  it("lists specimen types with their validity policy's state as a badge", async () => {
    const { container } = renderPage({
      list_specimen_types: () => [
        { ...URINE, versionInEffect: 1 },
        ORAL_FLUID,
        {
          ...URINE,
          id: "00000000-0000-7000-8000-000000000a04",
          code: "blood",
          name: "Whole blood",
        },
      ],
    });
    expect(await screen.findByRole("heading", { level: 1, name: "Specimen types" })).toBeTruthy();
    const tone = (text: string) =>
      screen.getByText(text).closest("[data-tone]")?.getAttribute("data-tone");
    expect(await screen.findByText("v1 in effect")).toBeTruthy();
    expect(tone("v1 in effect")).toBe("success");
    expect(tone("v1 awaiting approval")).toBe("warning");
    expect(tone("No validity policy")).toBe("warning");
    await expectNoA11yViolations(container, { wholePage: true });
  });

  it("filters by policy state with counts", async () => {
    renderPage(
      {
        list_specimen_types: () => [
          { ...URINE, versionInEffect: 1 },
          ORAL_FLUID,
          { ...ORAL_FLUID, id: "00000000-0000-7000-8000-000000000a05", code: "serum" },
        ],
      },
      MANAGER,
      "/configuration/specimen-types?policy=awaiting-approval",
    );
    expect(await screen.findByRole("gridcell", { name: "oral" })).toBeTruthy();
    expect(screen.getByRole("gridcell", { name: "serum" })).toBeTruthy();
    expect(screen.queryByRole("gridcell", { name: "urine" })).toBeNull();
    expect(
      screen.getByRole("button", { name: /Awaiting approval \(2\) Validity policy/ }),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Clear filters" })).toBeTruthy();
  });

  it("offers the row menu by permission", async () => {
    const manager = renderPage({}, [...MANAGER, "view_audit"]);
    const menu = await openRowActions(manager.user, "urine");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Open", "New draft version", "Correct specimen type", "View in audit trail"]);
    manager.unmount();
    const approver = renderPage({}, [...APPROVER, "view_audit"]);
    const draftMenu = await openRowActions(approver.user, "oral");
    expect(
      within(draftMenu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Open", "View in audit trail"]);
  });

  it("starts a new draft from the row menu", async () => {
    const { user } = renderPage();
    const menu = await openRowActions(user, "urine");
    await user.click(within(menu).getByRole("menuitem", { name: "New draft version" }));
    expect(
      await screen.findByText(`Navigated to /configuration/specimen-types/${URINE.id}?draft=new`),
    ).toBeTruthy();
  });

  it("opens a specimen type's page by click and by Enter", async () => {
    const first = renderPage();
    await openRow(first.user, "Urine");
    expect(
      await screen.findByText(`Navigated to /configuration/specimen-types/${URINE.id}`),
    ).toBeTruthy();
    first.unmount();
    const { user } = renderPage();
    await openRowWithEnter(user, "oral");
    expect(
      await screen.findByText(`Navigated to /configuration/specimen-types/${ORAL_FLUID.id}`),
    ).toBeTruthy();
  });

  it("adds a specimen type and opens its page", async () => {
    const create = vi.fn(() => "00000000-0000-7000-8000-000000000a03");
    const { user } = renderPage({ create_specimen_type: create });
    await user.click(await screen.findByRole("button", { name: "Add specimen type" }));
    const dialog = await screen.findByRole("dialog", { name: "Add specimen type" });
    await user.type(within(dialog).getByRole("textbox", { name: /^Code/ }), "hair");
    await user.type(within(dialog).getByRole("textbox", { name: /^Name/ }), "Hair");
    await user.click(within(dialog).getByRole("button", { name: "Add specimen type" }));
    expect(
      await screen.findByText(
        "Navigated to /configuration/specimen-types/00000000-0000-7000-8000-000000000a03",
      ),
    ).toBeTruthy();
    expect(create).toHaveBeenCalledWith({ input: { code: "hair", name: "Hair" } });
  });

  it("offers an approver no Add", async () => {
    renderPage({}, APPROVER);
    expect(await screen.findByRole("gridcell", { name: "urine" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add specimen type" })).toBeNull();
  });

  it("shows the empty, no-results and error states", async () => {
    const empty = renderPage({ list_specimen_types: () => [] }, APPROVER);
    expect(screen.getByText("Loading specimen types…")).toBeTruthy();
    expect(await screen.findByText("No specimen types yet")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Add specimen type" })).toBeNull();
    empty.unmount();
    const found = renderPage({}, MANAGER, "/configuration/specimen-types?q=blood");
    expect(await screen.findByText("No specimen types match 'blood'")).toBeTruthy();
    found.unmount();
    renderPage({
      list_specimen_types: () => Promise.reject(engineError("internal", "Synthetic failure.")),
    });
    expect((await screen.findByRole("alert")).textContent).toContain(
      "The specimen types could not be loaded",
    );
  });

  it("shows Used by and Availability, hides retired types until asked, and corrects one (#5003)", async () => {
    const correct = vi.fn(() => ({ ...URINE, name: "Urine corrected", revision: 2 }));
    const retired = {
      ...ORAL_FLUID,
      active: false,
      id: "00000000-0000-7000-8000-000000000a06",
      code: "old-oral",
      name: "Old oral fluid",
    };
    const { user } = renderPage({
      list_specimen_types: () => [
        { ...URINE, methodsUsing: 2, testsUsing: 1 },
        ORAL_FLUID,
        retired,
      ],
      specimen_type_usage: () => ({ codeInUse: true, methods: [], tests: [] }),
      update_specimen_type: correct,
    });
    expect(await screen.findByText("2 methods, 1 test")).toBeTruthy();
    expect(screen.getByText("Not used")).toBeTruthy();
    expect(screen.queryByText("Old oral fluid")).toBeNull();
    await user.click(screen.getByRole("button", { name: /More filters/ }));
    await user.click(await screen.findByRole("checkbox", { name: "Show retired" }));
    expect(await screen.findByText("Old oral fluid")).toBeTruthy();
    expect(screen.getByText("Retired")).toBeTruthy();
    const menu = await openRowActions(user, "urine");
    await user.click(within(menu).getByRole("menuitem", { name: "Correct specimen type" }));
    const name = await screen.findByRole("textbox", { name: "Name" });
    await user.clear(name);
    await user.type(name, "Urine corrected");
    await user.type(screen.getByRole("textbox", { name: "Reason" }), "Synthetic typo");
    await user.click(screen.getByRole("button", { name: "Save correction" }));
    expect(correct).toHaveBeenCalledWith({
      input: expect.objectContaining({
        specimenTypeId: URINE.id,
        expectedRevision: 1,
        code: "urine",
        name: "Urine corrected",
        active: true,
        reason: "Synthetic typo",
      }),
    });
  });
});
