import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOW } from "@/features/workqueues/testData";
import { expectNoA11yViolations } from "@/lib/test/a11y";
import { engineError, mockCommands } from "@/lib/test/ipc";
import { renderRoutes } from "@/lib/test/router";
import { TurnaroundCard } from "./TurnaroundCard";

const DAY = 86_400;

const asked: number[] = [];

function renderCard(rows: unknown, refuse = false) {
  asked.length = 0;
  mockCommands({
    list_report_turnarounds: (args) => {
      asked.push((args as { input: { days: number } }).input.days);
      return refuse ? Promise.reject(engineError("forbidden", "Not allowed")) : rows;
    },
  });
  return renderRoutes([{ path: "/today", element: <TurnaroundCard /> }], "/today");
}

describe("TurnaroundCard (redesign v3)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(NOW));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the median, the number released and a day's tooltip on hover", async () => {
    const { container } = renderCard([
      { releasedAt: "2026-10-13T08:00:00Z", seconds: 2 * DAY },
      { releasedAt: "2026-10-12T08:00:00Z", seconds: DAY },
      { releasedAt: "2026-09-25T08:00:00Z", seconds: 4 * DAY },
    ]);
    expect(await screen.findByText("Median, last 14 days")).toBeTruthy();
    expect(screen.getByText("1.5 days")).toBeTruthy();
    expect(screen.getByText("2 reports")).toBeTruthy();
    expect(screen.getAllByText(/63% faster/).length).toBeGreaterThan(0);
    const hits = container.querySelectorAll("rect");
    fireEvent.mouseEnter(hits[hits.length - 1] as Element);
    expect(screen.getByTestId("turnaround-tooltip").textContent).toContain("2 days median");
    await expectNoA11yViolations(container);
  });

  it("asks for twice the period and changes it with the toggle", async () => {
    const user = userEvent.setup();
    renderCard([{ releasedAt: "2026-10-13T08:00:00Z", seconds: DAY }]);
    await screen.findByText("Median, last 14 days");
    await user.click(screen.getByRole("radio", { name: "30 days" }));
    expect(await screen.findByText("Median, last 30 days")).toBeTruthy();
    expect(asked).toEqual(expect.arrayContaining([28, 60]));
  });

  it("says so when nothing was released, and when the read fails", async () => {
    renderCard([]);
    expect(await screen.findByText("No reports released in the last 14 days.")).toBeTruthy();
  });

  it("says so when the turnaround cannot be read", async () => {
    renderCard([], true);
    expect(await screen.findByText("The turnaround could not be read.")).toBeTruthy();
  });
});
