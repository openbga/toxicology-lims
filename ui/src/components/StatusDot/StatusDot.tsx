import type { LucideIcon } from "lucide-react";
import type { Tone } from "@/components/tones";
import styles from "./StatusDot.module.css";

/**
 * A small colored dot beside an icon, for a status that is also said in words (the control's
 * accessible name). Color never carries the status alone.
 */
export function StatusDot({ tone }: { tone: Tone }) {
  return <span aria-hidden="true" className={styles.dot} data-tone={tone} />;
}

/** An icon with its status dot at the top right; no dot while the status is not known yet. */
export function IconWithDot({ icon: Icon, tone }: { icon: LucideIcon; tone: Tone | null }) {
  return (
    <span className={styles.icon}>
      <Icon aria-hidden="true" />
      {tone && (
        <span className={styles.corner}>
          <StatusDot tone={tone} />
        </span>
      )}
    </span>
  );
}
