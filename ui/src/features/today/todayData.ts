import { LIST_WORK_QUEUES, type WorkQueueSummary } from "@/features/workqueues/contract";
import type { OrderSummary } from "@/generated/OrderSummary";
import type { RunSummary } from "@/generated/RunSummary";
import type { WorkQueuePage } from "@/generated/WorkQueuePage";
import { useCommandQuery } from "@/lib/commands";

const HOUR_MS = 3_600_000;
const FOUR_HOURS_MS = 4 * HOUR_MS;
const ORDER_LIMIT = 200;
const RUN_LIMIT = 50;
/** How many of today's runs the card lists. */
export const RUNS_SHOWN = 4;

/** The work queues the four numbers read, by engine code. */
export const QUEUE = {
  review: "review_ready",
  release: "release_ready",
  deliveries: "delivery_work",
} as const;

/** Every visible queue, polled by the navigation as well, so the two agree. */
export function useQueues() {
  return useCommandQuery<WorkQueueSummary[]>(LIST_WORK_QUEUES);
}

/** The oldest waiting item of one queue (the engine sorts oldest first), for a card's caption. */
export function useOldestItem(queue: string, enabled: boolean) {
  const page = useCommandQuery<WorkQueuePage>(
    "list_work_queue_items",
    { input: { queue, limit: 1 } },
    { enabled },
  );
  return page.data?.items[0];
}

/** Accepted orders no specimen has been received for yet, and how many have waited over 4 h. */
export interface ToReceive {
  waiting: number;
  overFourHours: number;
}

export function toReceive(orders: readonly OrderSummary[], now: number): ToReceive {
  const waiting = orders.filter(
    (order) =>
      order.status === "accepted" && order.progress === null && order.accessions.length === 0,
  );
  return {
    waiting: waiting.length,
    overFourHours: waiting.filter((order) => now - Date.parse(order.receivedAt) > FOUR_HOURS_MS)
      .length,
  };
}

export function useToReceive() {
  return useCommandQuery<OrderSummary[]>("list_orders", {
    input: { filter: "accepted", subjectId: null, limit: ORDER_LIMIT, beforeReceivedAt: null },
  });
}

export function useRuns() {
  return useCommandQuery<RunSummary[]>("list_runs", { input: { limit: RUN_LIMIT } });
}

/** Today's runs: those still open and those created on the laboratory's current day. */
export function todaysRuns(
  runs: readonly RunSummary[],
  isToday: (timestamp: string) => boolean,
): RunSummary[] {
  return runs.filter((run) => run.state === "open" || isToday(run.createdAt));
}

/** How far a run has got: its results reviewed, else its QC accepted, as a fraction of 1. */
export function runProgress(run: RunSummary): number {
  if (run.resultCount > 0) return run.resultsApprovedCount / run.resultCount;
  if (run.qcAnalyteCount > 0) return run.qcAcceptedCount / run.qcAnalyteCount;
  return 0;
}
