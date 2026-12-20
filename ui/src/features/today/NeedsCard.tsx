import {
  ClipboardCheck,
  ClipboardList,
  FileText,
  FlaskConical,
  type LucideIcon,
  Receipt,
  Settings,
} from "lucide-react";
import { Link } from "react-router";
import { Section } from "@/components/Section";
import { StatusBadge } from "@/components/StatusBadge";
import { ageText } from "@/features/workqueues/ageText";
import { queuePath } from "@/features/workqueues/queueRows";
import type { WorkQueueArea } from "@/generated/WorkQueueArea";
import { NEEDS_SHOWN, needsYouNow, urgency } from "./needsYouNow";
import styles from "./today.module.css";
import { useQueues } from "./todayData";

const AREA_ICONS: Record<WorkQueueArea, LucideIcon> = {
  front_desk: ClipboardList,
  bench: FlaskConical,
  review: ClipboardCheck,
  reports: FileText,
  billing: Receipt,
  system: Settings,
};

/** The work queues that need someone now, most urgent first, each with its next action. */
export function NeedsCard() {
  const queues = useQueues();
  const needs = queues.isSuccess ? needsYouNow(queues.data) : [];
  const now = Date.now();
  return (
    <Section
      title={
        <span className={styles.titleLine}>
          Needs you now
          {needs.length > 0 && <StatusBadge tone="neutral">{String(needs.length)}</StatusBadge>}
        </span>
      }
      actions={<Link to="/work-queues">All work queues →</Link>}
    >
      {queues.isError ? (
        <p className={styles.muted}>The work queues could not be read.</p>
      ) : needs.length === 0 ? (
        <p className={styles.muted}>
          {queues.isPending ? "Checking…" : "Nothing needs you right now."}
        </p>
      ) : (
        <ul className={styles.rows}>
          {needs.slice(0, NEEDS_SHOWN).map((queue) => {
            const Icon = AREA_ICONS[queue.area];
            return (
              <li key={queue.queue} className={styles.need} data-tone={urgency(queue.queue)}>
                <span className={styles.needMark} aria-hidden="true">
                  <Icon />
                </span>
                <span className={styles.needText}>
                  <span className={styles.runTitle}>{queue.label}</span>
                  <span className={styles.muted}>
                    {queue.count}
                    {queue.countCapped ? "+" : ""} waiting
                    {queue.oldestSince ? ` · oldest ${ageText(queue.oldestSince, now)}` : ""}
                  </span>
                </span>
                <Link className={styles.needAction} to={queuePath(queue)}>
                  {queue.nextAction} →
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
