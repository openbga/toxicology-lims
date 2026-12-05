import type { DataGridColumn } from "@/components/DataGrid";
import { StatusBadge } from "@/components/StatusBadge";
import { Timestamp } from "@/components/Timestamp";
import type { InstalledVersionView } from "@/generated/InstalledVersionView";
import type { Stamp } from "@/generated/Stamp";
import type { VersionStatus as Code } from "@/generated/VersionStatus";
import type { Status } from "../labels";
import { Person } from "../Person";
import { StampCell } from "./StampCell";
import styles from "./updates.module.css";

const VERSION_STATUSES: Record<Code, Status> = {
  accepted: { label: "Accepted", tone: "success" },
  previous: { label: "Previous", tone: "neutral" },
  awaiting_acceptance: { label: "Awaiting acceptance", tone: "warning" },
  unapproved: { label: "Started without approval", tone: "danger" },
};

/** The engine's status of an installed version; an unknown code shows as received. */
export function VersionStatus({ status }: { status: string }) {
  const known = Object.entries(VERSION_STATUSES).find(([code]) => code === status);
  const shown: Status = known?.[1] ?? { label: status, tone: "neutral" };
  return <StatusBadge tone={shown.tone}>{shown.label}</StatusBadge>;
}

/** The status codes, with the label each shows, for "Show". */
export const VERSION_STATUS_LABELS = Object.entries(VERSION_STATUSES).map(([id, { label }]) => ({
  id: id as Code,
  label,
}));

/** A decision as a stamp: who, by the name the engine resolved, and when (the panel's form). */
type DecisionStamp = Omit<Stamp, "byDisplay"> & { byDisplay?: string | undefined };

export function Decision({ decision, none }: { decision: DecisionStamp | null; none: string }) {
  if (!decision) return none;
  return (
    <>
      <Timestamp value={decision.at} /> by <Person id={decision.by} display={decision.byDisplay} />
    </>
  );
}

/** Who approved a version and when, as a stamp; none when it started without an approval. */
export const approvalStamp = ({ approval }: InstalledVersionView) =>
  approval && {
    by: approval.approvedBy,
    byDisplay: approval.approvedByDisplay,
    at: approval.approvedAt,
  };

/**
 * The installed versions' columns; `zone` is the laboratory zone's name, said once in each
 * date header, so the dates themselves are short (#5050).
 */
export function versionColumns(zone: string): readonly DataGridColumn<InstalledVersionView>[] {
  return [
    {
      id: "version",
      header: "Version",
      identifier: true,
      cell: (row) => (
        <span className={styles.versionName}>
          <span className={styles.versionText}>{row.version}</span>
          {row.running && <StatusBadge tone="success">Running</StatusBadge>}
        </span>
      ),
      sortValue: (row) => row.version,
      // A nightly version such as 0.1.2-nightly.20261028.4 with the Running badge.
      width: 340,
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => <VersionStatus status={row.status} />,
      sortValue: (row) => row.status,
      width: 220,
    },
    {
      id: "firstStarted",
      header: `First started (${zone})`,
      cell: (row) => <Timestamp short value={row.firstStartedAt} />,
      sortValue: (row) => row.firstStartedAt,
    },
    {
      id: "lastStarted",
      header: `Last started (${zone})`,
      cell: (row) => <Timestamp short value={row.lastStartedAt} />,
      sortValue: (row) => row.lastStartedAt,
    },
    {
      id: "approval",
      header: `Approved (${zone})`,
      cell: (row) => <StampCell stamp={approvalStamp(row)} none="Not approved" />,
      sortValue: (row) => row.approval?.approvedAt ?? "",
      wrap: true,
    },
    {
      id: "acceptance",
      header: `Accepted for clinical use (${zone})`,
      cell: (row) => <StampCell stamp={row.acceptance} none="Not accepted" />,
      sortValue: (row) => row.acceptance?.at ?? "",
      wrap: true,
    },
  ];
}
