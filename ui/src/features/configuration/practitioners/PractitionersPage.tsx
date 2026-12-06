import { useState } from "react";
import { Alert } from "@/components/Alert";
import { Button } from "@/components/Button";
import type { DataGridColumn } from "@/components/DataGrid";
import { DetailPanel } from "@/components/DetailPanel";
import { Facts } from "@/components/Facts";
import { StatusBadge } from "@/components/StatusBadge";
import type { PractitionerView } from "@/generated/PractitionerView";
import { useCommandQuery, useHasCapability } from "@/lib/commands";
import { useOpenRecord } from "@/lib/openRecord";
import { openRecordPanel } from "@/lib/openRecordPanel";
import { AvailabilityBadge } from "../../accessioning/material-config/setupParts";
import { DirectoryHistory } from "../clients/DirectoryHistory";
import { LIST_PRACTITIONERS } from "../contract";
import { byId, Directory } from "../Directory";
import { CorrectPractitionerDialog } from "./CorrectPractitionerDialog";
import styles from "./practitioners.module.css";
import { RegisterPractitionerDialog } from "./RegisterPractitionerDialog";

/** A practitioner registered before the phone was required. */
const NO_PHONE = "Not recorded";

function practitionerName({ familyName, givenNames }: PractitionerView): string {
  return givenNames ? `${familyName}, ${givenNames}` : familyName;
}

const COLUMNS: readonly DataGridColumn<PractitionerView>[] = [
  {
    id: "name",
    header: "Name",
    identifier: true,
    cell: practitionerName,
    sortValue: practitionerName,
  },
  {
    id: "state",
    header: "Availability",
    cell: (row) => <AvailabilityBadge active={row.active !== false} />,
    sortValue: (row) => (row.active === false ? "Retired" : "Active"),
    width: 110,
  },
  { id: "npi", header: "NPI", cell: (row) => row.npi, sortValue: (row) => row.npi, width: 110 },
  {
    id: "phone",
    header: "Phone",
    cell: (row) => row.phone ?? <StatusBadge tone="warning">{NO_PHONE}</StatusBadge>,
    width: 180,
  },
];

const FIND_FIELDS = (row: PractitionerView) => [practitionerName(row), row.npi];

/**
 * The practitioners who order tests (REQ-ORD-001 references), for people with
 * `manage_configuration`. `list_practitioners` returns every practitioner and has no search
 * yet, so the find runs here; the worst case, 10,000, stays within NFR-33.
 */
export function PractitionersPage() {
  const query = useCommandQuery<PractitionerView[]>(LIST_PRACTITIONERS);
  const record = useOpenRecord();
  const [editing, setEditing] = useState(false);
  const canEdit = useHasCapability("manage_configuration");
  return (
    <Directory
      title="Practitioners"
      noun={{ many: "practitioners", one: "practitioner" }}
      query={query}
      columns={COLUMNS}
      getRowId={byId}
      findFields={FIND_FIELDS}
      findPlaceholder="Name or NPI"
      onRowAction={(row, order) => record.open(row.id, order)}
      openRowId={record.openId}
      onOrderChange={record.followOrder}
      panel={openRecordPanel(record, query.data, byId, (open) => (
        <DetailPanel
          identifier={practitionerName(open)}
          actions={
            canEdit && <Button onPress={() => setEditing(true)}>Correct practitioner</Button>
          }
          onClose={record.close}
          onPrevious={record.previous}
          onNext={record.next}
        >
          {!open.phone && (
            <div className={styles.phoneAlert}>
              <Alert tone="warning" title="Phone not recorded">
                The patient portal shows the practitioner's phone with each result. Add it with a
                correction. {canEdit && <Button onPress={() => setEditing(true)}>Add phone</Button>}
              </Alert>
            </div>
          )}
          <Facts
            items={[
              { label: "Family name", value: open.familyName },
              { label: "Given names", value: open.givenNames ?? "Not provided" },
              { label: "NPI", value: open.npi },
              { label: "Phone", value: open.phone ?? NO_PHONE },
              {
                label: "Availability",
                value: <AvailabilityBadge active={open.active !== false} />,
              },
              { label: "Revision", value: open.revision },
            ]}
          />
          <DirectoryHistory key={open.id} record={{ kind: "practitioner", id: open.id }} />
          {editing && (
            <CorrectPractitionerDialog practitioner={open} onClose={() => setEditing(false)} />
          )}
        </DetailPanel>
      ))}
      add={{
        label: "Register practitioner",
        emptyText: "Register the practitioners who order tests.",
        dialog: (onClose) => (
          <RegisterPractitionerDialog
            onSaved={(practitionerId) => record.open(practitionerId)}
            onClose={onClose}
          />
        ),
      }}
    />
  );
}
