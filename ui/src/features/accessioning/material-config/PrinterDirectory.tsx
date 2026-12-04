import { useMemo, useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/Button";
import type { DataGridColumn } from "@/components/DataGrid";
import { DetailPanel } from "@/components/DetailPanel";
import { Facts } from "@/components/Facts";
import { codedColumns } from "@/features/configuration/catalogColumns";
import { Directory } from "@/features/configuration/Directory";
import { useRetiredFilter } from "@/features/configuration/useShowRetired";
import type { LabelPrinterView } from "@/generated/LabelPrinterView";
import { useCommandQuery, useHasCapability } from "@/lib/commands";
import { useOpenRecord } from "@/lib/openRecord";
import { openRecordPanel } from "@/lib/openRecordPanel";
import {
  activityColumns,
  FailedToday,
  LastHandedOff,
  LastPrint,
  PrintTestLabelButton,
  RecentLabelJobs,
  usePrinterActivity,
} from "./activity";
import { PrinterDialog } from "./PrinterDialog";
import {
  AvailabilityBadge,
  auditPath,
  availabilityText,
  PAGE_TITLE,
  setupTabs,
  useSetupRowActions,
} from "./setupParts";

const destination = (row: LabelPrinterView) =>
  row.transport === "tcp" ? `${row.ipAddress}:${row.port}` : `CUPS ${row.queue}`;

/** Code, name and destination; the activity columns follow, then Availability. */
const LEADING_COLUMNS: readonly DataGridColumn<LabelPrinterView>[] = [
  ...codedColumns<LabelPrinterView>(),
  { id: "destination", header: "Destination", cell: destination, sortValue: destination },
];

const AVAILABILITY: DataGridColumn<LabelPrinterView> = {
  id: "state",
  header: "Availability",
  cell: (row) => <AvailabilityBadge active={row.active} />,
  sortValue: availabilityText,
};

const FIND_FIELDS = (row: LabelPrinterView) => [row.code, row.name, row.ipAddress, row.queue];
const byPrinter = (row: LabelPrinterView) => row.printerId;

/** The Label printers tab: Find, Show retired, Refresh, and a side panel for every user. */
export function PrinterDirectory({ links }: { links: React.ReactNode }) {
  const printers = useCommandQuery<LabelPrinterView[]>("list_printers");
  const activity = usePrinterActivity();
  const columns = useMemo(
    () => [...LEADING_COLUMNS, ...activityColumns(activity), AVAILABILITY],
    [activity],
  );
  const record = useOpenRecord();
  const filters = useRetiredFilter<LabelPrinterView>("printers");
  const canEdit = useHasCapability("manage_configuration");
  const canAudit = useHasCapability("view_audit");
  const accession = useHasCapability("accession");
  const quality = useHasCapability("manage_quality");
  const canSeeJobs = accession || quality;
  const [editing, setEditing] = useState(false);
  const rowActions = useSetupRowActions<LabelPrinterView>({
    label: (row) => row.code,
    open: (row) => record.open(row.printerId),
    configure: {
      label: "Configure printer",
      run: (row) => {
        record.open(row.printerId);
        setEditing(true);
      },
    },
    recordType: "printer",
    recordId: byPrinter,
  });
  return (
    <Directory
      title={PAGE_TITLE}
      gridLabel="Label printers"
      description="Label printers for container labels, and named locations where material is stored."
      noun={{ many: "printers", one: "printer", named: "label printers" }}
      query={printers}
      columns={columns}
      filters={filters}
      tabs={setupTabs("printers")}
      links={links}
      refreshable
      getRowId={byPrinter}
      findFields={FIND_FIELDS}
      findPlaceholder="Code, name or address"
      onRowAction={(row, order) => record.open(row.printerId, order)}
      rowActions={rowActions}
      openRowId={record.openId}
      onOrderChange={record.followOrder}
      panel={openRecordPanel(record, printers.data, byPrinter, (open) => (
        <DetailPanel
          identifier={open.code}
          status={<AvailabilityBadge active={open.active} />}
          actions={
            canEdit && (
              <>
                <Button onPress={() => setEditing(true)}>Configure printer</Button>
                <PrintTestLabelButton printer={open} />
              </>
            )
          }
          onClose={record.close}
          onPrevious={record.previous}
          onNext={record.next}
        >
          <Facts
            items={[
              { label: "Name", value: open.name },
              {
                label: "Transport",
                value: open.transport === "tcp" ? "TCP (raw)" : "CUPS raw queue",
              },
              { label: "Destination", value: destination(open) },
              { label: "Availability", value: availabilityText(open) },
              {
                label: "Last print",
                value: <LastPrint activity={activity.get(open.printerId)} detail />,
              },
              {
                label: "Last handed off",
                value: <LastHandedOff activity={activity.get(open.printerId)} />,
              },
              {
                label: "Failed today",
                value: <FailedToday activity={activity.get(open.printerId)} />,
              },
              { label: "Revision", value: open.revision },
              ...(canAudit
                ? [
                    {
                      label: "Audit",
                      value: (
                        <Link to={auditPath("printer", open.printerId)}>View in audit trail</Link>
                      ),
                    },
                  ]
                : []),
            ]}
          />
          <RecentLabelJobs key={open.printerId} printerId={open.printerId} canSee={canSeeJobs} />
          {editing && <PrinterDialog printer={open} onClose={() => setEditing(false)} />}
        </DetailPanel>
      ))}
      add={{
        label: "Add label printer",
        emptyText:
          "Add the laboratory printer destination, then return to the accession to print and check a synthetic label.",
        dialog: (onClose) => <PrinterDialog onClose={onClose} />,
      }}
    />
  );
}
