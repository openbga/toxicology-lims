import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TEST_SESSION } from "@/features/auth/testSession";
import { expectNoA11yViolations } from "@/lib/test/a11y";
import { mockCommands } from "@/lib/test/ipc";
import { renderRoutes } from "@/lib/test/router";
import { type ChangeGroup, readSeen } from "./changelog";
import { WhatsNewPage } from "./WhatsNewPage";

/** Synthetic entries in the generator's order: unreleased first, then by impact. */
const GROUPS: ChangeGroup[] = [
  {
    release: null,
    from: "2026-11-17",
    to: "2026-11-17",
    impacts: [
      {
        impact: "medium",
        entries: [
          {
            id: "2026-11-17-queue-filter",
            date: "2026-11-17",
            type: "changed",
            impact: "medium",
            title: "Filter work queues by area",
            area: "Work queues",
            link: "/work-queues",
            pr: 9001,
            summary: "Choose an **Area** to see only its queues.",
          },
        ],
      },
    ],
  },
  {
    release: "0.2.0",
    from: "2026-11-01",
    to: "2026-11-03",
    impacts: [
      {
        impact: "high",
        entries: [
          {
            id: "2026-11-03-run-export",
            date: "2026-11-03",
            type: "added",
            impact: "high",
            title: "Export a run as a file",
            summary: "Runs can be exported.\n\nThe file opens in a spreadsheet.",
            notes: "Migration `0042` adds a column.",
          },
        ],
      },
      {
        impact: "low",
        entries: [
          {
            id: "2026-11-01-label-fix",
            date: "2026-11-01",
            type: "fixed",
            impact: "low",
            title: "Keep the label printer choice",
            summary: "The printer stays chosen.",
          },
        ],
      },
    ],
  },
];

const STORAGE_KEY = `vibe-tox.whats-new-seen-v1.${TEST_SESSION.userId}`;

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

function renderPage(groups: readonly ChangeGroup[] = GROUPS, path = "/") {
  mockCommands({ current_session: () => TEST_SESSION });
  return renderRoutes([{ path: "/", element: <WhatsNewPage groups={groups} /> }], path);
}

describe("WhatsNewPage", () => {
  it("shows each change as a card with its impact, release and date, the first one featured", async () => {
    const { container } = renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "What's new" })).toBeTruthy();
    const titles = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(titles).toEqual([
      "Filter work queues by area",
      "Export a run as a file",
      "Keep the label printer choice",
    ]);
    const cards = screen.getAllByRole("listitem");
    expect(cards[0]?.getAttribute("data-featured")).toBe("true");
    expect(cards[1]?.getAttribute("data-featured")).toBeNull();
    const item = cards[1] as HTMLElement;
    expect(within(item).getByText("High impact")).toBeTruthy();
    expect(within(item).getByText("Version 0.2.0")).toBeTruthy();
    expect(within(item).getByText("Added")).toBeTruthy();
    expect(within(item).getByText("2026-11-03")).toBeTruthy();
    expect(within(item).getByText("The file opens in a spreadsheet.")).toBeTruthy();
    expect(within(cards[0] as HTMLElement).getByText("Unreleased")).toBeTruthy();
    await expectNoA11yViolations(container);
  });

  it("narrows the cards with the release menu, and All shows them again", async () => {
    const { user, router } = renderPage();
    const chip = (name: string) =>
      within(screen.getByRole("navigation", { name: "Release" })).getByRole("button", {
        name: new RegExp(`^${name}`),
      });
    expect(chip("All").getAttribute("aria-pressed")).toBe("true");
    await user.click(chip("Version 0.2.0"));
    expect(router.state.location.search).toBe("?release=0.2.0");
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(2);
    expect(chip("Version 0.2.0").getAttribute("aria-pressed")).toBe("true");
    await user.click(chip("Unreleased"));
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Filter work queues by area",
    ]);
    await user.click(chip("All"));
    expect(router.state.location.search).toBe("");
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(3);
  });

  it("clamps the text of a long change until Read more, but not the featured one", async () => {
    const long = "A long description that goes on. ".repeat(12);
    const entry = (n: number) => ({
      id: `2026-12-0${n}-synthetic`,
      date: `2026-12-0${n}`,
      type: "changed" as const,
      impact: "low" as const,
      title: `Synthetic change ${n}`,
      summary: long,
    });
    const group: ChangeGroup = {
      release: null,
      from: "2026-12-01",
      to: "2026-12-02",
      impacts: [{ impact: "low", entries: [entry(1), entry(2)] }],
    };
    const { user } = renderPage([group]);
    const [featured, other] = screen.getAllByRole("listitem") as HTMLElement[];
    expect(within(featured as HTMLElement).queryByRole("button", { name: "Read more" })).toBeNull();
    expect(featured?.querySelector("[data-clamped]")).toBeNull();
    expect(other?.querySelector("[data-clamped]")).toBeTruthy();
    const more = within(other as HTMLElement).getByRole("button", { name: "Read more" });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    await user.click(more);
    expect(other?.querySelector("[data-clamped]")).toBeNull();
    expect(within(other as HTMLElement).getByRole("button", { name: "Show less" })).toBeTruthy();
  });

  it("shows the area, pull request, marked text and a link to where the change is", () => {
    renderPage();
    const item = screen.getByRole("heading", { name: "Filter work queues by area" }).closest("li");
    const scope = within(item as HTMLElement);
    expect(scope.getByText("Work queues")).toBeTruthy();
    expect(scope.getByText("Pull request")).toBeTruthy();
    expect(scope.getByText("#9001")).toBeTruthy();
    // "Area" is also a fact label, so look for the marked word among the matches.
    expect(scope.getAllByText("Area").map((each) => each.tagName)).toContain("STRONG");
    const link = scope.getByRole("link", { name: "Go to the page: Filter work queues by area" });
    expect(link.getAttribute("href")).toBe("/work-queues");
  });

  it("keeps technical notes folded until opened", async () => {
    const { user } = renderPage();
    const notes = screen.getByText("Technical notes");
    expect(notes.closest("details")?.open).toBe(false);
    await user.click(notes);
    expect(notes.closest("details")?.open).toBe(true);
    expect(screen.getByText("0042").tagName).toBe("CODE");
  });

  it("marks the list as seen and badges the entries that were new on opening", async () => {
    localStorage.setItem(STORAGE_KEY, "2026-11-01 2026-11-01-label-fix");
    renderPage();
    await waitFor(() => expect(screen.getAllByText("New")).toHaveLength(2));
    expect(readSeen(TEST_SESSION.userId)).toBe("2026-11-17 2026-11-17-queue-filter");
    const fixed = screen.getByRole("heading", { name: "Keep the label printer choice" });
    expect(within(fixed.closest("li") as HTMLElement).queryByText("New")).toBeNull();
  });

  it("badges nothing on a first visit, before any change was marked as seen", async () => {
    renderPage();
    await waitFor(() => expect(readSeen(TEST_SESSION.userId)).not.toBeNull());
    expect(screen.queryByText("New")).toBeNull();
  });

  it("says when no changes are recorded", () => {
    renderPage([]);
    expect(screen.getByText("No changes are recorded yet")).toBeTruthy();
  });

  it("lists seven changes to a page, the featured one and two rows of three, with Previous and Next page", async () => {
    const entries = Array.from({ length: 10 }, (_, n) => ({
      id: `2026-12-${String(n + 1).padStart(2, "0")}-synthetic`,
      date: `2026-12-${String(n + 1).padStart(2, "0")}`,
      type: "changed" as const,
      impact: "low" as const,
      title: `Synthetic change ${n + 1}`,
      summary: "Synthetic.",
    }));
    const group: ChangeGroup = {
      release: null,
      from: "2026-12-01",
      to: "2026-12-10",
      impacts: [{ impact: "low", entries }],
    };
    // jsdom has no scrollIntoView; give it one to watch.
    const scrolled = vi.fn();
    Element.prototype.scrollIntoView = scrolled;
    const { user, router } = renderPage([group]);
    expect(await screen.findAllByRole("heading", { level: 2 })).toHaveLength(7);
    expect(scrolled).not.toHaveBeenCalled();
    expect(screen.getByText("Page 1 of 2")).toBeTruthy();
    // Nothing precedes the first page, so it has no Previous page.
    expect(screen.queryByRole("button", { name: "Previous page" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(router.state.location.search).toBe("?page=2");
    expect(await screen.findAllByRole("heading", { level: 2 })).toHaveLength(3);
    expect(screen.getByText("Page 2 of 2")).toBeTruthy();
    // Each page starts at the top, whichever way it was reached.
    expect(scrolled).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Next page" }).hasAttribute("disabled")).toBe(true);
    await user.click(screen.getByRole("button", { name: "Previous page" }));
    expect(screen.getByText("Page 1 of 2")).toBeTruthy();
    expect(scrolled).toHaveBeenCalledTimes(2);
  });

  it("shows no page controls when everything fits on one page", () => {
    renderPage();
    expect(screen.queryByRole("navigation", { name: "Pages" })).toBeNull();
  });
});
