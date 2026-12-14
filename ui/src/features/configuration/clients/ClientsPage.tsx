import { useMemo } from "react";
import { useNavigate } from "react-router";
import { ErrorState } from "@/components/ErrorState";
import type { ClientActivityView } from "@/generated/ClientActivityView";
import type { ClientView } from "@/generated/ClientView";
import type { CreateClient } from "@/generated/CreateClient";
import { CommandDialog } from "@/lib/CommandDialog";
import { useCommandQuery } from "@/lib/commands";
import { validateDirectoryCode } from "@/lib/form";
import { useOpenRecord } from "@/lib/openRecord";
import { openRecordPanel } from "@/lib/openRecordPanel";
import { CodedNameFields, trimCodedName } from "../CodedNameFields";
import { LIST_CLIENT_ACTIVITY, LIST_CLIENTS } from "../contract";
import { byId, Directory } from "../Directory";
import { type DestinationView, LIST_DELIVERY_DESTINATIONS } from "../destinations/contract";
import { ClientPanel } from "./ClientPanel";
import { clientColumns } from "./clientColumns";
import { useClientFilters } from "./clientFilters";
import { indexActivity, summarizeDestinations } from "./clientSummary";
import { clientPath } from "./clientValues";
import { useClientActions } from "./useClientActions";

const FIND_FIELDS = (client: ClientView) => [client.code, client.name];
const NO_CLIENTS: readonly ClientView[] = [];
const NO_DESTINATIONS: readonly DestinationView[] = [];
const NO_ACTIVITY: readonly ClientActivityView[] = [];

/**
 * The ordering clinics (REQ-ORD-001 references), for people with `manage_configuration`.
 * A row opens the client in a side panel, with its locations and where its reports go; the
 * panel links to the client's page. The engine returns every client (20–200, at most about
 * 2,000) and every destination (1–5 per client), so the find, the filter and the counts run
 * here.
 */
export function ClientsPage() {
  const query = useCommandQuery<ClientView[]>(LIST_CLIENTS);
  const destinations = useCommandQuery<DestinationView[]>(LIST_DELIVERY_DESTINATIONS, {
    input: {},
  });
  const activity = useCommandQuery<ClientActivityView[]>(LIST_CLIENT_ACTIVITY);
  const navigate = useNavigate();
  const record = useOpenRecord();
  const clients = query.data ?? NO_CLIENTS;
  const delivery = destinations.data ?? NO_DESTINATIONS;
  const summaries = useMemo(() => summarizeDestinations(delivery), [delivery]);
  const lastOrders = useMemo(() => indexActivity(activity.data ?? NO_ACTIVITY), [activity.data]);
  const columns = useMemo(() => clientColumns(summaries, lastOrders), [summaries, lastOrders]);
  const filters = useClientFilters(clients, summaries);
  const { rowActions, correct, dialog } = useClientActions(clients, record.open);
  return (
    <>
      <Directory
        title="Clients"
        description="The clinics that send orders, their locations and where their reports go."
        noun={{ many: "clients", one: "client" }}
        query={query}
        columns={columns}
        getRowId={byId}
        findFields={FIND_FIELDS}
        findPlaceholder="Code or name"
        filters={filters}
        onRowAction={(row, order) => record.open(row.id, order)}
        rowActions={rowActions}
        openRowId={record.openId}
        onOrderChange={record.followOrder}
        notice={
          <>
            {destinations.isError && (
              <ErrorState
                title="Where reports go could not be loaded"
                error={destinations.error}
                onRetry={() => void destinations.refetch()}
              />
            )}
            {activity.isError && (
              <ErrorState
                title="The latest orders could not be loaded"
                error={activity.error}
                onRetry={() => void activity.refetch()}
              />
            )}
          </>
        }
        panel={openRecordPanel(record, query.data, byId, (open) => (
          <ClientPanel
            client={open}
            destinations={delivery.filter((each) => each.clientId === open.id && !each.retired)}
            activity={lastOrders.get(open.id)}
            onCorrect={() => correct(open)}
            onClose={record.close}
            onPrevious={record.previous}
            onNext={record.next}
          />
        ))}
        add={{
          label: "Add client",
          emptyText: "Add the clinics that send orders.",
          dialog: (onClose) => (
            <CommandDialog<CreateClient, CreateClient, string>
              title="Add client"
              submitLabel="Add client"
              command={{ name: "create_client", invalidates: [LIST_CLIENTS] }}
              defaultValues={{ code: "", name: "" }}
              toInput={trimCodedName}
              successTitle={(values) => `Client ${values.name.trim()} added`}
              onDone={(clientId) => void navigate(clientPath(clientId))}
              errorTitle="Not saved"
              onClose={onClose}
            >
              <CodedNameFields
                validateCode={validateDirectoryCode}
                codeDescription="A short code used in orders and messages, such as TESTCLIENT01. Letters, digits, dot, underscore or hyphen. It can't be changed later."
                nameDescription="The clinic's name as printed on reports, such as Demo Clinic."
              />
            </CommandDialog>
          ),
        }}
      />
      {dialog}
    </>
  );
}
