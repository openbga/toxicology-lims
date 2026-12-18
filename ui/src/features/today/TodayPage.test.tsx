import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TEST_SESSION } from "@/features/auth/testSession";
import { NOW, REVIEW_QUEUE } from "@/features/workqueues/testData";
import type { OrderSummary } from "@/generated/OrderSummary";
import type { RunSummary } from "@/generated/RunSummary";
import { expectNoA11yViolations } from "@/lib/test/a11y";
import { mockCommands } from "@/lib/test/ipc";
import { renderRoutes } from "@/lib/test/router";
import { greeting, TodayPage } from "./TodayPage";

const order = (receivedAt: string, extra: Partial<OrderSummary> = {}) =>
  ({ status: "accepted", progress: null, accessions: [], receivedAt, ...extra }) as OrderSummary;

const RUN = {
  runId: "run-1",
  instrumentName: "AU simulator",
  methodCode: "AMP",
  methodVersion: 1,
  state: "open",
  createdAt: "2026-10-13T07:00:00Z",
  qcAnalyteCount: 0,
  qcAcceptedCount: 0,
  resultCount: 0,
  resultsApprovedCount: 0,
} as RunSummary;

function renderToday(extra: Record<string, () => unknown> = {}) {
  mockCommands({
    current_session: () => TEST_SESSION,
    get_laboratory_profile: () => ({ name: "Synthetic Laboratory", timeZone: "UTC" }),
    list_work_queues: () => [
      REVIEW_QUEUE,
      { ...REVIEW_QUEUE, queue: "release_ready", count: 2, oldestSince: "2026-10-11T08:00:00Z" },
    ],
    list_work_queue_items: () => ({
      items: [{ title: "A26000007-urine", since: "2026-10-11T08:00:00Z" }],
      next: null,
      scanned: 1,
    }),
    list_orders: () => [
      order("2026-10-13T06:00:00Z"),
      order("2026-10-13T11:00:00Z"),
      order("2026-10-13T05:00:00Z", { accessions: [{}] as OrderSummary["accessions"] }),
    ],
    list_listener_status: () => [
      { instrumentId: "a", instrumentName: "Synthetic analyzer 1", state: "listening" },
      { instrumentId: "b", instrumentName: "Synthetic analyzer 2", state: "error" },
    ],
    list_runs: () => [
      RUN,
      { ...RUN, runId: "run-2", state: "closed", createdAt: "2026-10-01T07:00:00Z" },
    ],
    ...extra,
  });
  return renderRoutes([{ path: "/today", element: <TodayPage /> }], "/today");
}

describe("TodayPage (redesign v3)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(NOW));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("greets by the hour and names the laboratory and day", async () => {
    renderToday();
    expect(await screen.findByText(/Good afternoon, Test\. Tuesday, 13 October/)).toBeTruthy();
    expect(screen.getByText(/Synthetic Laboratory/)).toBeTruthy();
    expect(greeting(new Date("2026-10-13T08:00:00Z"), "UTC")).toBe("Good morning");
    expect(greeting(new Date("2026-10-13T20:00:00Z"), "UTC")).toBe("Good evening");
  });

  it("shows the four numbers from the queues and orders", async () => {
    const { container } = renderToday();
    const receive = await screen.findByRole("region", { name: "To receive" });
    expect(await within(receive).findByText("2")).toBeTruthy();
    expect(within(receive).getByText("1 waiting over 4 h")).toBeTruthy();
    const review = screen.getByRole("region", { name: "Results to review" });
    expect(within(review).getByText("3")).toBeTruthy();
    expect(within(review).getByText("oldest 3 h 20 min")).toBeTruthy();
    const release = screen.getByRole("region", { name: "Ready to release" });
    expect(await within(release).findByText(/A26000007-urine · since/)).toBeTruthy();
    await expectNoA11yViolations(container);
  });

  it("lists every analyzer with its state and says one is in error", async () => {
    renderToday();
    const card = await screen.findByRole("region", { name: /Analyzers/ });
    expect(await within(card).findByText("1 in error")).toBeTruthy();
    expect(within(card).getByText("Synthetic analyzer 2")).toBeTruthy();
    expect(within(card).getByText("Error")).toBeTruthy();
  });

  it("lists the runs open or started today, not older closed ones", async () => {
    renderToday();
    const card = await screen.findByRole("region", { name: "Today’s runs" });
    expect(await within(card).findByText("AMP · version 1 on AU simulator")).toBeTruthy();
    expect(within(card).getAllByRole("progressbar")).toHaveLength(1);
    expect(within(card).getByText("Waiting for results")).toBeTruthy();
  });

  it("shows a dash where the person's role may not read the data", async () => {
    renderToday({
      list_orders: () => {
        throw { code: "forbidden", message: "Not allowed." };
      },
    });
    const receive = await screen.findByRole("region", { name: "To receive" });
    expect(await within(receive).findByText("Not available to your role")).toBeTruthy();
    expect(within(receive).getByText("—")).toBeTruthy();
  });
});
