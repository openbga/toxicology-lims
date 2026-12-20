import { screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkQueueSummary } from "@/features/workqueues/contract";
import { NOW, REVIEW_QUEUE } from "@/features/workqueues/testData";
import { expectNoA11yViolations } from "@/lib/test/a11y";
import { mockCommands } from "@/lib/test/ipc";
import { renderRoutes } from "@/lib/test/router";
import { NeedsCard } from "./NeedsCard";
import { needsYouNow } from "./needsYouNow";

const queue = (code: string, extra: Partial<WorkQueueSummary> = {}): WorkQueueSummary => ({
  ...REVIEW_QUEUE,
  queue: code,
  label: `Label of ${code}`,
  ...extra,
});

describe("needsYouNow", () => {
  it("lists counted queues, red first, then amber, then violet, the longest waiting first", () => {
    const listed = needsYouNow([
      queue("impact_review"),
      queue("review_ready", { oldestSince: "2026-10-13T08:00:00Z" }),
      queue("orders_on_hold", { oldestSince: "2026-10-12T08:00:00Z" }),
      queue("release_blocked"),
    ]).map((q) => q.queue);
    expect(listed).toEqual(["release_blocked", "orders_on_hold", "review_ready", "impact_review"]);
  });

  it("leaves out empty and not yet counted queues and those left to Work queues", () => {
    const listed = needsYouNow([
      queue("review_ready", { count: 0 }),
      queue("label_failures", { count: null }),
      queue("billing_work"),
      queue("lots_expiring_soon"),
      queue("listening_gaps"),
      queue("qc_review"),
    ]).map((q) => q.queue);
    expect(listed).toEqual(["qc_review"]);
  });
});

describe("NeedsCard (redesign v3)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(NOW));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows each queue with its count, age and next action, and how many need you", async () => {
    mockCommands({
      list_work_queues: () => [
        queue("delivery_work", {
          label: "Report delivery work",
          area: "reports",
          count: 11,
          nextAction: "Reconcile delivery",
        }),
        queue("review_ready", { label: "Results ready for review", nextAction: "Review" }),
      ],
    });
    const { container } = renderRoutes([{ path: "/today", element: <NeedsCard /> }], "/today");
    await screen.findAllByRole("listitem");
    const section = screen.getByRole("region", { name: /Needs you now/ });
    const items = within(section).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(within(items[0] as HTMLElement).getByText("Report delivery work")).toBeTruthy();
    expect(within(items[0] as HTMLElement).getByText(/11 waiting/)).toBeTruthy();
    expect(
      within(items[0] as HTMLElement)
        .getByRole("link", { name: /Reconcile delivery/ })
        .getAttribute("href"),
    ).toBe("/work-queues/delivery_work");
    expect(within(section).getByText("2")).toBeTruthy();
    expect(within(section).getByRole("link", { name: /All work queues/ })).toBeTruthy();
    await expectNoA11yViolations(container);
  });

  it("lists at most six lines but counts every queue", async () => {
    mockCommands({
      list_work_queues: () =>
        ["a", "b", "c", "d", "e", "f", "g"].map((code) => queue(`queue_${code}`)),
    });
    renderRoutes([{ path: "/today", element: <NeedsCard /> }], "/today");
    await screen.findAllByRole("listitem");
    const section = screen.getByRole("region", { name: /Needs you now/ });
    expect(within(section).getAllByRole("listitem")).toHaveLength(6);
    expect(within(section).getByText("7")).toBeTruthy();
  });

  it("says so when nothing needs anyone", async () => {
    mockCommands({ list_work_queues: () => [queue("review_ready", { count: 0 })] });
    renderRoutes([{ path: "/today", element: <NeedsCard /> }], "/today");
    expect(await screen.findByText("Nothing needs you right now.")).toBeTruthy();
  });
});
