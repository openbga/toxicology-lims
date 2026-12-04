import { VisuallyHidden } from "react-aria-components";
import type { DataGridColumn } from "@/components/DataGrid";
import { StatusBadge } from "@/components/StatusBadge";
import { Timestamp } from "@/components/Timestamp";
import { TestsTooltip } from "@/lib/TestsTooltip";
import type { ReportSummary } from "../contract";
import { AVAILABILITY } from "../labels";
import styles from "./reportCells.module.css";
import { deliveryStatus, patientName, revisionText } from "./reportList";

/** Nothing to show: a gray dash, said as `meaning` to screen readers. */
function None({ meaning }: { meaning: string }) {
  return (
    <>
      <span aria-hidden="true" className={styles.none}>
        —
      </span>
      <VisuallyHidden>{meaning}</VisuallyHidden>
    </>
  );
}

/** The report number, styled as the row's link, with its accession under it. */
function ReportCell({ report }: { report: ReportSummary }) {
  return (
    <>
      <span className={styles.name}>{report.reportNumber}</span>
      <span className={styles.detail}>{report.accessionNumber}</span>
    </>
  );
}

/** The patient's name, with the birth date and each identifier (`MR HL7-00001`) under it. */
function PatientCell({ report }: { report: ReportSummary }) {
  const identifiers = report.subject.identifiers.map(
    (identifier) => `${identifier.identifierType} ${identifier.value}`,
  );
  return (
    <>
      <span className={styles.line}>{patientName(report)}</span>
      <span className={styles.detail}>
        {[report.subject.birthDate, ...identifiers].join(" · ")}
      </span>
    </>
  );
}

/**
 * The first test or panel ordered by name; with several, "+2 more" after it, whose tooltip
 * lists every one, as the Orders list's Tests column does (#4960).
 */
function TestsCell({ report }: { report: ReportSummary }) {
  const [first, ...rest] = report.orderedTests;
  if (!first) return <None meaning="No tests recorded" />;
  return (
    <>
      <span className={styles.line}>{first.name}</span>
      {rest.length > 0 && (
        <TestsTooltip tests={report.orderedTests} count={report.orderedTests.length}>
          {`+${rest.length} more`}
        </TestsTooltip>
      )}
    </>
  );
}

/** Current green or Withdrawn red; "Impact to assess" yellow under Current while impact is open. */
function AvailabilityCell({ report }: { report: ReportSummary }) {
  const availability = AVAILABILITY[report.availability];
  return (
    <span className={styles.stack}>
      <StatusBadge tone={availability.tone} variant={availability.variant}>
        {availability.label}
      </StatusBadge>
      {report.impactOpen && <StatusBadge tone="warning">Impact to assess</StatusBadge>}
    </span>
  );
}

function DeliveryCell({ report }: { report: ReportSummary }) {
  const status = deliveryStatus(report);
  return status ? (
    <span className={styles.statusCell} title={status.full}>
      <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      {status.detail && <span className={styles.statusDetail}>{status.detail}</span>}
    </span>
  ) : (
    <None meaning="Nothing to deliver" />
  );
}

/**
 * The reports list in nine columns: the report (number, accession under it), patient, client
 * and tests as in the Orders list, the revision and what it is, availability, completeness
 * only when Partial (nearly every report is Final), delivery, and when it was released (the
 * zone named once in the header).
 */
export function reportColumns(zone: string): readonly DataGridColumn<ReportSummary>[] {
  return [
    {
      id: "report",
      header: "Report",
      cell: (report) => <ReportCell report={report} />,
      sortValue: (report) => report.reportNumber,
      wrap: true,
    },
    {
      id: "patient",
      header: "Patient",
      cell: (report) => <PatientCell report={report} />,
      sortValue: patientName,
      wrap: true,
    },
    {
      id: "client",
      header: "Client",
      cell: (report) => report.clientName,
      sortValue: (report) => report.clientName,
    },
    {
      id: "tests",
      header: "Tests",
      cell: (report) => <TestsCell report={report} />,
      sortValue: (report) => report.orderedTests[0]?.name ?? "",
      wrap: true,
    },
    {
      id: "revision",
      header: "Revision",
      cell: revisionText,
      sortValue: (report) => report.latestRevisionNo,
      wrap: true,
    },
    {
      id: "availability",
      header: "Availability",
      cell: (report) => <AvailabilityCell report={report} />,
      sortValue: (report) => report.availability,
      width: 150,
      wrap: true,
    },
    {
      id: "completeness",
      header: "Completeness",
      cell: (report) =>
        report.completeness === "partial" ? (
          <StatusBadge tone="warning">Partial</StatusBadge>
        ) : null,
      sortValue: (report) => report.completeness,
      width: 130,
    },
    {
      id: "delivery",
      header: "Delivery",
      cell: (report) => <DeliveryCell report={report} />,
      sortValue: (report) => deliveryStatus(report)?.label ?? "",
      width: 190,
      wrap: true,
    },
    {
      id: "released",
      header: `Released (${zone})`,
      cell: (report) => <Timestamp short value={report.releasedAt} />,
      sortValue: (report) => report.releasedAt,
    },
  ];
}
