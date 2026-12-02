import { useContext, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/Button";
import { DataGrid, type GridRowActions } from "@/components/DataGrid";
import { EmptyState } from "@/components/EmptyState";
import { NoResults } from "@/components/FindField";
import { ListCount } from "@/components/ListLimit";
import { Page, PageHeader } from "@/components/Page";
import { QueryContent } from "@/components/QueryContent";
import { RefreshControl } from "@/components/RefreshControl";
import { Toolbar } from "@/components/Toolbar";
import type { RunCounts } from "@/generated/RunCounts";
import type { RunSummary } from "@/generated/RunSummary";
import { useCommandPages, useCommandQuery, useHasCapability } from "@/lib/commands";
import { LabTimeZoneContext, zoneName } from "@/lib/format";
import { useOpenRecordPage } from "@/lib/recordSequence";
import { COUNT_RUNS, LIST_RUNS, MANAGE_QUALITY, PERFORM_ANALYSIS } from "../contract";
import { RUNS_LIST, runPath, runQcPath, WORKLIST_PATH } from "../paths";
import { CloseRunDialog } from "./CloseRunDialog";
import { runColumns, runName } from "./runColumns";
import { RunFilterControls, useRunFilters } from "./runFilters";

const RUN_LIMIT = 200;

/**
 * Runs newest first, for analysts (REQ-ANA-001): each run named by its method and version,
 * with its positions by kind, QC, results, creation and state, all from stored facts. The
 * engine finds runs by method, instrument, container label or accession number and counts the
 * open and closed ones under the instrument, method and find filters. The filters stay in the
 * address. Other analysts start and close runs, so the list refreshes on request.
 */
export function RunsPage() {
  const navigate = useNavigate();
  const filters = useRunFilters();
  const { shown, instrumentId, methodCode, searched } = filters;
  const counts = useCommandQuery<RunCounts>(COUNT_RUNS, {
    input: { instrumentId, methodCode, search: searched },
  });
  const runs = useCommandPages<RunSummary, string>(LIST_RUNS, {
    key: { shown, instrumentId, methodCode, search: searched },
    pageArgs: (afterRunId) => ({
      input: {
        state: shown === "all" ? undefined : shown,
        instrumentId,
        methodCode,
        search: searched,
        afterRunId,
        limit: RUN_LIMIT,
      },
    }),
    nextCursor: (page) => (page.length === RUN_LIMIT ? page.at(-1)?.runId : undefined),
  });
  const rows = useMemo(() => runs.data?.pages.flat() ?? [], [runs.data]);
  return (
    <Page layout="collection">
      <PageHeader
        title={RUNS_LIST.label}
        actions={
          <Button variant="primary" onPress={() => navigate(WORKLIST_PATH)}>
            Go to worklist
          </Button>
        }
      />
      <Toolbar
        variant="collection"
        count={
          runs.isSuccess && (
            <ListCount shown={rows.length} noun="runs" one="run" hasMore={runs.hasNextPage} />
          )
        }
      >
        <RunFilterControls filters={filters} counts={counts.data} />
        <RefreshControl query={runs} />
      </Toolbar>
      <QueryContent query={runs} what="runs" loadingRows={8}>
        {() =>
          rows.length > 0 ? (
            <RunList rows={rows} />
          ) : searched ? (
            <NoResults noun="runs" query={searched} onClear={() => filters.setSearch("")} />
          ) : (
            <EmptyState title="No runs" description="No runs match this filter." />
          )
        }
      </QueryContent>
      {runs.hasNextPage && (
        <Button isPending={runs.isFetchingNextPage} onPress={() => void runs.fetchNextPage()}>
          Load older runs
        </Button>
      )}
    </Page>
  );
}

/**
 * The runs shown; a click or Enter on a row opens the run, with Previous and Next. The "⋯"
 * menu repeats the run page's actions, offered by what the engine allows the run and what
 * the session may do: Open, QC review (`manage_quality`), Open worklist (`perform_analysis`),
 * Close run, and View in audit trail (`view_audit`).
 */
function RunList({ rows }: { rows: readonly RunSummary[] }) {
  const navigate = useNavigate();
  const open = useOpenRecordPage(runPath, RUNS_LIST.label);
  const timeZone = useContext(LabTimeZoneContext);
  const columns = useMemo(() => runColumns(zoneName(new Date(), timeZone)), [timeZone]);
  const canReviewQc = useHasCapability(MANAGE_QUALITY);
  const canUseWorklist = useHasCapability(PERFORM_ANALYSIS);
  const canAudit = useHasCapability("view_audit");
  const [closing, setClosing] = useState<RunSummary | null>(null);
  const rowActions: GridRowActions<RunSummary> = {
    label: runName,
    hasItems: () => true,
    items: (run) => [
      { id: "open", label: "Open", onAction: () => open(run.runId, []) },
      ...(canReviewQc
        ? [{ id: "qc", label: "QC review", onAction: () => navigate(runQcPath(run.runId)) }]
        : []),
      ...(canUseWorklist
        ? [
            {
              id: "worklist",
              label: "Open worklist",
              onAction: () =>
                navigate(
                  `${WORKLIST_PATH}?${new URLSearchParams({ method: run.methodId, version: run.methodVersionId })}`,
                ),
            },
          ]
        : []),
      ...(run.allowedActions.includes("close_run")
        ? [{ id: "close", label: "Close run", onAction: () => setClosing(run) }]
        : []),
      ...(canAudit
        ? [
            {
              id: "audit",
              label: "View in audit trail",
              onAction: () =>
                navigate(
                  `/audit?${new URLSearchParams({ recordType: "run", recordId: run.runId })}`,
                ),
            },
          ]
        : []),
    ],
  };
  return (
    <>
      <DataGrid
        label="Runs"
        columns={columns}
        rows={rows}
        getRowId={(run) => run.runId}
        onRowAction={(run, order) => open(run.runId, order)}
        rowActions={rowActions}
        fill
      />
      {closing && <CloseRunDialog run={closing} onClose={() => setClosing(null)} />}
    </>
  );
}
