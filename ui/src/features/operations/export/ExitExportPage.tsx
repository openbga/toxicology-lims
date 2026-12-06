import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { DataGrid, type GridRowActions } from "@/components/DataGrid";
import { DetailLayout } from "@/components/DetailPanel";
import { ListLimit, withinLimit } from "@/components/ListLimit";
import { Page, PageHeader } from "@/components/Page";
import { QueryContent } from "@/components/QueryContent";
import type { ExitExportOverview } from "@/generated/ExitExportOverview";
import type { ExitExportView } from "@/generated/ExitExportView";
import type { LimitInput } from "@/generated/LimitInput";
import { useCommandQuery, useHasCapability } from "@/lib/commands";
import { formatShortReceived, LabTimeZoneContext, zoneName } from "@/lib/format";
import { useOpenRecord } from "@/lib/openRecord";
import { openRecordPanel } from "@/lib/openRecordPanel";
import { EXPORT, GET_EXIT_EXPORT_OVERVIEW, LIST_EXIT_EXPORTS, LIST_LIMIT } from "../contract";
import { isUnfinished, useJobQuery } from "../useJobQuery";
import { ExitExportDialog } from "./ExitExportDialog";
import { ExitExportPanel } from "./ExitExportPanel";
import { ExitExportSummary } from "./ExitExportSummary";
import { exitExportColumns } from "./exitExportColumns";
import { useExitExportActions } from "./useExitExportActions";

const exportId = (row: ExitExportView) => row.exportId;

/**
 * The exit export (REQ-OPS-010, NFR-12): all of the laboratory's data as a plain folder
 * package it can take to another system. A summary says when the last export was made and
 * what has changed since; the list shows each export as the engine reports it, newest first
 * up to a limit, and says when older ones exist. An export opens in a side panel (`?open=`
 * takes its ID) with its package name, SHA-256 and folder in full.
 */
export function ExitExportPage() {
  // One more than shown, so the list can say that more exist.
  const input: LimitInput = { limit: LIST_LIMIT + 1 };
  const query = useJobQuery<ExitExportView[]>(LIST_EXIT_EXPORTS, { input }, (rows) =>
    rows.some((row) => isUnfinished(row.state)),
  );
  const overview = useCommandQuery<ExitExportOverview>(GET_EXIT_EXPORT_OVERVIEW);
  // "Since then" counts what happened after the last export: ask again once a running
  // export finishes (a request refreshes it through the command's invalidation).
  const unfinished = query.data?.some((row) => isUnfinished(row.state)) ?? false;
  const wasUnfinished = useRef(false);
  const refetchOverview = overview.refetch;
  useEffect(() => {
    if (wasUnfinished.current && !unfinished) void refetchOverview();
    wasUnfinished.current = unfinished;
  }, [unfinished, refetchOverview]);
  const { rows, hasMore } = useMemo(() => withinLimit(query.data ?? [], LIST_LIMIT), [query.data]);
  const canExport = useHasCapability(EXPORT);
  const [exporting, setExporting] = useState(false);
  const record = useOpenRecord();
  const actions = useExitExportActions();
  const zone = useContext(LabTimeZoneContext);
  const columns = useMemo(() => exitExportColumns(zoneName(new Date(), zone)), [zone]);
  const rowActions: GridRowActions<ExitExportView> = {
    label: (row) => `exit export ${formatShortReceived(row.requestedAt, zone, new Date())}`,
    hasItems: () => true,
    items: (row) => actions.menu(row, () => record.open(row.exportId, [])),
  };
  const panel = openRecordPanel(
    record,
    query.data,
    exportId,
    (row) => (
      <ExitExportPanel
        row={row}
        actions={actions}
        onClose={record.close}
        onPrevious={record.previous}
        onNext={record.next}
      />
    ),
    <p>No such exit export was found.</p>,
  );
  return (
    <Page layout="collection">
      <PageHeader
        title="Exit export"
        description="A complete copy of the laboratory's data in an open, documented format, for leaving this app or keeping an independent copy."
        actions={
          canExport && (
            <Button variant="primary" onPress={() => setExporting(true)}>
              Export all data
            </Button>
          )
        }
      />
      {query.isSuccess && <ExitExportSummary last={query.data[0]} overview={overview.data} />}
      {query.isSuccess && (
        <ListLimit variant="summary" shown={rows.length} end="newest" hasMore={hasMore} />
      )}
      <DetailLayout panel={panel}>
        <QueryContent
          query={query}
          what="exit exports"
          loadingRows={4}
          empty={{
            when: (rows) => rows.length === 0,
            title: "No exit exports",
            description: "No one has exported all data from this installation.",
          }}
        >
          {() => (
            <DataGrid
              label="Exit exports"
              columns={columns}
              rows={rows}
              getRowId={exportId}
              openRowId={record.openId}
              onOrderChange={record.followOrder}
              onRowAction={(row, order) => record.open(row.exportId, order)}
              rowActions={rowActions}
              fill
            />
          )}
        </QueryContent>
      </DetailLayout>
      {exporting && <ExitExportDialog onClose={() => setExporting(false)} />}
    </Page>
  );
}
