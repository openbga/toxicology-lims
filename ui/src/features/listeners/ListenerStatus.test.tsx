import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ListenerStatusView } from "@/generated/ListenerStatusView";
import { expectNoA11yViolations } from "@/lib/test/a11y";
import { engineError, mockCommands } from "@/lib/test/ipc";
import { renderWithProviders } from "@/lib/test/render";
import { ListenerStatus, ListenerSummary } from "./ListenerStatus";

const ANALYZER: ListenerStatusView = {
  instrumentId: "00000000-0000-7000-8000-0000000000a1",
  instrumentName: "Synthetic Analyzer 1",
  state: "receiving",
  lastActivityAt: "2026-10-12T14:03:05Z",
  detail: null,
};

describe("ListenerStatus (REQ-OPS-013, #4885)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("sums the analyzers up in one line and opens one row per analyzer on request", async () => {
    vi.useFakeTimers({ now: new Date("2026-10-12T20:00:00Z"), shouldAdvanceTime: true });
    mockCommands({
      list_listener_status: () => [
        ANALYZER,
        {
          ...ANALYZER,
          instrumentId: "00000000-0000-7000-8000-0000000000a2",
          instrumentName: "Synthetic Analyzer 2",
          state: "error",
          lastActivityAt: null,
          detail: "open_failed",
        },
      ],
    });
    const { user, container } = renderWithProviders(<ListenerStatus />);
    const summary = await screen.findByRole("button", {
      name: /^Analyzers\s*2 analyzers: 1 error, 1 receiving/,
    });
    expect(screen.getByText("Results are received while nobody is signed in.")).toBeTruthy();
    expect(summary.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("table")).toBeNull();
    await user.click(summary);
    const table = screen.getByRole("table");
    expect(within(table).getByRole("rowheader", { name: "Synthetic Analyzer 1" })).toBeTruthy();
    expect(within(table).getByText("Receiving")).toBeTruthy();
    expect(within(table).getByText("today 14:03").getAttribute("title")).toBe(
      "2026-10-12 14:03 UTC",
    );
    // The reason sits under the analyzer's name, in its row.
    expect(
      within(table).getByRole("rowheader", {
        name: /Synthetic Analyzer 2.*Could not open the connection/,
      }),
    ).toBeTruthy();
    expect(within(table).getByText("None yet")).toBeTruthy();
    await expectNoA11yViolations(container);
    await user.click(summary);
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("starts closed on every start, even if it was left open (#4951)", async () => {
    mockCommands({ list_listener_status: () => [ANALYZER] });
    renderWithProviders(<ListenerStatus />);
    expect(await screen.findByText(/1 analyzer/)).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("after an update, says how many analyzers listen again and why others did not", async () => {
    mockCommands({
      list_listener_status: () => [ANALYZER],
      get_listener_restart: () => ({
        listening: 4,
        failed: [{ ...ANALYZER, instrumentName: "AU-SER", state: "error", detail: "open_failed" }],
      }),
    });
    const { container } = renderWithProviders(<ListenerStatus />);
    expect(await screen.findByText(/4 analyzers listening again/)).toBeTruthy();
    expect(screen.getByText("AU-SER: Could not open the connection")).toBeTruthy();
    await expectNoA11yViolations(container);
  });

  it("says when a folder cannot be read, has files waiting or too large (result files §6)", async () => {
    mockCommands({
      list_listener_status: () => [
        { ...ANALYZER, state: "error", detail: "folder_unavailable", filesWaiting: 0 },
        {
          ...ANALYZER,
          instrumentId: "00000000-0000-7000-8000-0000000000a2",
          instrumentName: "Synthetic LC-MS/MS 1",
          state: "listening",
          detail: "files_waiting",
          filesWaiting: 1,
        },
        {
          ...ANALYZER,
          instrumentId: "00000000-0000-7000-8000-0000000000a3",
          state: "listening",
          detail: "file_too_large",
          filesTooLarge: 2,
        },
      ],
    });
    renderWithProviders(<ListenerStatus initiallyOpen />);
    expect(await screen.findByText("The watched folder cannot be read")).toBeTruthy();
    expect(screen.getByText("1 file waiting to be read for more than 5 minutes")).toBeTruthy();
    expect(
      screen.getByText(
        "2 files in the folder are larger than the 20 MiB the LIS reads and were not read",
      ),
    ).toBeTruthy();
  });

  it("says when no instruments are configured, without a list to open", async () => {
    mockCommands({ list_listener_status: () => [] });
    renderWithProviders(<ListenerStatus />);
    expect(await screen.findByText("No instruments configured")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows a neutral unavailable state when the status cannot be read", async () => {
    mockCommands({
      list_listener_status: () => Promise.reject(engineError("internal", "Not available.")),
    });
    renderWithProviders(<ListenerStatus />);
    expect(await screen.findByText("Analyzers: status unavailable")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("asks for the status again every 10 seconds", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const list = vi
      .fn<() => ListenerStatusView[]>()
      .mockReturnValueOnce([{ ...ANALYZER, state: "listening" }])
      .mockReturnValue([ANALYZER]);
    mockCommands({ list_listener_status: list });
    renderWithProviders(<ListenerStatus />);
    expect(await screen.findByText("1 analyzer: 1 listening")).toBeTruthy();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await screen.findByText("1 analyzer: 1 receiving")).toBeTruthy();
    expect(list).toHaveBeenCalledTimes(2);
  });
});

describe("ListenerSummary (REQ-OPS-013)", () => {
  it("counts the listeners by state, errors first, and lists each one on request", async () => {
    mockCommands({
      list_listener_status: () => [
        { ...ANALYZER, state: "listening", lastActivityAt: null },
        { ...ANALYZER, instrumentId: "00000000-0000-7000-8000-0000000000a2", state: "connected" },
        {
          ...ANALYZER,
          instrumentId: "00000000-0000-7000-8000-0000000000a3",
          instrumentName: "Synthetic Analyzer 3",
          state: "error",
          detail: "transport_failed",
        },
      ],
    });
    const { user, container } = renderWithProviders(<ListenerSummary />);
    const summary = await screen.findByRole("button", {
      name: "3 analyzers",
    });
    await expectNoA11yViolations(container);
    await user.click(summary);
    const dialog = await screen.findByRole("dialog", { name: "Analyzer listeners" });
    expect(within(dialog).getByText("Synthetic Analyzer 3")).toBeTruthy();
    expect(within(dialog).getByText("Connection failed")).toBeTruthy();
    expect(dialog.querySelectorAll('time[title="2026-10-12 14:03 UTC"]')).toHaveLength(2);
  });

  it("shows a short chip with the count and a dot; the full count names it (#5051)", async () => {
    mockCommands({
      list_listener_status: () => [
        { ...ANALYZER, state: "listening" },
        { ...ANALYZER, instrumentId: "00000000-0000-7000-8000-0000000000a2", state: "connected" },
        { ...ANALYZER, instrumentId: "00000000-0000-7000-8000-0000000000a3", state: "disabled" },
      ],
    });
    const { user } = renderWithProviders(<ListenerSummary />);
    const chip = await screen.findByRole("button", {
      name: "3 analyzers",
    });
    expect(chip.textContent).toBe("3 analyzers");
    await user.tab();
    expect((await screen.findByRole("tooltip")).textContent).toBe(
      "3 analyzers: 1 connected, 1 listening, 1 disabled",
    );
  });

  it("says since when an analyzer in error has failed (#5051)", async () => {
    mockCommands({
      list_listener_status: () => [
        {
          ...ANALYZER,
          state: "error",
          detail: "open_failed",
          lastErrorAt: "2026-10-12T12:10:00Z",
        },
      ],
    });
    const { user } = renderWithProviders(<ListenerSummary />);
    await user.click(await screen.findByRole("button", { name: /^1 analyzer/ }));
    const dialog = await screen.findByRole("dialog", { name: "Analyzer listeners" });
    expect(within(dialog).getByRole("listitem").textContent).toContain(
      "Could not open the connectionsince 2026-10-12 12:10",
    );
  });

  it("colors each state: Connected green, Listening blue, Disabled grey, Error red (#4792)", async () => {
    mockCommands({
      list_listener_status: () => [
        { ...ANALYZER, state: "listening" },
        { ...ANALYZER, instrumentId: "00000000-0000-7000-8000-0000000000a2", state: "connected" },
        { ...ANALYZER, instrumentId: "00000000-0000-7000-8000-0000000000a3", state: "disabled" },
        { ...ANALYZER, instrumentId: "00000000-0000-7000-8000-0000000000a4", state: "error" },
        { ...ANALYZER, instrumentId: "00000000-0000-7000-8000-0000000000a5", state: "manual_only" },
      ],
    });
    renderWithProviders(<ListenerStatus initiallyOpen />);
    const tone = async (label: string) =>
      (await screen.findByText(label)).closest("[data-tone]")?.getAttribute("data-tone");
    expect(await tone("Listening")).toBe("info");
    expect(await tone("Connected")).toBe("success");
    expect(await tone("Disabled")).toBe("neutral");
    expect(await tone("Error")).toBe("danger");
    expect(await tone("Manual loading only")).toBe("neutral");
  });

  it("colors the dot green unless an analyzer is in error, which makes it red (#5051)", async () => {
    let states = ["listening", "disabled", "manual_only"];
    mockCommands({
      list_listener_status: () =>
        states.map((state, index) => ({
          ...ANALYZER,
          instrumentId: `00000000-0000-7000-8000-0000000000a${index + 1}`,
          state,
        })),
    });
    const first = renderWithProviders(<ListenerSummary />);
    const chip = await first.findByRole("button", { name: /^3 analyzers/ });
    expect(chip.querySelector("[data-tone]")?.getAttribute("data-tone")).toBe("success");
    first.unmount();
    states = ["listening", "error"];
    renderWithProviders(<ListenerSummary />);
    const failed = await screen.findByRole("button", { name: /^2 analyzers/ });
    expect(failed.querySelector("[data-tone]")?.getAttribute("data-tone")).toBe("danger");
  });

  it("names one analyzer in the singular", async () => {
    mockCommands({ list_listener_status: () => [ANALYZER] });
    renderWithProviders(<ListenerSummary />);
    expect(await screen.findByRole("button", { name: "1 analyzer" })).toBeTruthy();
  });

  it("says when no instruments are configured", async () => {
    mockCommands({ list_listener_status: () => [] });
    renderWithProviders(<ListenerSummary />);
    const chip = await screen.findByRole("button", { name: "No analyzers" });
    expect(chip.querySelector("[data-tone]")).toBeNull();
  });

  // A failed read never shows the last known states as current.
  it("says the status is unavailable when it cannot be read", async () => {
    mockCommands({
      list_listener_status: () => Promise.reject(engineError("internal", "Not available.")),
    });
    renderWithProviders(<ListenerSummary />);
    expect(await screen.findByRole("button", { name: "Analyzers" })).toBeTruthy();
  });
});
