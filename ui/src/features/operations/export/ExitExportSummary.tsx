import { StatusBadge } from "@/components/StatusBadge";
import { Timestamp } from "@/components/Timestamp";
import type { ExitExportOverview } from "@/generated/ExitExportOverview";
import type { ExitExportView } from "@/generated/ExitExportView";
import { jobState } from "../labels";
import styles from "./exitExport.module.css";
import { changesText } from "./exitExportText";

interface ExitExportSummaryProps {
  /** The newest export, whatever its state; none when nothing was exported. */
  last: ExitExportView | undefined;
  /** What changed since the last verified export; absent while loading or if it failed. */
  overview: ExitExportOverview | undefined;
}

/**
 * Above the list: when the last export was made and how it ended, what has changed since the
 * last verified one (the engine counts it), and the reminder that a package is not encrypted.
 */
export function ExitExportSummary({ last, overview }: ExitExportSummaryProps) {
  const shown = last && jobState(last.state);
  const changes = overview?.changesSince;
  return (
    <section aria-label="Exit export summary" className={styles.summary}>
      <div className={styles.item}>
        <span className={styles.label}>Last export</span>
        <span className={styles.value}>
          {last && shown ? (
            <>
              <Timestamp short value={last.requestedAt} />
              <span aria-hidden="true">·</span>
              <StatusBadge tone={shown.tone}>{shown.label}</StatusBadge>
            </>
          ) : (
            "None yet"
          )}
        </span>
      </div>
      {changes && (
        <div className={styles.item}>
          <span className={styles.label}>
            {last?.state === "succeeded" ? "Since then" : "Since the last verified export"}
          </span>
          <span className={styles.value}>{changesText(changes.auditEvents, changes.reports)}</span>
        </div>
      )}
      <p className={styles.reminder}>
        The package holds patient information in plain files. Keep it only on encrypted media.
      </p>
    </section>
  );
}
