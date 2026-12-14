import { Facts } from "@/components/Facts";
import { StatusBadge } from "@/components/StatusBadge";
import { Timestamp } from "@/components/Timestamp";
import type { BackupStatus } from "@/generated/BackupStatus";
import type { TargetView } from "@/generated/TargetView";
import { useCommandQuery } from "@/lib/commands";
import { LIST_BACKUP_TARGETS } from "../contract";
import { backupKind, jobState } from "../labels";
import { LatestRestoreTest, LatestRun } from "./LatestRows";
import { newestUnreachableCopy, targetProblem } from "./targetProblem";

/** Current protection state and the latest outcomes before the backup history tabs. */
export function StatusBand({ status }: { status: BackupStatus }) {
  const { newestVerified, running, nextDueAt } = status;
  const targets = useCommandQuery<TargetView[]>(LIST_BACKUP_TARGETS).data;
  const unreachable = newestUnreachableCopy(targets);
  return (
    <Facts
      layout="compact"
      items={[
        {
          label: "Data",
          value: status.upToDate ? (
            <StatusBadge tone="success">Every change is in a verified copy</StatusBadge>
          ) : (
            <StatusBadge tone="warning">Changes not yet in a verified copy</StatusBadge>
          ),
        },
        {
          label: "Newest verified copy",
          value: newestVerified ? (
            <>
              <Timestamp value={newestVerified.at} /> on {newestVerified.targetLabel}
            </>
          ) : unreachable ? (
            <>
              <Timestamp value={unreachable.at} /> on {unreachable.label}, target not reachable
            </>
          ) : (
            "None yet"
          ),
        },
        {
          label: "Running now",
          value: running ? (
            <>
              {backupKind(running.kind)} backup, {jobState(running.state).label.toLowerCase()} since{" "}
              <Timestamp value={running.startedAt ?? running.requestedAt} />
            </>
          ) : (
            "Nothing"
          ),
        },
        {
          label: "Next backup due",
          value: nextDueAt ? (
            <Timestamp value={nextDueAt} />
          ) : targetProblem(targets) ? (
            "No available target"
          ) : (
            "Not scheduled"
          ),
        },
        { label: "Latest run", value: <LatestRun /> },
        { label: "Latest restore test", value: <LatestRestoreTest /> },
      ]}
    />
  );
}
