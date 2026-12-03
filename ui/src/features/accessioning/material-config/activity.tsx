import { useContext, useMemo, useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/Button";
import type { DataGridColumn } from "@/components/DataGrid";
import { QueryContent } from "@/components/QueryContent";
import { StatusBadge } from "@/components/StatusBadge";
import { Timestamp } from "@/components/Timestamp";
import { useToast } from "@/components/Toast";
import type { LabelPrinterView } from "@/generated/LabelPrinterView";
import type { LocationActivity } from "@/generated/LocationActivity";
import type { OpenExcursion } from "@/generated/OpenExcursion";
import type { PrinterActivity } from "@/generated/PrinterActivity";
import type { PrinterJob } from "@/generated/PrinterJob";
import type { StorageLocationView } from "@/generated/StorageLocationView";
import type { StoredContainer } from "@/generated/StoredContainer";
import type { TestLabelResult } from "@/generated/TestLabelResult";
import { useCommandMutation, useCommandQuery } from "@/lib/commands";
import {
  calendarDayToday,
  formatShortReceived,
  LabTimeZoneContext,
  labDayStart,
  useFormatTime,
} from "@/lib/format";
import styles from "./activity.module.css";
import { EXCURSIONS_PATH } from "./setupParts";

/** How often the activity counts are asked for again. */
const ACTIVITY_POLL_MS = 60_000;
/** Rows a panel list shows before "Show all". */
export const PANEL_ROWS = 10;

/** Printer activity by printer ID: the last label handed off and today's failures. */
export function usePrinterActivity(): Map<string, PrinterActivity> {
  const zone = useContext(LabTimeZoneContext);
  const since = labDayStart(calendarDayToday(new Date(), zone), zone);
  const activity = useCommandQuery<PrinterActivity[]>(
    "list_printer_activity",
    { input: { since } },
    { enabled: since !== null, refetchInterval: ACTIVITY_POLL_MS },
  );
  return useMemo(
    () => new Map((activity.data ?? []).map((row) => [row.printerId, row])),
    [activity.data],
  );
}

/** Location counts by location ID: containers stored now and open excursions. */
export function useLocationActivity(): Map<string, LocationActivity> {
  const activity = useCommandQuery<LocationActivity[]>("list_location_activity", undefined, {
    refetchInterval: ACTIVITY_POLL_MS,
  });
  return useMemo(
    () => new Map((activity.data ?? []).map((row) => [row.locationId, row])),
    [activity.data],
  );
}

/** What a failed label job's error code means, in words; an unknown code is shown as it is. */
const FAILURES: Record<string, string> = {
  connect_timeout: "Printer did not answer",
  connection_refused: "Printer refused the connection",
  printer_inactive: "Printer is retired",
  printer_misconfigured: "Printer address is wrong",
  printer_unavailable: "Printer is not available",
  invalid_queue: "Queue name is not valid",
  render_failed: "Label could not be made",
};

export const failureText = (code: string | null) => (code && FAILURES[code]) || code || "error";

/**
 * The printer's last label job: when it ended, and a red "Failed – reason" when it failed, so a
 * failure is not hidden behind "No print yet". `detail` adds the reason in words.
 */
export function LastPrint({
  activity,
  detail,
}: {
  activity: PrinterActivity | undefined;
  detail?: boolean;
}) {
  const zone = useContext(LabTimeZoneContext);
  const formatTime = useFormatTime();
  if (!activity) return null;
  if (activity.lastPrintAt === null) return "No print yet";
  if (activity.lastPrintOutcome !== "failed")
    return <Timestamp value={activity.lastPrintAt} short />;
  if (detail) {
    // In the panel the reason is in the badge and the time sits under it.
    return (
      <span className={styles.lastPrintStacked}>
        <StatusBadge tone="danger">{`Failed – ${failureText(activity.lastPrintError)}`}</StatusBadge>
        <span className={styles.lastPrintTime}>
          <Timestamp value={activity.lastPrintAt} short />
        </span>
      </span>
    );
  }
  // In the list the time is inside the badge, on one line.
  const short = formatShortReceived(activity.lastPrintAt, zone, new Date());
  return (
    <span className={styles.lastPrint} title={formatTime(activity.lastPrintAt)}>
      <StatusBadge tone="danger">{`Failed · ${short}`}</StatusBadge>
    </span>
  );
}

/** When a label was last handed off to the printer, or Never. */
export function LastHandedOff({ activity }: { activity: PrinterActivity | undefined }) {
  if (!activity) return null;
  return activity.lastHandedOffAt === null ? (
    "Never"
  ) : (
    <Timestamp value={activity.lastHandedOffAt} short />
  );
}

/** Failed jobs today: a yellow badge when there are some, a gray 0 otherwise. */
export function FailedToday({ activity }: { activity: PrinterActivity | undefined }) {
  if (!activity) return null;
  return activity.failedToday > 0 ? (
    <StatusBadge tone="warning">{String(activity.failedToday)}</StatusBadge>
  ) : (
    "0"
  );
}

/** The two printer columns that need the activity counts. */
export function activityColumns(
  activity: Map<string, PrinterActivity>,
): DataGridColumn<LabelPrinterView>[] {
  return [
    {
      id: "lastPrint",
      header: "Last print",
      width: 210,
      cell: (row) => <LastPrint activity={activity.get(row.printerId)} />,
      sortValue: (row) => activity.get(row.printerId)?.lastPrintAt ?? "",
    },
    {
      id: "failedToday",
      header: "Failed today",
      cell: (row) => <FailedToday activity={activity.get(row.printerId)} />,
      sortValue: (row) => activity.get(row.printerId)?.failedToday ?? 0,
    },
  ];
}

/**
 * The two location columns: containers stored now, a link that opens the location's panel with
 * its contents, and open excursions, a yellow "N open" link to Storage excursions, or a dash.
 */
export function locationActivityColumns(
  activity: Map<string, LocationActivity>,
  open: (row: StorageLocationView) => void,
): DataGridColumn<StorageLocationView>[] {
  return [
    {
      id: "containersHere",
      header: "Containers here",
      cell: (row) => {
        const here = activity.get(row.locationId)?.containersHere;
        if (here === undefined) return null;
        return here > 0 ? (
          <button
            type="button"
            className={styles.countLink}
            onClick={(event) => {
              event.stopPropagation();
              open(row);
            }}
          >
            {here}
          </button>
        ) : (
          "—"
        );
      },
      sortValue: (row) => activity.get(row.locationId)?.containersHere ?? 0,
    },
    {
      id: "openExcursions",
      header: "Open excursions",
      cell: (row) => {
        const count = activity.get(row.locationId)?.openExcursions;
        if (count === undefined) return null;
        return count > 0 ? (
          <Link to={EXCURSIONS_PATH}>
            <StatusBadge tone="warning">{`${count} open`}</StatusBadge>
          </Link>
        ) : (
          "—"
        );
      },
      sortValue: (row) => activity.get(row.locationId)?.openExcursions ?? 0,
    },
  ];
}

const JOB_KINDS: Record<string, string> = { print: "Print", reprint: "Reprint" };

/** A job's outcome as a badge: failed is red, handed off is green, no outcome yet is gray. */
function JobOutcome({ job }: { job: PrinterJob }) {
  if (job.outcome === null) return <StatusBadge tone="neutral">Waiting</StatusBadge>;
  return job.outcome === "handed_off" ? (
    <StatusBadge tone="success">Handed off</StatusBadge>
  ) : (
    <StatusBadge tone="danger">Failed</StatusBadge>
  );
}

/**
 * The printer's newest label jobs, each with its kind, the label code of its container and its
 * outcome. The codes identify samples, so the list needs the accession or manage quality
 * authority and reading it is audited.
 */
export function RecentLabelJobs({ printerId, canSee }: { printerId: string; canSee: boolean }) {
  const jobs = useCommandQuery<PrinterJob[]>(
    "list_printer_jobs",
    { input: { printerId, limit: PANEL_ROWS } },
    { enabled: canSee },
  );
  if (!canSee) return null;
  return (
    <section aria-label="Recent label jobs" className={styles.jobs}>
      <h3 className={styles.jobsHeading}>Recent label jobs</h3>
      <QueryContent
        query={jobs}
        what="label jobs"
        empty={{
          when: (rows) => rows.length === 0,
          title: "No label jobs",
          description: "No label has been sent to this printer yet.",
        }}
      >
        {(rows) => (
          <>
            <ul className={styles.jobList}>
              {rows.map((job) => (
                <li key={job.jobId} className={styles.job}>
                  <JobOutcome job={job} />
                  <span>
                    {JOB_KINDS[job.kind] ?? job.kind} {job.labelCode}
                    {job.errorCode && <span className={styles.jobCode}> · {job.errorCode}</span>}
                  </span>
                  <Timestamp value={job.requestedAt} short />
                </li>
              ))}
            </ul>
            <p className={styles.jobsNote}>A handed-off job does not prove a label printed.</p>
          </>
        )}
      </QueryContent>
    </section>
  );
}

interface LocationContentsProps {
  locationId: string;
  containersHere: number;
  canSee: boolean;
}

/** The most rows "View all" asks for. */
const ALL_CONTAINERS = 100;

/**
 * The location's open excursions, with a link to Storage excursions, and the containers stored
 * there now, most recently moved first: ten of them, then "+N more", and "View all" for up to a
 * hundred.
 */
export function LocationContents({ locationId, containersHere, canSee }: LocationContentsProps) {
  const [all, setAll] = useState(false);
  const excursions = useCommandQuery<OpenExcursion[]>(
    "list_location_excursions",
    { input: { locationId, limit: PANEL_ROWS } },
    { enabled: canSee },
  );
  const containers = useCommandQuery<StoredContainer[]>(
    "list_location_containers",
    { input: { locationId, limit: all ? ALL_CONTAINERS : PANEL_ROWS } },
    { enabled: canSee },
  );
  if (!canSee) return null;
  return (
    <>
      <section aria-label="Open excursions" className={styles.panelSection}>
        <div className={styles.panelHeading}>
          <h3 className={styles.panelTitle}>Open excursions</h3>
          <Link to={EXCURSIONS_PATH}>View storage excursions</Link>
        </div>
        <QueryContent query={excursions} what="open excursions">
          {(rows) =>
            rows.length === 0 ? (
              <p className={styles.panelNote}>No excursion here is waiting for an assessment.</p>
            ) : (
              <ul className={styles.panelRows}>
                {rows.map((excursion) => (
                  <li key={excursion.excursionId} className={styles.excursionRow}>
                    <StatusBadge tone="warning">Open</StatusBadge>
                    <span>{excursion.description}</span>
                    <Timestamp value={excursion.observedFrom} short />
                  </li>
                ))}
              </ul>
            )
          }
        </QueryContent>
      </section>
      <section aria-label="Containers here" className={styles.panelSection}>
        <div className={styles.panelHeading}>
          <h3 className={styles.panelTitle}>Containers here ({containersHere})</h3>
          {containersHere > PANEL_ROWS && (
            <button type="button" className={styles.countLink} onClick={() => setAll(!all)}>
              {all ? "Show fewer" : "View all"}
            </button>
          )}
        </div>
        <QueryContent query={containers} what="stored containers">
          {(rows) =>
            rows.length === 0 ? (
              <p className={styles.panelNote}>No container is stored at this location now.</p>
            ) : (
              <>
                <ul className={styles.panelRows}>
                  {rows.map((container) => (
                    <li key={container.containerId} className={styles.containerRow}>
                      <span>
                        <span className={styles.code}>{container.labelCode}</span>{" "}
                        {container.accessionNumber}
                      </span>
                      <span className={styles.panelNote}>
                        since <Timestamp value={container.movedAt} short />
                      </span>
                    </li>
                  ))}
                </ul>
                {containersHere > rows.length && (
                  <p className={styles.panelNote}>+{containersHere - rows.length} more</p>
                )}
              </>
            )
          }
        </QueryContent>
      </section>
    </>
  );
}

/**
 * Sends a synthetic label, with no container or patient on it, to the printer, to check it
 * before real work. It is not a label job, so it is not counted in Last print or Failed
 * today; the audit trail records the request and what became of it.
 */
export function PrintTestLabelButton({ printer }: { printer: LabelPrinterView }) {
  const toast = useToast();
  const send = useCommandMutation<TestLabelResult, { input: { printerId: string } }>(
    "print_test_label",
    { invalidates: [] },
  );
  return (
    <Button
      isPending={send.isPending}
      isDisabled={!printer.active}
      onPress={() =>
        send.mutate(
          { input: { printerId: printer.printerId } },
          {
            onSuccess: (result) =>
              toast.show(
                result.outcome === "handed_off"
                  ? {
                      tone: "success",
                      title: `Test label sent to ${printer.code}`,
                      description: "The printer or its queue took it. Check that a label came out.",
                    }
                  : {
                      tone: "warning",
                      title: `Test label not sent to ${printer.code}`,
                      description: `The printer did not take it (${result.errorCode ?? "error"}).`,
                    },
              ),
          },
        )
      }
    >
      Print test label
    </Button>
  );
}
