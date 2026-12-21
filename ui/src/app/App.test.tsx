import { screen, waitFor, within } from "@testing-library/react";
import { matchRoutes } from "react-router";
import { describe, expect, it } from "vitest";
import { ACCESSION_ID, container, SUMMARY } from "@/features/accessioning/testData";
import { TEST_SESSION } from "@/features/auth/testSession";
import { changeGroups, entryKey, groupEntries, readSeen } from "@/features/whats-new/changelog";
import { expectNoA11yViolations } from "@/lib/test/a11y";
import { mockCommands } from "@/lib/test/ipc";
import { renderWithProviders } from "@/lib/test/render";
import { detailScreens } from "./detailScreens";
import { LAB_PROFILE, LISTENER, renderApp } from "./frameTestData";
import { navigation } from "./navigation";
import { SessionRoot } from "./SessionRoot";

const LOOKUP = {
  specimenTypeCode: "urine",
  acceptance: "received",
  accessionId: ACCESSION_ID,
  accessionNumber: "A26000001",
  subject: SUMMARY,
};

describe("App frame", () => {
  it("lands on Today after sign-in, with the top bar and the navigation", async () => {
    const { container } = renderApp("/", ["perform_analysis"]);
    expect(await screen.findByRole("heading", { level: 1, name: "Today" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Today" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("navigation", { name: "Main" })).toBeTruthy();
    expect(await screen.findByRole("button", { name: "No analyzers" })).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Health: OK" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Signed in as Test Analyst" })).toBeTruthy();
    await waitFor(() => expect(document.title).toBe("Today · OpenBGA Toxicology LIMS"));
    await expectNoA11yViolations(container, { wholePage: true });
  });

  // WCAG 2.2 SC 2.4.2 and 2.4.3: the title follows the page and focus moves to its heading.
  it("titles the window after the page and focuses the page heading on navigation", async () => {
    const { user } = renderApp("/about", ["perform_analysis"]);
    const about = await screen.findByRole("heading", { level: 1, name: "About this app" });
    await waitFor(() => expect(document.title).toBe("About this app · OpenBGA Toxicology LIMS"));
    // The first screen leaves focus where it was.
    expect(document.activeElement).not.toBe(about);
    await user.click(screen.getByRole("link", { name: "Work queues" }));
    const heading = await screen.findByRole("heading", { level: 1, name: "Work queues" });
    await waitFor(() => expect(document.activeElement).toBe(heading));
    expect(document.title).toBe("Work queues · OpenBGA Toxicology LIMS");
  });

  it("skips from the top of the page to the main content", async () => {
    const { user } = renderApp("/work-queues", ["perform_analysis"]);
    await screen.findByRole("heading", { level: 1, name: "Work queues" });
    await user.tab();
    const skip = screen.getByRole("button", { name: "Skip to main content" });
    expect(document.activeElement).toBe(skip);
    await user.keyboard("{Enter}");
    expect(document.activeElement).toBe(screen.getByRole("main"));
  });

  // REQ-SPC-001, ui-standards §Forms: a scanner types the barcode and presses Enter.
  it("sends a scanned barcode from the top bar to the container lookup", async () => {
    const { user, router } = renderApp("/work-queues", ["accession"], {
      find_container: () => ({ ...LOOKUP, container: container({ labelCode: "C00001234" }) }),
    });
    const field = await screen.findByRole("searchbox", { name: "Scan or search" });
    await user.type(field, "  C00001234 {Enter}");
    await waitFor(() =>
      expect(`${router.state.location.pathname}${router.state.location.search}`).toBe(
        "/containers?labelCode=C00001234",
      ),
    );
    expect(await screen.findByRole("heading", { level: 1, name: "Container lookup" })).toBeTruthy();
    expect((field as HTMLInputElement).value).toBe("");
  });

  it("ignores an empty scan, and shows no scan field without the accession capability", async () => {
    const { user, router } = renderApp("/work-queues", ["accession"]);
    const field = await screen.findByRole("searchbox", { name: "Scan or search" });
    await user.type(field, "   {Enter}");
    expect(router.state.location.pathname).toBe("/work-queues");
    renderApp("/work-queues", ["perform_analysis"]);
    await screen.findAllByRole("heading", { level: 1, name: "Work queues" });
    expect(screen.getAllByRole("searchbox", { name: "Scan or search" })).toHaveLength(1);
  });

  // REQ-OPS-013: one summary in the top bar; every listener behind it.
  it("summarizes the analyzer listeners and shows each one on request", async () => {
    const { user } = renderApp("/work-queues", ["perform_analysis"], {
      list_listener_status: () => [
        LISTENER,
        {
          ...LISTENER,
          instrumentId: "00000000-0000-7000-8000-0000000000a2",
          instrumentName: "Synthetic Analyzer 2",
          state: "error",
          lastActivityAt: null,
          detail: "open_failed",
        },
      ],
    });
    const summary = await screen.findByRole("button", {
      name: "2 analyzers",
    });
    expect(screen.queryByText("Synthetic Analyzer 1")).toBeNull();
    await user.click(summary);
    const dialog = await screen.findByRole("dialog", { name: "Analyzer listeners" });
    expect(within(dialog).getByText("Synthetic Analyzer 1")).toBeTruthy();
    expect(within(dialog).getByText("Could not open the connection")).toBeTruthy();
    // Without manage_configuration the window stays read-only (ticket #4746).
    expect(within(dialog).queryByRole("button", { name: /able/ })).toBeNull();
    await expectNoA11yViolations(dialog);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  // REQ-RPT-001: local times follow the laboratory profile's time zone, named.
  it("shows times in the laboratory time zone once a profile exists", async () => {
    const { user } = renderApp("/work-queues", ["perform_analysis"], {
      get_laboratory_profile: () => ({ ...LAB_PROFILE, timeZone: "America/Chicago" }),
      list_listener_status: () => [LISTENER],
    });
    await user.click(await screen.findByRole("button", { name: "1 analyzer" }));
    expect(await screen.findByTitle("2026-10-12 09:03 CDT")).toBeTruthy();
    expect(screen.queryByText(/Times show in UTC/)).toBeNull();
  });

  it("shows times in UTC, and says so, until the laboratory profile is set", async () => {
    const { user } = renderApp("/work-queues", ["perform_analysis"], {
      get_laboratory_profile: () => null,
      list_listener_status: () => [LISTENER],
    });
    expect(
      await screen.findByText(
        "Times show in UTC until the laboratory profile and its time zone are set.",
      ),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "1 analyzer" }));
    expect(await screen.findByTitle("2026-10-12 14:03 UTC")).toBeTruthy();
  });

  // REQ-OPS-013: listener status is visible before anyone signs in.
  it("shows the sign-in screen with every listener to a signed-out user on any route", async () => {
    mockCommands({
      current_session: () => null,
      setup_status: () => ({ needsAdministrator: false }),
      list_listener_status: () => [LISTENER],
    });
    renderWithProviders(<SessionRoot initialPath="/orders" />);
    expect(await screen.findByRole("heading", { level: 1, name: "Sign in" })).toBeTruthy();
    const analyzers = await screen.findByRole("region", { name: "Analyzers" });
    expect(await within(analyzers).findByText("1 receiving")).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
  });

  // What's new: reachable from the top bar for everyone, and opening it clears the count.
  it("shows no What's new count to someone signing in here for the first time", async () => {
    localStorage.clear();
    renderApp("/work-queues", []);
    await screen.findByRole("heading", { level: 1, name: "Work queues" });
    expect(screen.getByRole("button", { name: "Help" }).textContent).toBe("");
    await waitFor(() => expect(readSeen(TEST_SESSION.userId)).not.toBeNull());
    localStorage.clear();
  });

  it("opens What's new from the top bar and clears its unread count", async () => {
    localStorage.clear();
    const entries = groupEntries(changeGroups);
    const byAge = [...entries].sort((a, b) => entryKey(a).localeCompare(entryKey(b)));
    // Seen earlier, before the two newest changes arrived.
    const mark = byAge.map(entryKey).at(-3) ?? "";
    localStorage.setItem(`vibe-tox.whats-new-seen-v1.${TEST_SESSION.userId}`, mark);
    const { user } = renderApp("/work-queues", []);
    await screen.findByRole("heading", { level: 1, name: "Work queues" });
    const unread = screen.getByRole("button", { name: "Help: 2 new changes" });
    expect(unread.textContent).toBe("2");
    await user.click(unread);
    const item = await screen.findByRole("menuitem", { name: /^What's new/ });
    await user.click(item);
    expect(await screen.findByRole("heading", { level: 1, name: "What's new" })).toBeTruthy();
    const newest = changeGroups[0]?.impacts[0]?.entries[0];
    expect(screen.getByRole("heading", { level: 2, name: newest?.title })).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Help" })).toBeTruthy();
    localStorage.clear();
  });

  it("links each What's new entry only to a screen that exists", () => {
    const screens = [...navigation.flatMap((section) => section.screens), ...detailScreens].map(
      ({ path, tabbed }) => ({ path: tabbed ? `${path}/:tab?` : path }),
    );
    const links = groupEntries(changeGroups).flatMap((entry) => (entry.link ? [entry.link] : []));
    for (const link of links) expect(matchRoutes(screens, link), link).not.toBeNull();
  });
});
