import { DatabaseBackup, ExternalLink, FileCheck, History, ShieldCheck } from "lucide-react";
import { useCallback, useContext, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { DataGrid, type GridRowActions } from "@/components/DataGrid";
import { DetailLayout } from "@/components/DetailPanel";
import { QueryContent } from "@/components/QueryContent";
import type { ActionItem } from "@/components/RowActions";
import type { InstalledVersionView } from "@/generated/InstalledVersionView";
import { allowedActionItems } from "@/lib/allowedActions";
import { useCommandQuery, useHasCapability } from "@/lib/commands";
import { formatShortReceived, LabTimeZoneContext, zoneName } from "@/lib/format";
import { useOpenRecord } from "@/lib/openRecord";
import { openRecordPanel } from "@/lib/openRecordPanel";
import {
  ACCEPT_INSTALLED_VERSION,
  APPROVE_CONFIGURATION,
  BACKUP_RESTORE,
  LIST_INSTALLED_VERSIONS,
  MANAGE_CONFIGURATION,
} from "../contract";
import { AcceptVersionDialog } from "./AcceptVersionDialog";
import { openPath } from "./recordLinks";
import { NO_ROWS, NoMatches, RowViewToolbar, type ShowChoice, useRowView } from "./rowView";
import { VersionPanel } from "./VersionPanel";
import { approvalStamp, VERSION_STATUS_LABELS, versionColumns } from "./versionColumns";

const versionId = (row: InstalledVersionView) => row.version;

/**
 * The version's approval and its pre-update backup, for a version that has an approval: the
 * approval opens on Update approvals (`manage_configuration`), the backup on Backups → Runs
 * (`backup_restore`), each only for people who may open that page.
 */
function approvalItems(
  approval: InstalledVersionView["approval"],
  canSeeApprovals: boolean,
  canSeeBackups: boolean,
  navigate: (path: string) => void,
): ActionItem[] {
  if (!approval) return [];
  return [
    ...(canSeeApprovals
      ? [
          {
            id: "approval",
            label: "View update approval",
            icon: FileCheck,
            onAction: () =>
              navigate(openPath("/operations/versions/approvals", approval.approvalId)),
          },
        ]
      : []),
    ...(canSeeBackups
      ? [
          {
            id: "backup",
            label: "View pre-update backup",
            icon: DatabaseBackup,
            onAction: () => navigate(openPath("/operations/backups/runs", approval.preUpdateRunId)),
          },
        ]
      : []),
  ];
}
const ACCEPT = [{ id: ACCEPT_INSTALLED_VERSION, label: "Accept this version for clinical use" }];

const SHOW: readonly [
  ShowChoice<InstalledVersionView, string>,
  ...ShowChoice<InstalledVersionView, string>[],
] = [
  { id: "all", label: "All versions", keep: () => true },
  ...VERSION_STATUS_LABELS.map(({ id, label }) => ({
    id,
    label,
    keep: (row: InstalledVersionView) => row.status === id,
  })),
];

/**
 * The versions that have run, newest first (REQ-OPS-006, NFR-24), with Find (version or date)
 * and Show by status. A version opens in a side panel (`?open=` takes the version); the "⋯"
 * menu of each row opens it, shows its approval and pre-update backup, its audit trail, and
 * lets someone with `approve_configuration` accept the running version for clinical use.
 */
export function InstalledVersions() {
  const query = useCommandQuery<InstalledVersionView[]>(LIST_INSTALLED_VERSIONS);
  const record = useOpenRecord();
  const navigate = useNavigate();
  const zone = useContext(LabTimeZoneContext);
  const columns = useMemo(() => versionColumns(zoneName(new Date(), zone)), [zone]);
  const canAccept = useHasCapability(APPROVE_CONFIGURATION);
  const canSeeApprovals = useHasCapability(MANAGE_CONFIGURATION);
  const canSeeBackups = useHasCapability(BACKUP_RESTORE);
  const canAudit = useHasCapability("view_audit");
  const [accepting, setAccepting] = useState<InstalledVersionView | null>(null);
  const findFields = useCallback(
    (row: InstalledVersionView) => [
      row.version,
      ...[row.firstStartedAt, row.lastStartedAt, approvalStamp(row)?.at, row.acceptance?.at].map(
        (at) => (at ? formatShortReceived(at, zone, new Date()) : null),
      ),
    ],
    [zone],
  );
  const view = useRowView(query.data ?? NO_ROWS, SHOW, findFields);
  // Engine request: `allowedActions` on `InstalledVersionView` would replace this condition.
  const allowed = (row: InstalledVersionView) =>
    canAccept && row.status === "awaiting_acceptance" && row.running
      ? [ACCEPT_INSTALLED_VERSION]
      : [];
  const actionsOf = (row: InstalledVersionView) =>
    allowedActionItems(ACCEPT, allowed(row), () => setAccepting(row));
  const rowActions: GridRowActions<InstalledVersionView> = {
    label: (row) => `version ${row.version}`,
    hasItems: () => true,
    items: (row) => [
      {
        id: "open",
        label: "Open",
        icon: ExternalLink,
        onAction: () => record.open(row.version, []),
      },
      ...approvalItems(row.approval, canSeeApprovals, canSeeBackups, navigate),
      ...allowedActionItems(ACCEPT, allowed(row), () => setAccepting(row)).map((item) => ({
        ...item,
        icon: ShieldCheck,
      })),
      ...(canAudit
        ? [
            {
              id: "audit",
              label: "View in audit trail",
              icon: History,
              isSeparated: true,
              onAction: () =>
                navigate(
                  `/audit?${new URLSearchParams({ recordType: "app_version", recordId: row.version })}`,
                ),
            },
          ]
        : []),
    ],
  };
  const panel = openRecordPanel(
    record,
    query.data,
    versionId,
    (version) => (
      <VersionPanel
        version={version}
        actions={actionsOf(version)}
        onClose={record.close}
        onPrevious={record.previous}
        onNext={record.next}
      />
    ),
    <p>No such version has run.</p>,
  );
  return (
    <>
      <DetailLayout panel={panel}>
        {query.isSuccess && (
          <RowViewToolbar
            view={view}
            choices={SHOW}
            noun={["installed versions", "installed version"]}
            placeholder="Version or date"
            summary={VERSION_STATUS_LABELS.map(
              ({ id, label }) => `${label} (${view.counts[id]})`,
            ).join(" · ")}
          />
        )}
        <QueryContent
          query={query}
          what="installed versions"
          loadingRows={4}
          empty={{
            when: (rows) => rows.length === 0,
            title: "No versions recorded",
            description: "Each version of the app is recorded the first time it starts.",
          }}
        >
          {() =>
            view.shown.length === 0 ? (
              <NoMatches view={view} noun="installed versions" />
            ) : (
              <DataGrid
                label="Installed versions"
                columns={columns}
                rows={view.shown}
                getRowId={versionId}
                openRowId={record.openId}
                onOrderChange={record.followOrder}
                onRowAction={(row, order) => record.open(row.version, order)}
                rowActions={rowActions}
                fill
              />
            )
          }
        </QueryContent>
      </DetailLayout>
      {accepting && (
        <AcceptVersionDialog version={accepting.version} onClose={() => setAccepting(null)} />
      )}
    </>
  );
}
