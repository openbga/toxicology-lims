import type { Tone } from "@/components/tones";
import type { WorkQueueSummary } from "@/features/workqueues/contract";

/** How many lines the card lists; the number beside its title counts every queue needing attention. */
export const NEEDS_SHOWN = 6;

/** Blocked or failed work: red, listed first. */
const BLOCKED = new Set([
  "release_blocked",
  "delivery_work",
  "interface_failures",
  "outbox_dead_letters",
  "ops_alerts",
  "identity_holds",
  "import_quarantine",
  "review_blocked",
]);

/** Work paused on purpose: violet, listed last. */
const PAUSED = new Set(["impact_review"]);

/** Queues for work with no deadline today, left to Work queues. */
const LEFT_TO_WORK_QUEUES = new Set(["lots_expiring_soon", "billing_work", "listening_gaps"]);

export function urgency(queue: string): Tone {
  if (BLOCKED.has(queue)) return "danger";
  return PAUSED.has(queue) ? "hold" : "warning";
}

const RANK: Partial<Record<Tone, number>> = { danger: 0, warning: 1, hold: 2 };

/**
 * The queues that need someone now: those with counted work, except the ones left to Work
 * queues. Red first, then amber, then violet; within a tone, the longest-waiting first.
 * A queue not counted yet is left out, since it may well be empty.
 */
export function needsYouNow(queues: readonly WorkQueueSummary[]): WorkQueueSummary[] {
  const waiting = (since: string | null) => (since ? Date.parse(since) : Number.POSITIVE_INFINITY);
  return queues
    .filter((q) => (q.count ?? 0) > 0 && !LEFT_TO_WORK_QUEUES.has(q.queue))
    .sort(
      (a, b) =>
        (RANK[urgency(a.queue)] ?? 1) - (RANK[urgency(b.queue)] ?? 1) ||
        waiting(a.oldestSince) - waiting(b.oldestSince),
    );
}
