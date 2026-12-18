import { useContext } from "react";
import type { Tone } from "@/components/tones";
import { ageText } from "@/features/workqueues/ageText";
import { formatShortDay, LabTimeZoneContext } from "@/lib/format";
import styles from "./today.module.css";
import { QUEUE, toReceive, useOldestItem, useQueues, useToReceive } from "./todayData";

interface KpiCardProps {
  label: string;
  tone: Tone;
  /** The number; a dash while it is not known. */
  value: string;
  caption: string;
}

/** One number with a dot and a quarter circle in its tone, and a line saying more. */
function KpiCard({ label, tone, value, caption }: KpiCardProps) {
  return (
    <section className={styles.kpi} data-tone={tone} aria-label={label}>
      <p className={styles.kpiLabel}>
        <span className={styles.dot} aria-hidden="true" />
        {label}
      </p>
      <p className={styles.kpiValue}>{value}</p>
      <p className={styles.kpiCaption}>{caption}</p>
    </section>
  );
}

/** To receive, Results to review, Ready to release and Deliveries to reconcile. */
export function KpiCards() {
  const queues = useQueues();
  const orders = useToReceive();
  const zone = useContext(LabTimeZoneContext);
  const now = Date.now();
  const queue = (code: string) =>
    queues.isSuccess ? queues.data.find((q) => q.queue === code) : undefined;
  const review = queue(QUEUE.review);
  const release = queue(QUEUE.release);
  const deliveries = queue(QUEUE.deliveries);
  const releaseItem = useOldestItem(QUEUE.release, (release?.count ?? 0) > 0);
  const receive = orders.isSuccess ? toReceive(orders.data, now) : null;
  return (
    <div className={styles.kpis}>
      <KpiCard
        label="To receive"
        tone="warning"
        value={receive ? String(receive.waiting) : "—"}
        caption={
          receive
            ? receive.overFourHours > 0
              ? `${receive.overFourHours} waiting over 4 h`
              : "None waiting over 4 h"
            : "Not available to your role"
        }
      />
      <KpiCard
        label="Results to review"
        tone="info"
        value={countText(review?.count, review?.countCapped)}
        caption={oldestCaption(review?.count, review?.oldestSince, now)}
      />
      <KpiCard
        label="Ready to release"
        tone="success"
        value={countText(release?.count, release?.countCapped)}
        caption={
          releaseItem
            ? `${releaseItem.title} · since ${formatShortDay(releaseItem.since, zone, new Date(now))}`
            : oldestCaption(release?.count, release?.oldestSince, now)
        }
      />
      <KpiCard
        label="Deliveries to reconcile"
        tone="danger"
        value={countText(deliveries?.count, deliveries?.countCapped)}
        caption={oldestCaption(deliveries?.count, deliveries?.oldestSince, now)}
      />
    </div>
  );
}

function countText(count: number | null | undefined, capped: boolean | undefined): string {
  if (count === null || count === undefined) return "—";
  return capped ? `${count}+` : String(count);
}

function oldestCaption(
  count: number | null | undefined,
  oldest: string | null | undefined,
  now: number,
): string {
  if (count === undefined) return "Not available to your role";
  if (!count || !oldest) return "Nothing waiting";
  return `oldest ${ageText(oldest, now)}`;
}
