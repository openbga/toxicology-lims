import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderApp } from "../frameTestData";
import { TabPanel } from "./TabPanel";
import { type Tab, type TabRouter, withMoved } from "./tabsState";

const CAPABILITIES = ["perform_analysis"];
const BAR_TIMEOUT_MS = 30_000;

const tabs = () => within(screen.getByRole("tablist", { name: "Open pages" })).getAllByRole("tab");
const tabNames = () => tabs().map((tab) => tab.textContent);
const shown = (name: string) => screen.findByRole("heading", { level: 1, name });

/** Two tabs: About this app, then Work queues. */
async function startWithTwoTabs() {
  const view = renderApp("/about", CAPABILITIES);
  await shown("About this app");
  await view.user.click(screen.getByRole("button", { name: "New tab" }));
  await shown("Work queues");
  await waitFor(() => expect(tabNames()).toEqual(["About this app", "Work queues"]));
  return view;
}

function pointer(target: HTMLElement, type: string, x: number) {
  const event = new MouseEvent(type, { bubbles: true, button: 0, clientX: x });
  Object.defineProperties(event, { pointerId: { value: 1 }, isPrimary: { value: true } });
  fireEvent(target, event);
}

afterEach(() => vi.restoreAllMocks());

describe("withMoved (#5085)", () => {
  const state = {
    tabs: ["a", "b", "c"].map((id) => ({ id }) as Tab),
    activeId: "a",
  };
  const order = (next: typeof state) => next.tabs.map((tab) => tab.id).join("");

  it("moves a tab to a gap, counted in tabs before the gap, and keeps the shown tab", () => {
    expect(order(withMoved(state, "a", 3))).toBe("bca");
    expect(order(withMoved(state, "c", 0))).toBe("cab");
    expect(order(withMoved(state, "b", 0))).toBe("bac");
    expect(withMoved(state, "b", 1)).toBe(state);
    expect(withMoved(state, "b", 2)).toBe(state);
    expect(withMoved(state, "missing", 0)).toBe(state);
    expect(withMoved(state, "a", 3).activeId).toBe("a");
  });
});

function measureTabs() {
  tabs().forEach((tab, index) => {
    tab.getBoundingClientRect = () =>
      ({ left: index * 100, right: index * 100 + 100, width: 100 }) as DOMRect;
    tab.setPointerCapture = vi.fn();
  });
  return tabs() as [HTMLElement, HTMLElement];
}

describe("Moving tabs (#5085)", () => {
  it("drops the tab where the last move put it, even if the release comes at once", async () => {
    await startWithTwoTabs();
    const [first] = measureTabs();
    pointer(first, "pointerdown", 50);
    act(() => {
      pointer(first, "pointermove", 190);
      pointer(first, "pointerup", 190);
    });
    await waitFor(() => expect(tabNames()).toEqual(["Work queues", "About this app"]));
  });

  it("does not select the tab when Escape cancels a drag and the button is released", async () => {
    await startWithTwoTabs();
    const [first] = measureTabs();
    pointer(first, "pointerdown", 50);
    pointer(first, "pointermove", 190);
    fireEvent.keyDown(document, { key: "Escape" });
    pointer(first, "pointerup", 190);
    fireEvent.click(first);
    expect(tabs()[1]?.getAttribute("aria-selected")).toBe("true");
    expect(tabNames()).toEqual(["About this app", "Work queues"]);
    // The next plain click selects again.
    pointer(first, "pointerdown", 50);
    pointer(first, "pointerup", 50);
    fireEvent.click(first);
    expect(tabs()[0]?.getAttribute("aria-selected")).toBe("true");
  });

  it("offers Move tab left and right in the tab menu and announces the move", async () => {
    const { user } = await startWithTwoTabs();
    await user.pointer({ keys: "[MouseRight]", target: tabs()[0] as HTMLElement });
    const menu = await screen.findByRole("menu", { name: "Tab actions" });
    expect(within(menu).getByRole("menuitem", { name: /Move tab left/ })).toHaveProperty(
      "ariaDisabled",
      "true",
    );
    await user.click(within(menu).getByRole("menuitem", { name: /Move tab right/ }));
    await waitFor(() => expect(tabNames()).toEqual(["Work queues", "About this app"]));
    expect((await screen.findByText(/^Moved /)).textContent).toBe(
      "Moved About this app to position 2 of 2",
    );
    // About this app was not the tab shown, and still is not.
    expect(tabs()[0]?.getAttribute("aria-selected")).toBe("true");
  });

  it("selects a tab on a plain click and never selects text while dragging", async () => {
    const { user } = await startWithTwoTabs();
    await user.click(tabs()[0] as HTMLElement);
    await shown("About this app");
    const selecting = fireEvent.mouseDown(tabs()[1] as HTMLElement);
    expect(selecting).toBe(false);
  });

  it("moves the shown tab with Ctrl+Shift+Page Up and Page Down", async () => {
    const { user } = await startWithTwoTabs();
    await user.keyboard("{Control>}{Shift>}{PageUp}{/Shift}{/Control}");
    await waitFor(() => expect(tabNames()).toEqual(["Work queues", "About this app"]));
    await shown("Work queues");
    await user.keyboard("{Control>}{Shift>}{PageUp}{/Shift}{/Control}");
    expect(tabNames()).toEqual(["Work queues", "About this app"]);
    await user.keyboard("{Control>}{Shift>}{PageDown}{/Shift}{/Control}");
    await waitFor(() => expect(tabNames()).toEqual(["About this app", "Work queues"]));
  });

  it(
    "drags a tab with the pointer, slides the others aside, and cancels with Escape",
    async () => {
      await startWithTwoTabs();
      tabs().forEach((tab, index) => {
        tab.getBoundingClientRect = () =>
          ({ left: index * 100, right: index * 100 + 100, width: 100 }) as DOMRect;
        tab.setPointerCapture = vi.fn();
      });
      const [first, second] = tabs() as [HTMLElement, HTMLElement];
      pointer(first, "pointerdown", 50);
      pointer(first, "pointermove", 52);
      expect(first.hasAttribute("data-dragging")).toBe(false);
      pointer(first, "pointermove", 190);
      expect(first.hasAttribute("data-dragging")).toBe(true);
      // The tab follows the pointer, kept inside the bar; the other slides into its place.
      expect(first.style.transform).toBe("translateX(100px)");
      expect(second.style.transform).toBe("translateX(-100px)");
      pointer(first, "pointermove", 500);
      expect(first.style.transform).toBe("translateX(100px)");
      fireEvent.keyDown(document, { key: "Escape" });
      expect(second.style.transform).toBe("");
      expect(tabNames()).toEqual(["About this app", "Work queues"]);

      pointer(first, "pointerdown", 50);
      pointer(first, "pointermove", 190);
      pointer(first, "pointerup", 190);
      // The drag's click comes straight after the release and does not change the shown tab.
      fireEvent.click(first);
      await waitFor(() => expect(tabNames()).toEqual(["Work queues", "About this app"]));
      expect(second.style.transform).toBe("");
      expect(tabs()[0]?.getAttribute("aria-selected")).toBe("true");
    },
    BAR_TIMEOUT_MS,
  );
});

describe("Tab labels (#5085)", () => {
  it("names a new tab at once and reads later changes once per frame", async () => {
    const onTitle = vi.fn();
    const router = { dispose: vi.fn() } as unknown as TabRouter;
    render(
      <TabPanel id="tab-x" router={router} isActive onTitle={onTitle}>
        <h1>First</h1>
      </TabPanel>,
    );
    expect(onTitle).toHaveBeenCalledTimes(1);
    expect(onTitle).toHaveBeenLastCalledWith("tab-x", { title: "First", tip: "First" });
    const heading = screen.getByRole("heading");
    for (const text of ["Second", "Third", "Fourth"]) {
      heading.textContent = text;
      await Promise.resolve();
    }
    expect(onTitle).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(onTitle).toHaveBeenCalledTimes(2));
    expect(onTitle).toHaveBeenLastCalledWith("tab-x", { title: "Fourth", tip: "Fourth" });
  });
});

describe("Tab tooltips (#5085)", () => {
  it("shows the whole title on hover, and the list and record for a record page", async () => {
    const { user } = renderApp("/patients/register", CAPABILITIES);
    await shown("Register patient");
    await waitFor(() => expect(tabNames()).toEqual(["Register patient"]));
    await user.hover(tabs()[0] as HTMLElement);
    expect((await screen.findByRole("tooltip")).textContent).toBe("Patients – Register patient");
    await user.unhover(tabs()[0] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
  });
});
