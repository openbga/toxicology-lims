import { useContext, useMemo } from "react";
import { Link } from "react-router";
import { Button } from "@/components/Button";
import type { DataGridColumn } from "@/components/DataGrid";
import { QueryContent } from "@/components/QueryContent";
import { StatusBadge } from "@/components/StatusBadge";
import { Timestamp } from "@/components/Timestamp";
import { useToast } from "@/components/Toast";
import type { LabelJobView } from "@/generated/LabelJobView";
import type { LabelPrinterView } from "@/generated/LabelPrinterView";
import type { LocationActivity } from "@/generated/LocationActivity";
import type { OpenExcursion } from "@/generated/OpenExcursion";
import type { PrinterActivity } from "@/generated/PrinterActivity";
import type { StorageLocationView } from "@/generated/StorageLocationView";
import type { StoredContainer } from "@/generated/StoredContainer";
import type { TestLabelResult } from "@/generated/TestLabelResult";
import { useCommandMutation, useCommandQuery } from "@/lib/commands";
import { calendarDayToday, LabTimeZoneContext, labDayStart } from "@/lib/format";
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

/** "No print yet" before a printer's first label, else when the last was handed off. */
export function LastPrint({ activity }: { activity: PrinterActivity | undefined }) {
  if (!activity) return null;
  return activity.lastPrintAt === null ? (
    "No print yet"
  ) : (
    <Timestamp value={activity.lastPrintAt} short />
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
      cell: (row) => <LastPrint activity={activity.get(row.printerId)} />,
      sortValue: (row) => activity.get(row.printerId)?.lastPrintAt ?? "",
      width: 150,
    },
    {
      id: "failedToday",
      header: "Failed today",
      cell: (row) => <FailedToday activity={activity.get(row.printerId)} />,
      sortValue: (row) => activity.get(row.printerId)?.failedToday ?? 0,
      width: 130,
    },
  ];
}

/** The two location columns: containers stored now and open excursions, the latter a link. */
export function locationActivityColumns(
  activity: Map<string, LocationActivity>,
): DataGridColumn<StorageLocationView>[] {
  return [
    {
      id: "containersHere",
      header: "Containers here",
      cell: (row) => activity.get(row.locationId)?.containersHere ?? null,
      sortValue: (row) => activity.get(row.locationId)?.containersHere ?? 0,
      width: 150,
    },
    {
      id: "openExcursions",
      header: "Open excursions",
      cell: (row) => {
        const open = activity.get(row.locationId)?.openExcursions;
        if (open === undefined) return null;
        return open > 0 ? (
          <Link to={EXCURSIONS_PATH}>
            <StatusBadge tone="warning">{String(open)}</StatusBadge>
          </Link>
        ) : (
          "0"
        );
      },
      sortValue: (row) => activity.get(row.locationId)?.openExcursions ?? 0,
      width: 150,
    },
  ];
}

const JOB_KINDS: Record<string, string> = { print: "Print", reprint: "Reprint" };

/** The printer's newest label jobs, with their outcomes. */
export function RecentLabelJobs({ printerId }: { printerId: string }) {
  const jobs = useCommandQuery<LabelJobView[]>("list_printer_jobs", {
    input: { printerId, limit: PANEL_ROWS },
  });
  return (
    <section aria-label="Recent label jobs">
      <h3>Recent label jobs</h3>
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
          <ul>
            {rows.map((job) => (
              <li key={job.jobId}>
                <Timestamp value={job.requestedAt} short /> · {JOB_KINDS[job.kind] ?? job.kind} ·{" "}
                {job.outcome === null
                  ? "Waiting"
                  : job.outcome === "handed_off"
                    ? "Handed off"
                    : `Failed (${job.errorCode ?? "error"})`}
              </li>
            ))}
          </ul>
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

/** The location's open excursions and the containers stored there now, newest first. */
export function LocationContents({ locationId, containersHere, canSee }: LocationContentsProps) {
  const excursions = useCommandQuery<OpenExcursion[]>(
    "list_location_excursions",
    { input: { locationId, limit: PANEL_ROWS } },
    { enabled: canSee },
  );
  const containers = useCommandQuery<StoredContainer[]>(
    "list_location_containers",
    { input: { locationId, limit: PANEL_ROWS } },
    { enabled: canSee },
  );
  if (!canSee) return null;
  return (
    <>
      <section aria-label="Open excursions">
        <h3>Open excursions</h3>
        <QueryContent
          query={excursions}
          what="open excursions"
          empty={{
            when: (rows) => rows.length === 0,
            title: "No open excursion",
            description: "No excursion at this location is waiting for an assessment.",
          }}
        >
          {(rows) => (
            <ul>
              {rows.map((excursion) => (
                <li key={excursion.excursionId}>
                  <Timestamp value={excursion.observedFrom} short /> · {excursion.description}
                </li>
              ))}
            </ul>
          )}
        </QueryContent>
        <Link to={EXCURSIONS_PATH}>View storage excursions</Link>
      </section>
      <section aria-label="Containers stored here">
        <h3>Containers stored here</h3>
        <QueryContent
          query={containers}
          what="stored containers"
          empty={{
            when: (rows) => rows.length === 0,
            title: "Nothing stored here",
            description: "No container is stored at this location now.",
          }}
        >
          {(rows) => (
            <>
              <ul>
                {rows.map((container) => (
                  <li key={container.containerId}>
                    {container.labelCode} · {container.accessionNumber} · moved{" "}
                    <Timestamp value={container.movedAt} short />
                  </li>
                ))}
              </ul>
              {containersHere > rows.length && (
                <p>
                  Showing the {rows.length} most recently moved of {containersHere}.
                </p>
              )}
            </>
          )}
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
