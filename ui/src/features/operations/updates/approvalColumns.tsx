import type { DataGridColumn } from "@/components/DataGrid";
import { StatusBadge } from "@/components/StatusBadge";
import type { UpdateApprovalView } from "@/generated/UpdateApprovalView";
import type { Status } from "../labels";
import { PackageCell } from "./PackageCell";
import { riskLabel } from "./packageLabels";
import { StampCell } from "./StampCell";

/** The engine's facts about an approval, in words; the engine still decides a withdrawal. */
function approvalStatus(row: UpdateApprovalView): Status {
  if (row.withdrawn) return { label: "Withdrawn", tone: "neutral" };
  if (row.installed) return { label: "Installed", tone: "success" };
  return { label: "Not yet installed", tone: "info" };
}

export function ApprovalBadge({ approval }: { approval: UpdateApprovalView }) {
  const status = approvalStatus(approval);
  return <StatusBadge tone={status.tone}>{status.label}</StatusBadge>;
}

/**
 * Whether the approval can still be withdrawn: until a run of its version starts. Engine
 * request: `allowedActions` on `UpdateApprovalView` would replace this condition.
 */
export const isPending = (row: UpdateApprovalView) => row.withdrawn === null && !row.installed;

/** The approvals' columns; `zone` is named once, in the header of the date. */
export function approvalColumns(zone: string): readonly DataGridColumn<UpdateApprovalView>[] {
  return [
    {
      id: "version",
      header: "Version",
      identifier: true,
      cell: (row) => row.version,
      sortValue: (row) => row.version,
      // Wide enough for a nightly version such as 0.1.2-nightly.20261028.4.
      width: 240,
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => <ApprovalBadge approval={row} />,
      sortValue: (row) => approvalStatus(row).label,
      width: 170,
    },
    {
      id: "risk",
      header: "Risk class",
      cell: (row) => riskLabel(row.riskClassText),
      sortValue: (row) => riskLabel(row.riskClassText),
    },
    {
      id: "package",
      header: "Package",
      cell: (row) => <PackageCell approval={row} />,
      sortValue: (row) => row.packageFileName,
    },
    {
      id: "approved",
      header: `Approved (${zone})`,
      cell: (row) => (
        <StampCell
          stamp={{ at: row.approvedAt, by: row.approvedBy, byDisplay: row.approvedByDisplay }}
          none="Not approved"
        />
      ),
      sortValue: (row) => row.approvedAt,
      wrap: true,
    },
  ];
}
