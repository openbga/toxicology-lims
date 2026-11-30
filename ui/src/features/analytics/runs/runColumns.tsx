import { useContext } from "react";
import { VisuallyHidden } from "react-aria-components";
import type { DataGridColumn } from "@/components/DataGrid";
import { StatusBadge } from "@/components/StatusBadge";
import type { RunSummary } from "@/generated/RunSummary";
import { formatShortReceived, LabTimeZoneContext, useFormatTime } from "@/lib/format";
import { usePersonText } from "@/lib/person";
import { runStatus } from "../labels";
import styles from "./runCells.module.css";
import { positionsText, resultsDetail, runQcStatus } from "./runList";

/** The method and version the run was made with; the run's link. */
export const runName = (run: RunSummary) => `${run.methodCode} · version ${run.methodVersion}`;

/** Nothing to show: a gray dash, said as `meaning` to screen readers. */
function None({ meaning }: { meaning: string }) {
  return (
    <>
      <span aria-hidden="true" className={styles.none}>
        —
      </span>
      <VisuallyHidden>{meaning}</VisuallyHidden>
    </>
  );
}

/** A time for a list row: short, the zone named once in the column header. */
function ShortTime({ value, className }: { value: string; className?: string }) {
  const zone = useContext(LabTimeZoneContext);
  const formatTime = useFormatTime();
  return (
    <time dateTime={value} title={formatTime(value)} className={className}>
      {formatShortReceived(value, zone, new Date())}
    </time>
  );
}

/** When the run was created, with who created it under it. */
function CreatedCell({ run }: { run: RunSummary }) {
  const person = usePersonText();
  return (
    <>
      <ShortTime value={run.createdAt} className={styles.line} />
      <span className={styles.detail}>
        {person(run.createdBy, run.createdByDisplay ?? undefined)}
      </span>
    </>
  );
}

function QcCell({ run }: { run: RunSummary }) {
  const status = runQcStatus(run);
  return status ? (
    <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
  ) : (
    <None meaning="No results yet" />
  );
}

/** When results were imported and what became of them, or that none have arrived. */
function ResultsCell({ run }: { run: RunSummary }) {
  if (run.resultsImportedAt === null) return <span className={styles.none}>No results yet</span>;
  return (
    <>
      <span className={styles.line}>
        Imported <ShortTime value={run.resultsImportedAt} />
      </span>
      <span className={styles.detail}>{resultsDetail(run)}</span>
    </>
  );
}

/** Open or Closed, with the closing time under a closed run. */
function StateCell({ run }: { run: RunSummary }) {
  const status = runStatus(run.state);
  return (
    <>
      <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      {run.closedAt !== null && (
        <span className={styles.detail}>
          Closed <ShortTime value={run.closedAt} />
        </span>
      )}
    </>
  );
}

/**
 * The runs list in seven columns: the run (method and version, as its link), instrument,
 * positions by kind, QC, results, when it was created and by whom (the zone named once in
 * the header), and its state.
 */
export function runColumns(zone: string): readonly DataGridColumn<RunSummary>[] {
  return [
    {
      id: "run",
      header: "Run",
      identifier: true,
      cell: runName,
      sortValue: (run) => `${run.methodCode} ${String(run.methodVersion).padStart(6, "0")}`,
    },
    {
      id: "instrument",
      header: "Instrument",
      cell: (run) => run.instrumentName,
      sortValue: (run) => run.instrumentName,
    },
    {
      id: "positions",
      header: "Positions",
      cell: positionsText,
      sortValue: (run) => run.positionCount,
      wrap: true,
    },
    {
      id: "qc",
      header: "QC",
      cell: (run) => <QcCell run={run} />,
      sortValue: (run) => runQcStatus(run)?.label ?? "",
      width: 190,
    },
    {
      id: "results",
      header: "Results",
      cell: (run) => <ResultsCell run={run} />,
      sortValue: (run) => run.resultsImportedAt ?? "",
      wrap: true,
    },
    {
      id: "created",
      header: `Created (${zone})`,
      cell: (run) => <CreatedCell run={run} />,
      sortValue: (run) => run.createdAt,
      wrap: true,
    },
    {
      id: "state",
      header: "State",
      cell: (run) => <StateCell run={run} />,
      sortValue: (run) => run.state,
      width: 150,
      wrap: true,
    },
  ];
}
