import { act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  type ChangeEntry,
  changeGroups,
  entryKey,
  groupEntries,
  markAllSeen,
  readSeen,
} from "@/features/whats-new/changelog";
import { expectNoA11yViolations } from "@/lib/test/a11y";
import { renderRoutes } from "@/lib/test/router";
import { HelpMenu, helpLabel } from "./HelpMenu";

const entries = groupEntries(changeGroups);
const byAge = [...entries].sort((a, b) => entryKey(a).localeCompare(entryKey(b)));
/** A synthetic entry older than every bundled one, to leave all of them unread. */
const BEFORE_ALL: ChangeEntry = {
  id: "2000-01-01-before",
  date: "2000-01-01",
  type: "added",
  impact: "low",
  title: "Before",
  summary: "Synthetic.",
};
let account = 0;
afterEach(() => localStorage.clear());

/** A fresh synthetic account per test; the in-memory fallback outlives `localStorage.clear()`. */
function newUser() {
  account += 1;
  return `00000000-0000-7000-8000-00000000c${String(account).padStart(3, "0")}`;
}

function renderMenu(userId: string, onPageHelp = vi.fn(), isPageHelpOpen = false) {
  return {
    onPageHelp,
    ...renderRoutes(
      [
        {
          path: "*",
          element: (
            <HelpMenu
              userId={userId}
              triggerRef={null}
              isPageHelpOpen={isPageHelpOpen}
              onPageHelp={onPageHelp}
            />
          ),
        },
      ],
      "/",
    ),
  };
}

describe("HelpMenu (#5051)", () => {
  it("names the number of new changes", () => {
    expect(helpLabel(0)).toBe("Help");
    expect(helpLabel(1)).toBe("Help: 1 new change");
    expect(helpLabel(3)).toBe("Help: 3 new changes");
  });

  it("shows no count on a first visit and records the current list as seen", async () => {
    const userId = newUser();
    renderMenu(userId);
    expect(screen.getByRole("button", { name: "Help" }).textContent).toBe("");
    await waitFor(() => expect(readSeen(userId)).toBe(byAge.map(entryKey).at(-1)));
  });

  it("counts changes newer than the mark on the icon and beside What's new, until the list is seen", async () => {
    const userId = newUser();
    markAllSeen(userId, byAge.slice(0, -3));
    const { container, user, router } = renderMenu(userId);
    const button = screen.getByRole("button", { name: helpLabel(3) });
    expect(button.textContent).toBe("3");
    // Keyboard focus shows the icon's name at once; hover waits for react-aria's delay.
    await user.tab();
    expect(document.activeElement).toBe(button);
    expect((await screen.findByRole("tooltip")).textContent).toBe("Help");
    await user.click(button);
    const menu = await screen.findByRole("menu");
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Page help", "What's new3 new"]);
    await expectNoA11yViolations(container, { wholePage: true });
    await user.click(within(menu).getByRole("menuitem", { name: /^What's new/ }));
    expect(router.state.location.pathname).toBe("/whats-new");
    act(() => markAllSeen(userId, entries));
    expect(screen.getByRole("button", { name: "Help" }).textContent).toBe("");
  });

  it("opens page help from its item", async () => {
    const { user, onPageHelp } = renderMenu(newUser());
    await user.click(screen.getByRole("button", { name: "Help" }));
    await user.click(await screen.findByRole("menuitem", { name: "Page help" }));
    expect(onPageHelp).toHaveBeenCalledOnce();
  });

  it("names the Page help item for what it does while help is open", async () => {
    const { user } = renderMenu(newUser(), vi.fn(), true);
    await user.click(screen.getByRole("button", { name: "Help" }));
    expect(await screen.findByRole("menuitem", { name: "Close page help" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: "Page help" })).toBeNull();
  });

  it("shows 99+ above 99 unread changes and keeps the number in its name", () => {
    const userId = newUser();
    markAllSeen(userId, [BEFORE_ALL]);
    renderMenu(userId);
    const button = screen.getByRole("button", { name: helpLabel(entries.length) });
    expect(button.textContent).toBe(entries.length > 99 ? "99+" : `${entries.length}`);
  });
});
