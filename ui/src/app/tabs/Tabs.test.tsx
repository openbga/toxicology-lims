import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderApp } from "../frameTestData";

const CAPABILITIES = ["perform_analysis"];
const TABS_TIMEOUT_MS = 30_000;

const tabs = () => within(screen.getByRole("tablist", { name: "Open pages" })).getAllByRole("tab");
const tabNames = () => tabs().map((tab) => tab.textContent);
const shown = (name: string) => screen.findByRole("heading", { level: 1, name });

async function startOnAbout(strict = false) {
  const view = renderApp("/about", CAPABILITIES, {}, { strict });
  await shown("About this app");
  return view;
}

describe("Tabs in the application window (#4958)", () => {
  it("starts with one tab on the first page and shows how many are open", async () => {
    await startOnAbout();
    // The tab's title is set from the page heading a moment after the heading shows.
    await waitFor(() => expect(tabNames()).toEqual(["About this app"]));
    expect(tabs()[0]?.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("1 of 10 tabs")).toBeTruthy();
  });

  it("shows every tab's page when effects run twice, as in the development build", async () => {
    const { user } = await startOnAbout(true);
    await user.click(screen.getByRole("button", { name: "New tab" }));
    await shown("Work queues");
    await waitFor(() => expect(tabNames()).toEqual(["About this app", "Work queues"]));
    await user.click(tabs()[0] as HTMLElement);
    await shown("About this app");
  });

  it("opens a new tab on the work queues and keeps the first tab's page", async () => {
    const { user } = await startOnAbout();
    await user.click(screen.getByRole("button", { name: "New tab" }));
    await shown("Work queues");
    await waitFor(() => expect(tabNames()).toEqual(["About this app", "Work queues"]));
    expect(screen.queryByRole("heading", { level: 1, name: "About this app" })).toBeNull();
    expect(screen.getByText("2 of 10 tabs")).toBeTruthy();
    await user.click(tabs()[0] as HTMLElement);
    await shown("About this app");
  });

  it("opens a link in a new tab on Ctrl+click, and in the same tab on a normal click", async () => {
    const { user } = await startOnAbout();
    await user.keyboard("{Control>}");
    await user.click(screen.getByRole("link", { name: "Work queues" }));
    await user.keyboard("{/Control}");
    await shown("Work queues");
    await waitFor(() => expect(tabNames()).toEqual(["About this app", "Work queues"]));
    await user.click(tabs()[0] as HTMLElement);
    await shown("About this app");
    await user.click(screen.getByRole("link", { name: "Work queues" }));
    await waitFor(() => expect(tabNames()).toEqual(["Work queues", "Work queues"]));
  });

  it("offers Open in new tab on a right click on a link, in place of the browser menu", async () => {
    const { user } = await startOnAbout();
    await user.pointer({
      keys: "[MouseRight]",
      target: screen.getByRole("link", { name: "Work queues" }),
    });
    const menu = await screen.findByRole("menu", { name: "Link actions" });
    expect(within(menu).getAllByRole("menuitem")).toHaveLength(1);
    await user.click(within(menu).getByRole("menuitem", { name: "Open in new tab" }));
    await shown("Work queues");
    await waitFor(() => expect(tabNames()).toEqual(["About this app", "Work queues"]));
  });

  it("shows the tab menu on a right click on a tab and duplicates a tab", async () => {
    const { user } = await startOnAbout();
    await user.pointer({ keys: "[MouseRight]", target: tabs()[0] as HTMLElement });
    const menu = await screen.findByRole("menu", { name: "Tab actions" });
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual([
      "New tabCtrl+T",
      "Duplicate tab",
      "Move tab leftCtrl+Shift+Page Up",
      "Move tab rightCtrl+Shift+Page Down",
      "Close tabCtrl+W",
      "Close other tabs",
      "Close tabs to the right",
    ]);
    await user.click(within(menu).getByRole("menuitem", { name: "Duplicate tab" }));
    await waitFor(() => expect(tabNames()).toEqual(["About this app", "About this app"]));
  });

  it("closes the other tabs and the tabs to the right of the tab that was clicked", async () => {
    const { user } = await startOnAbout();
    for (let count = 0; count < 2; count += 1) {
      await user.click(screen.getByRole("button", { name: "New tab" }));
    }
    await waitFor(() => expect(tabs()).toHaveLength(3));
    await user.pointer({ keys: "[MouseRight]", target: tabs()[0] as HTMLElement });
    await user.click(await screen.findByRole("menuitem", { name: "Close tabs to the right" }));
    await waitFor(() => expect(tabNames()).toEqual(["About this app"]));
    await user.click(screen.getByRole("button", { name: "New tab" }));
    await waitFor(() => expect(tabs()).toHaveLength(2));
    await user.pointer({ keys: "[MouseRight]", target: tabs()[1] as HTMLElement });
    await user.click(await screen.findByRole("menuitem", { name: "Close other tabs" }));
    await waitFor(() => expect(tabNames()).toEqual(["Work queues"]));
  });

  it("works from the keyboard: Ctrl+T, Ctrl+Tab, Ctrl+Shift+Tab and Ctrl+W", async () => {
    const { user } = await startOnAbout();
    await user.keyboard("{Control>}t{/Control}");
    await shown("Work queues");
    expect(tabs()[1]?.getAttribute("aria-selected")).toBe("true");
    await user.keyboard("{Control>}{Tab}{/Control}");
    await shown("About this app");
    expect(tabs()[0]?.getAttribute("aria-selected")).toBe("true");
    await user.keyboard("{Control>}{Shift>}{Tab}{/Shift}{/Control}");
    await shown("Work queues");
    await user.keyboard("{Control>}w{/Control}");
    await waitFor(() => expect(tabNames()).toEqual(["About this app"]));
    await shown("About this app");
  });

  it("opens a new tab on the work queues when the last tab is closed", async () => {
    const { user } = await startOnAbout();
    await user.keyboard("{Control>}w{/Control}");
    await shown("Work queues");
    await waitFor(() => expect(tabNames()).toEqual(["Work queues"]));
  });

  it(
    "allows at most 10 tabs",
    async () => {
      const { user } = await startOnAbout();
      for (let count = 1; count < 10; count += 1) {
        await user.click(screen.getByRole("button", { name: "New tab" }));
      }
      await waitFor(() => expect(screen.getByText("10 of 10 tabs")).toBeTruthy());
      expect(screen.getByRole("button", { name: "New tab" }).hasAttribute("disabled")).toBe(true);
      await user.keyboard("{Control>}t{/Control}");
      expect(await screen.findByText("At most 10 tabs")).toBeTruthy();
      expect(tabs()).toHaveLength(10);
    },
    TABS_TIMEOUT_MS,
  );

  it("marks a tab with unsaved input and asks before closing it", async () => {
    const { user } = renderApp("/patients/register", CAPABILITIES);
    await shown("Register patient");
    await user.keyboard("Patient");
    expect(await screen.findByRole("img", { name: "Unsaved input" })).toBeTruthy();
    await user.keyboard("{Control>}w{/Control}");
    const dialog = await screen.findByRole("alertdialog", { name: "Close tab without saving?" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(tabNames()).toEqual(["Register patient"]);
    await user.keyboard("{Control>}w{/Control}");
    await user.click(await screen.findByRole("button", { name: "Close without saving" }));
    await shown("Work queues");
    await waitFor(() => expect(tabNames()).toEqual(["Work queues"]));
  });
});
