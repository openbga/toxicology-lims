import { useContext } from "react";
import { Link } from "react-router";
import { Section } from "@/components/Section";
import { StatusBadge } from "@/components/StatusBadge";
import type { Tone } from "@/components/tones";
import type { RunSummary } from "@/generated/RunSummary";
import { calendarDayToday, LabTimeZoneContext, labDayStart } from "@/lib/format";
import styles from "./today.module.css";
import { RUNS_SHOWN, runProgress, todaysRuns, useRuns } from "./todayData";

/** Where a run is, in words and a tone: closed, results in (all reviewed or not), or open. */
function runStatus(run: RunSummary): { tone: Tone; label: string } {
  if (run.state === "closed") return { tone: "neutral", label: "Closed" };
  if (run.resultCount > 0) return { tone: "success", label: "Results in" };
  return { tone: "info", label: "Open" };
}

function runCaption(run: RunSummary): string {
  if (run.resultCount > 0)
    return `${run.resultsApprovedCount} of ${run.resultCount} results reviewed`;
  if (run.qcAnalyteCount > 0 && run.qcAcceptedCount > 0)
    return `QC accepted · ${run.qcAcceptedCount} of ${run.qcAnalyteCount}`;
  return run.state === "open" ? "Waiting for results" : "No results";
}

/** The runs open now and those started today, each with how far it has got. */
export function RunsCard() {
  const runs = useRuns();
  const zone = useContext(LabTimeZoneContext);
  const now = new Date();
  const start = labDayStart(calendarDayToday(now, zone), zone);
  const end = labDayStart(calendarDayToday(now, zone), zone, 1);
  const isToday = (timestamp: string) =>
    start !== null &&
    end !== null &&
    Date.parse(timestamp) >= Date.parse(start) &&
    Date.parse(timestamp) < Date.parse(end);
  if (runs.isError) return null;
  const shown = runs.isSuccess ? todaysRuns(runs.data, isToday).slice(0, RUNS_SHOWN) : [];
  return (
    <Section title="Today’s runs" actions={<Link to="/bench/runs">All runs</Link>}>
      {shown.length === 0 ? (
        <p className={styles.muted}>
          {runs.isPending ? "Checking…" : "No runs open or started today."}
        </p>
      ) : (
        <ul className={styles.runs}>
          {shown.map((run) => {
            const status = runStatus(run);
            return (
              <li key={run.runId} className={styles.run} data-tone={status.tone}>
                <div className={styles.row}>
                  <Link to={`/bench/runs/${run.runId}`} className={styles.runTitle}>
                    {run.methodCode} · version {run.methodVersion} on {run.instrumentName}
                  </Link>
                  <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                </div>
                <p className={styles.muted}>{runCaption(run)}</p>
                <div
                  className={styles.bar}
                  role="progressbar"
                  aria-label={`${run.methodCode} progress`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(runProgress(run) * 100)}
                >
                  <span style={{ width: `${Math.round(runProgress(run) * 100)}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
