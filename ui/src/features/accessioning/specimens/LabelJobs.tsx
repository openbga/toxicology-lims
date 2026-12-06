import { Link } from "react-router";
import { DataGrid, type DataGridColumn } from "@/components/DataGrid";
import { StatusBadge } from "@/components/StatusBadge";
import { Timestamp } from "@/components/Timestamp";
import type { ContainerView } from "@/generated/ContainerView";
import type { LabelJobView } from "@/generated/LabelJobView";
import { useHasCapability } from "@/lib/commands";
import { usePersonText } from "@/lib/person";
import { DetailsTip } from "./DetailsTip";
import { labelOutcomeStatus } from "./labels";

/** The audit trail of one label job. */
const jobAuditPath = (jobId: string) => `/audit?recordType=label_job&recordId=${jobId}`;

const NONE = "—";

/**
 * Every requested print and reprint of the container, newest first: when, which printer, who
 * asked, why a reprint, and what the printer answered. A queued or handed-off job is not
 * evidence that a label printed.
 */
export function LabelJobs({ container }: { container: ContainerView }) {
  const person = usePersonText();
  const canViewAudit = useHasCapability("view_audit");
  const jobs = [...container.labelJobs].reverse();
  const columns: DataGridColumn<LabelJobView>[] = [
    {
      id: "requested",
      header: "Requested",
      cell: (job) => <Timestamp short value={job.requestedAt} />,
      zoned: true,
    },
    { id: "kind", header: "Kind", cell: (job) => (job.kind === "reprint" ? "Reprint" : "Print") },
    {
      id: "printer",
      header: "Printer",
      cell: (job) => `${job.printerCode} — ${job.printerName}`,
    },
    {
      id: "by",
      header: "Requested by",
      cell: (job) => person(job.requestedBy, job.requestedByDisplay),
    },
    { id: "reason", header: "Reason", cell: (job) => job.reason ?? NONE, wrap: true },
    {
      id: "outcome",
      header: "Outcome",
      cell: (job) => {
        const status = labelOutcomeStatus(job);
        return <StatusBadge tone={status.tone}>{status.label}</StatusBadge>;
      },
      wrap: true,
    },
    ...(canViewAudit
      ? [
          {
            id: "audit",
            header: "Audit trail",
            cell: (job: LabelJobView) => (
              <Link to={jobAuditPath(job.jobId)}>View in audit trail</Link>
            ),
          },
        ]
      : []),
  ];
  return (
    <>
      {jobs.length === 0 ? (
        <p>No labels requested.</p>
      ) : (
        <DataGrid
          label={`Label jobs of ${container.labelCode}`}
          columns={columns}
          rows={jobs}
          getRowId={(job) => job.jobId}
        />
      )}
      <DetailsTip
        note="A queued or handed-off job does not prove a label printed."
        label="About label job outcomes"
      >
        <p>
          Refresh after an interruption, then check the physical printer and label before requesting
          a reasoned reprint of the same barcode.
        </p>
      </DetailsTip>
    </>
  );
}
