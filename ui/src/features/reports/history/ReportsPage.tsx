import { useContext, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/Button";
import { DataGrid, type GridRowActions } from "@/components/DataGrid";
import { ErrorState } from "@/components/ErrorState";
import { FindField } from "@/components/FindField";
import { ListCount } from "@/components/ListLimit";
import { Page, PageHeader } from "@/components/Page";
import { QueryContent } from "@/components/QueryContent";
import { RefreshControl } from "@/components/RefreshControl";
import { Select } from "@/components/Select";
import { Toolbar } from "@/components/Toolbar";
import { type Choice, choiceOf, optionalText } from "@/lib/choices";
import { useCommandQuery, useHasCapability } from "@/lib/commands";
import { useFindParam } from "@/lib/findParam";
import { LabTimeZoneContext, zoneName } from "@/lib/format";
import { useOpenRecordPage } from "@/lib/recordSequence";
import { useClearSearchParams, useSearchParam } from "@/lib/searchParam";
import { useCursorPages } from "@/lib/useCursorPages";
import styles from "@/styles/layout.module.css";
import {
  COUNT_REPORTS,
  LIST_LIMIT,
  LIST_REPORTS,
  type ReportCounts,
  type ReportListFilter,
  type ReportSummary,
} from "../contract";
import { ExportDialog } from "../delivery/ExportDialog";
import { REPORT_FILTERS } from "../labels";
import { reportPath, reportTabPath, workspacePath } from "../paths";
import { reportColumns } from "./reportColumns";

/** The count each Show choice holds, as the engine counted it under the find text. */
const COUNT_OF: Record<ReportListFilter, (counts: ReportCounts) => number> = {
  all: (counts) => counts.all,
  current: (counts) => counts.current,
  not_delivered: (counts) => counts.undelivered,
  partial: (counts) => counts.partial,
  withdrawn: (counts) => counts.withdrawn,
};

/** The Show choices, each followed by its count in brackets once the engine has counted. */
function shownOptions(counts: ReportCounts | undefined): readonly Choice<ReportListFilter>[] {
  return counts
    ? REPORT_FILTERS.map(({ id, label }) => ({ id, label: `${label} (${COUNT_OF[id](counts)})` }))
    : REPORT_FILTERS;
}

/**
 * Released reports (REQ-RPT-002), latest release first: each with its patient, client, tests,
 * revision, availability, delivery and release time. Show says how many reports each choice
 * holds. The engine finds reports by report or accession number, patient, client or test, so
 * the find text may name a patient: each listing and count is an audited read. The filter and
 * the find text (`?q=`) stay in the address. Older releases load on request, a page at a
 * time, from where the engine's last page ended.
 */
export function ReportsPage() {
  const showAll = useClearSearchParams("filter", "q");
  const [filterParam, setFilter] = useSearchParam("filter");
  const filter = choiceOf(REPORT_FILTERS, filterParam) ?? "all";
  const [search, setSearch] = useFindParam();
  const searched = optionalText(search) ?? undefined;
  const counts = useCommandQuery<ReportCounts>(COUNT_REPORTS, { input: { search: searched } });
  const reports = useCursorPages<ReportSummary[]>(LIST_REPORTS, {
    key: { filter, search: searched },
    pageArgs: (cursor) => {
      const [beforeReleasedAt, beforeReportId] = cursor?.split("|") ?? [];
      return {
        input: { filter, search: searched, limit: LIST_LIMIT, beforeReleasedAt, beforeReportId },
      };
    },
    // The engine marks every row of a page that has older reports after it.
    nextCursor: (page) => {
      const last = page.at(-1);
      return page[0]?.hasMore && last ? `${last.releasedAt}|${last.reportId}` : undefined;
    },
  });
  const filtered = filter !== "all" || search !== "";
  const shown = reports.data?.pages.reduce((count, page) => count + page.length, 0);
  return (
    <Page layout="collection">
      <PageHeader title="Reports" />
      <Toolbar
        variant="collection"
        count={
          shown !== undefined && (
            <ListCount shown={shown} noun="reports" one="report" hasMore={reports.hasNextPage} />
          )
        }
      >
        <FindField
          label="Find reports by patient, client, accession, report number or test"
          placeholder="Patient, client, accession, report no., test"
          isWide
          value={search}
          onChange={setSearch}
        />
        <Select
          layout="inline"
          label="Show"
          name="filter"
          options={shownOptions(counts.data)}
          value={filter}
          onChange={(next) => setFilter(choiceOf(REPORT_FILTERS, next) ?? "all")}
        />
        <RefreshControl query={reports} />
      </Toolbar>
      {reports.hasNextPage && (
        <p className={styles.hint}>
          Latest release first; sorting applies to loaded reports. Load older reports to continue.
        </p>
      )}
      <QueryContent
        query={reports}
        what="reports"
        loadingRows={8}
        empty={{
          when: (data) => data.pages.every((page) => page.length === 0),
          // "Nothing released yet" differs from "the filter or search excludes everything".
          title: filtered ? "No report matches" : "No reports",
          description: filtered
            ? "No released report matches this filter and search."
            : "No report has been released yet.",
          action: filtered && <Button onPress={showAll}>Show all reports</Button>,
        }}
      >
        {() => <ReportList pages={reports} />}
      </QueryContent>
    </Page>
  );
}

/**
 * The loaded pages as one list, then "Load older reports" while the engine has more. A row
 * opens the report; its "⋯" menu opens it, exports the current revision (`deliver_reports`),
 * opens the report workspace (`release_reports`, not for a withdrawn report), the delivery
 * tab, and the audit trail (`view_audit`).
 */
function ReportList({ pages }: { pages: ReturnType<typeof useCursorPages<ReportSummary[]>> }) {
  const navigate = useNavigate();
  const open = useOpenRecordPage(reportPath, "Reports");
  const timeZone = useContext(LabTimeZoneContext);
  const columns = useMemo(() => reportColumns(zoneName(new Date(), timeZone)), [timeZone]);
  const canExport = useHasCapability("deliver_reports");
  const canRelease = useHasCapability("release_reports");
  const canAudit = useHasCapability("view_audit");
  const [exporting, setExporting] = useState<ReportSummary | null>(null);
  const rows = useMemo(
    () =>
      Array.from(
        new Map((pages.data?.pages.flat() ?? []).map((row) => [row.reportId, row])).values(),
      ),
    [pages.data],
  );
  const rowActions: GridRowActions<ReportSummary> = {
    label: (report) => report.reportNumber,
    hasItems: () => true,
    items: (report) => [
      { id: "open", label: "Open", onAction: () => open(report.reportId, []) },
      ...(canExport && report.availability === "current"
        ? [
            {
              id: "export",
              label: "Export PDF (current revision)",
              onAction: () => setExporting(report),
            },
          ]
        : []),
      ...(canRelease && report.availability !== "withdrawn"
        ? [
            {
              id: "workspace",
              label: "Open report workspace",
              onAction: () => navigate(workspacePath(report.specimenId)),
            },
          ]
        : []),
      {
        id: "delivery",
        label: "View delivery",
        onAction: () => navigate(reportTabPath(report.reportId, "delivery")),
      },
      ...(canAudit
        ? [
            {
              id: "audit",
              label: "View in audit trail",
              onAction: () =>
                navigate(
                  `/audit?${new URLSearchParams({ recordType: "report", recordId: report.reportId })}`,
                ),
            },
          ]
        : []),
    ],
  };
  return (
    <>
      <DataGrid
        label="Reports"
        columns={columns}
        rows={rows}
        getRowId={(row) => row.reportId}
        onRowAction={(report, order) => open(report.reportId, order)}
        rowActions={rowActions}
        fill
      />
      {pages.isFetchNextPageError && (
        <ErrorState title="Older reports could not be loaded" error={pages.error} />
      )}
      {pages.hasNextPage && (
        <Toolbar>
          <Button isPending={pages.isFetchingNextPage} onPress={() => void pages.fetchNextPage()}>
            Load older reports
          </Button>
        </Toolbar>
      )}
      {exporting && (
        <ExportDialog
          revisionId={exporting.latestRevisionId}
          reportNumber={exporting.reportNumber}
          onClose={() => setExporting(null)}
        />
      )}
    </>
  );
}
