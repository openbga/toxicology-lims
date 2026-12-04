import { Ellipsis } from "lucide-react";
import { useState } from "react";
import { MenuTrigger } from "react-aria-components";
import { useParams } from "react-router";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { Page, PageHeader } from "@/components/Page";
import { QueryContent } from "@/components/QueryContent";
import { ActionMenu } from "@/components/RowActions";
import type { ClientActivityView } from "@/generated/ClientActivityView";
import type { ClientView } from "@/generated/ClientView";
import { useCommandQuery, useHasCapability } from "@/lib/commands";
import { useRecordSequence } from "@/lib/recordSequence";
import { AvailabilityBadge } from "../../accessioning/material-config/setupParts";
import { LIST_CLIENT_ACTIVITY, LIST_CLIENTS } from "../contract";
import { type DestinationView, LIST_DELIVERY_DESTINATIONS } from "../destinations/contract";
import { ClientCards } from "./ClientCards";
import { ClientDestinations } from "./ClientDestinations";
import { ClientHeaderLine } from "./ClientHeaderLine";
import { ClientLocations } from "./ClientLocations";
import { clientPath } from "./clientValues";
import { DirectoryHistoryTable } from "./DirectoryHistory";
import { useClientActions } from "./useClientActions";

const HOME = { label: "Clients", href: "/configuration/clients" };
const NO_CLIENTS: readonly ClientView[] = [];

/**
 * One client (REQ-ORD-001 references): its name and availability in the header, with its
 * code, revision and links to its history under them; three summary cards; its locations; and
 * where its reports go (REQ-RPT-012). The client comes from the client list, which the
 * directory has usually loaded already; the engine has no single-client read.
 */
export function ClientPage() {
  const { clientId = "" } = useParams();
  const clients = useCommandQuery<ClientView[]>(LIST_CLIENTS);
  const destinations = useCommandQuery<DestinationView[]>(LIST_DELIVERY_DESTINATIONS, {
    input: { clientId },
  });
  const activity = useCommandQuery<ClientActivityView[]>(LIST_CLIENT_ACTIVITY);
  const { list, sequence } = useRecordSequence(clientId, HOME, clientPath);
  const [historyOpen, setHistoryOpen] = useState(false);
  const canEdit = useHasCapability("manage_configuration");
  const client = clients.data?.find((each) => each.id === clientId);
  const { rowActions, correct, dialog } = useClientActions(clients.data ?? NO_CLIENTS);
  const menu = client ? rowActions.items(client).filter((item) => item.id !== "correct") : [];
  return (
    <Page>
      <PageHeader
        title={client?.name ?? "Client"}
        status={client && <AvailabilityBadge active={client.active} />}
        description={
          client && (
            <ClientHeaderLine
              client={client}
              historyOpen={historyOpen}
              onToggleHistory={() => setHistoryOpen((open) => !open)}
            />
          )
        }
        breadcrumbs={[list, { label: client?.name ?? "Client", href: clientPath(clientId) }]}
        sequence={sequence}
        actions={
          client && (
            <>
              {canEdit && <Button onPress={() => correct(client)}>Correct client</Button>}
              {menu.length > 0 && (
                <MenuTrigger>
                  <Button aria-label="More actions">
                    <Ellipsis aria-hidden="true" />
                  </Button>
                  <ActionMenu items={menu} />
                </MenuTrigger>
              )}
            </>
          )
        }
      />
      <QueryContent query={clients} what="client">
        {(all) => {
          const found = all.find((each) => each.id === clientId);
          return found ? (
            <>
              {historyOpen && <DirectoryHistoryTable record={{ kind: "client", id: found.id }} />}
              {activity.isError && (
                <ErrorState
                  title="The latest orders could not be loaded"
                  error={activity.error}
                  onRetry={() => void activity.refetch()}
                />
              )}
              <ClientCards
                client={found}
                activity={activity.data?.find((each) => each.clientId === found.id)}
                destinations={destinations.data ?? []}
              />
              <ClientLocations client={found} destinations={destinations.data ?? []} />
              <ClientDestinations client={found} clients={all} destinations={destinations} />
            </>
          ) : (
            <EmptyState
              title="Client not found"
              description="No client has this identifier. Open the client from the list of clients."
            />
          );
        }}
      </QueryContent>
      {dialog}
    </Page>
  );
}
