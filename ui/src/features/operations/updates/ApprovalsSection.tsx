import { Ban, ExternalLink, History, PackageCheck } from "lucide-react";
import { useContext, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/Button";
import { DataGrid, type GridRowActions } from "@/components/DataGrid";
import { DetailLayout } from "@/components/DetailPanel";
import { QueryContent } from "@/components/QueryContent";
import { ReasonConfirmDialog } from "@/components/ReasonConfirmDialog";
import type { UpdateApprovalView } from "@/generated/UpdateApprovalView";
import type { WithdrawUpdateApprovalInput } from "@/generated/WithdrawUpdateApprovalInput";
import { allowedActionItems, type OfferedAction } from "@/lib/allowedActions";
import { useCommandMutation, useCommandQuery, useHasCapability } from "@/lib/commands";
import { LabTimeZoneContext, zoneName } from "@/lib/format";
import { useOpenRecord } from "@/lib/openRecord";
import { openRecordPanel } from "@/lib/openRecordPanel";
import { LIST_UPDATE_APPROVALS, VERSION_QUERIES, WITHDRAW_UPDATE_APPROVAL } from "../contract";
import { ApprovalPanel } from "./ApprovalPanel";
import { approvalColumns, isPending } from "./approvalColumns";
import { RecordApprovalDialog } from "./RecordApprovalDialog";
import { openPath } from "./recordLinks";
import { NO_ROWS, NoMatches, RowViewToolbar, type ShowChoice, useRowView } from "./rowView";

const approvalId = (row: UpdateApprovalView) => row.approvalId;
const ACTIONS: readonly OfferedAction<typeof WITHDRAW_UPDATE_APPROVAL>[] = [
  { id: WITHDRAW_UPDATE_APPROVAL, label: "Withdraw approval", variant: "danger" },
];
/** Interim: `isPending` stands in for the engine's `allowedActions`. */
const allowed = (approval: UpdateApprovalView) =>
  isPending(approval) ? [WITHDRAW_UPDATE_APPROVAL] : [];

const SHOW: readonly [
  ShowChoice<UpdateApprovalView, string>,
  ...ShowChoice<UpdateApprovalView, string>[],
] = [
  { id: "all", label: "All approvals", keep: () => true },
  { id: "installed", label: "Installed", keep: (row) => row.installed && !row.withdrawn },
  { id: "pending", label: "Not yet installed", keep: isPending },
  { id: "withdrawn", label: "Withdrawn", keep: (row) => row.withdrawn !== null },
];

/** What Find searches: the version and the package's file name. */
const findFields = (row: UpdateApprovalView) => [row.version, row.packageFileName];

/**
 * Every update approval, newest first (REQ-OPS-006, design brief §7), for people with
 * `manage_configuration`, with Find (version or file name) and Show by status. An approval
 * opens in a side panel and can be withdrawn there, or from the row's "⋯" menu, until a run of
 * its version starts; the menu also opens the installed version and the audit trail.
 */
export function ApprovalsSection() {
  const query = useCommandQuery<UpdateApprovalView[]>(LIST_UPDATE_APPROVALS);
  const record = useOpenRecord();
  const navigate = useNavigate();
  const zone = useContext(LabTimeZoneContext);
  const columns = useMemo(() => approvalColumns(zoneName(new Date(), zone)), [zone]);
  const canAudit = useHasCapability("view_audit");
  const view = useRowView(query.data ?? NO_ROWS, SHOW, findFields);
  const [withdrawing, setWithdrawing] = useState<UpdateApprovalView | null>(null);
  const [recording, setRecording] = useState(false);
  const actionsOf = (approval: UpdateApprovalView) =>
    allowedActionItems(ACTIONS, allowed(approval), () => setWithdrawing(approval));
  const rowActions: GridRowActions<UpdateApprovalView> = {
    label: (row) => `approval of version ${row.version}`,
    hasItems: () => true,
    items: (row) => [
      {
        id: "open",
        label: "Open",
        icon: ExternalLink,
        onAction: () => record.open(row.approvalId, []),
      },
      ...(row.installed && !row.withdrawn
        ? [
            {
              id: "installed",
              label: "View installed version",
              icon: PackageCheck,
              onAction: () => navigate(openPath("/operations/versions/installed", row.version)),
            },
          ]
        : []),
      ...allowedActionItems(ACTIONS, allowed(row), () => setWithdrawing(row)).map((item) => ({
        ...item,
        icon: Ban,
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
                  `/audit?${new URLSearchParams({ recordType: "update_approval", recordId: row.approvalId })}`,
                ),
            },
          ]
        : []),
    ],
  };
  const panel = openRecordPanel(
    record,
    query.data,
    approvalId,
    (approval) => (
      <ApprovalPanel
        approval={approval}
        actions={actionsOf(approval)}
        onClose={record.close}
        onPrevious={record.previous}
        onNext={record.next}
      />
    ),
    <p>This update approval does not exist.</p>,
  );
  return (
    <>
      <DetailLayout panel={panel}>
        {query.isSuccess && (
          <RowViewToolbar
            view={view}
            choices={SHOW}
            noun={["update approvals", "update approval"]}
            placeholder="Version or file name"
            actions={
              <Button onPress={() => setRecording(true)}>
                Approve a package from outside the app
              </Button>
            }
          />
        )}
        <QueryContent
          query={query}
          what="update approvals"
          loadingRows={4}
          empty={{
            when: (rows) => rows.length === 0,
            title: "No update approvals",
            description: "Record an approval before installing an update.",
          }}
        >
          {() =>
            view.shown.length === 0 ? (
              <NoMatches view={view} noun="update approvals" />
            ) : (
              <DataGrid
                label="Update approvals"
                columns={columns}
                rows={view.shown}
                getRowId={approvalId}
                openRowId={record.openId}
                onOrderChange={record.followOrder}
                onRowAction={(row, order) => record.open(row.approvalId, order)}
                rowActions={rowActions}
                fill
              />
            )
          }
        </QueryContent>
      </DetailLayout>
      {recording && <RecordApprovalDialog onClose={() => setRecording(false)} />}
      {withdrawing && (
        <WithdrawDialog approval={withdrawing} onClose={() => setWithdrawing(null)} />
      )}
    </>
  );
}

function WithdrawDialog({
  approval,
  onClose,
}: {
  approval: UpdateApprovalView;
  onClose: () => void;
}) {
  const withdraw = useCommandMutation<UpdateApprovalView, { input: WithdrawUpdateApprovalInput }>(
    WITHDRAW_UPDATE_APPROVAL,
    { invalidates: VERSION_QUERIES },
  );
  return (
    <ReasonConfirmDialog
      title={`Withdraw the approval of version ${approval.version}?`}
      confirmLabel="Withdraw approval"
      variant="danger"
      command={withdraw}
      input={(reason) => ({
        approvalId: approval.approvalId,
        expectedRevision: approval.revision,
        reason,
      })}
      successTitle={`Approval of version ${approval.version} withdrawn`}
      onClose={onClose}
    >
      <p>
        The approval stays on record as withdrawn. If this version is installed without a new
        approval, the app raises an alert that it started without one.
      </p>
    </ReasonConfirmDialog>
  );
}
