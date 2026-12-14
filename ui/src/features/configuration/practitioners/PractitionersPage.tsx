import { useMemo, useState } from "react";
import { ErrorState } from "@/components/ErrorState";
import type { ClientView } from "@/generated/ClientView";
import type { PractitionerActivityView } from "@/generated/PractitionerActivityView";
import type { PractitionerView } from "@/generated/PractitionerView";
import { useCommandQuery } from "@/lib/commands";
import { useOpenRecord } from "@/lib/openRecord";
import { openRecordPanel } from "@/lib/openRecordPanel";
import { useSetupRowActions } from "../../accessioning/material-config/setupParts";
import { LIST_CLIENTS, LIST_PRACTITIONER_ACTIVITY, LIST_PRACTITIONERS } from "../contract";
import { byId, Directory } from "../Directory";
import { CorrectPractitionerDialog } from "./CorrectPractitionerDialog";
import { PractitionerPanel } from "./PractitionerPanel";
import {
  indexPractitionerActivity,
  practitionerColumns,
  practitionerName,
} from "./practitionerColumns";
import { usePractitionerFilters } from "./practitionerFilters";
import { RegisterPractitionerDialog } from "./RegisterPractitionerDialog";

const NO_CLIENTS: readonly ClientView[] = [];
const NO_ACTIVITY: readonly PractitionerActivityView[] = [];
const FIND_FIELDS = (row: PractitionerView) => [practitionerName(row), row.npi];

/**
 * The practitioners who order tests (REQ-ORD-001 references), for people with
 * `manage_configuration`. A row opens the practitioner in a side panel with the clients and
 * locations they order for and their latest orders. `list_practitioners` returns every
 * practitioner and has no search yet, so the find, the filter and the clients' names run
 * here; the worst case, 10,000, stays within NFR-33.
 */
export function PractitionersPage() {
  const query = useCommandQuery<PractitionerView[]>(LIST_PRACTITIONERS);
  const clientsQuery = useCommandQuery<ClientView[]>(LIST_CLIENTS);
  const activityQuery = useCommandQuery<PractitionerActivityView[]>(LIST_PRACTITIONER_ACTIVITY);
  const record = useOpenRecord();
  const [correcting, setCorrecting] = useState<string | null>(null);
  const [changingClients, setChangingClients] = useState<string | null>(null);
  const clients = clientsQuery.data ?? NO_CLIENTS;
  const activity = useMemo(
    () => indexPractitionerActivity(activityQuery.data ?? NO_ACTIVITY),
    [activityQuery.data],
  );
  const columns = useMemo(() => practitionerColumns(clients, activity), [clients, activity]);
  const filters = usePractitionerFilters(query.data ?? []);
  const rowActions = useSetupRowActions<PractitionerView>({
    label: practitionerName,
    open: (row) => record.open(row.id),
    configure: { label: "Correct practitioner", run: (row) => setCorrecting(row.id) },
    recordType: "practitioner",
    recordId: byId,
  });
  const corrected = query.data?.find((each) => each.id === correcting);
  const changing = query.data?.find((each) => each.id === changingClients);
  return (
    <>
      <Directory
        title="Practitioners"
        description="The doctors who order tests, the clients they order for, and the phone shown with their patients' results."
        noun={{ many: "practitioners", one: "practitioner" }}
        query={query}
        columns={columns}
        getRowId={byId}
        findFields={FIND_FIELDS}
        findPlaceholder="Name or NPI"
        filters={filters}
        onRowAction={(row, order) => record.open(row.id, order)}
        rowActions={rowActions}
        openRowId={record.openId}
        onOrderChange={record.followOrder}
        notice={
          <>
            {clientsQuery.isError && (
              <ErrorState
                title="The clients could not be loaded"
                error={clientsQuery.error}
                onRetry={() => void clientsQuery.refetch()}
              />
            )}
            {activityQuery.isError && (
              <ErrorState
                title="The latest orders could not be loaded"
                error={activityQuery.error}
                onRetry={() => void activityQuery.refetch()}
              />
            )}
          </>
        }
        panel={openRecordPanel(record, query.data, byId, (open) => (
          <PractitionerPanel
            practitioner={open}
            clients={clients}
            activity={activity.get(open.id)}
            onCorrect={() => setCorrecting(open.id)}
            onChangeClients={() => setChangingClients(open.id)}
            onClose={record.close}
            onPrevious={record.previous}
            onNext={record.next}
          />
        ))}
        add={{
          label: "Register practitioner",
          emptyText: "Register the practitioners who order tests.",
          dialog: (onClose) => (
            <RegisterPractitionerDialog
              clients={clients}
              onSaved={(practitionerId) => record.open(practitionerId)}
              onClose={onClose}
            />
          ),
        }}
      />
      {corrected && (
        <CorrectPractitionerDialog
          practitioner={corrected}
          clients={clients}
          onClose={() => setCorrecting(null)}
        />
      )}
      {changing && (
        <CorrectPractitionerDialog
          ordersForOnly
          practitioner={changing}
          clients={clients}
          onClose={() => setChangingClients(null)}
        />
      )}
    </>
  );
}
