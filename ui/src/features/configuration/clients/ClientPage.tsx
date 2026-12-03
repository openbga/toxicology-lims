import { useState } from "react";
import { Link, useParams } from "react-router";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";
import { Page, PageHeader } from "@/components/Page";
import { QueryContent } from "@/components/QueryContent";
import { RefreshControl } from "@/components/RefreshControl";
import type { ClientView } from "@/generated/ClientView";
import { useCommandQuery, useHasCapability } from "@/lib/commands";
import { useRecordSequence } from "@/lib/recordSequence";
import { AvailabilityBadge, auditPath } from "../../accessioning/material-config/setupParts";
import { LIST_CLIENTS } from "../contract";
import { type DestinationView, LIST_DELIVERY_DESTINATIONS } from "../destinations/contract";
import { ClientDestinations } from "./ClientDestinations";
import { ClientLocations } from "./ClientLocations";
import { CorrectClientDialog } from "./CorrectClientDialog";
import styles from "./clients.module.css";
import { clientPath } from "./clientValues";
import { DeliveryCard } from "./DeliveryCard";
import { DirectoryHistoryTable } from "./DirectoryHistory";

const HOME = { label: "Clients", href: "/configuration/clients" };

/**
 * One client (REQ-ORD-001 references): its name and availability in the header, with its
 * code, revision and links to its history under them; its delivery state; its locations; and
 * where its reports go (REQ-RPT-012). The client comes from the client list, which the
 * directory has usually loaded already; the engine has no single-client read.
 */
export function ClientPage() {
  const { clientId = "" } = useParams();
  const clients = useCommandQuery<ClientView[]>(LIST_CLIENTS);
  const destinations = useCommandQuery<DestinationView[]>(LIST_DELIVERY_DESTINATIONS, {
    input: { clientId },
  });
  const { list, sequence } = useRecordSequence(clientId, HOME, clientPath);
  const [editing, setEditing] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const canEdit = useHasCapability("manage_configuration");
  const canAudit = useHasCapability("view_audit");
  const client = clients.data?.find((each) => each.id === clientId);
  return (
    <Page>
      <PageHeader
        title={client?.name ?? "Client"}
        status={client && <AvailabilityBadge active={client.active} />}
        description={
          client && (
            <>
              {`${client.code} · revision ${client.revision} · `}
              <Button variant="link" onPress={() => setHistoryOpen((open) => !open)}>
                {historyOpen ? "Hide correction history" : "Show correction history"}
              </Button>
              {canAudit && (
                <>
                  {" · "}
                  <Link to={auditPath("client", client.id)}>View in audit trail</Link>
                </>
              )}
            </>
          )
        }
        breadcrumbs={[list, { label: client?.code ?? "Client", href: clientPath(clientId) }]}
        sequence={sequence}
        actions={
          <>
            {canEdit && client && <Button onPress={() => setEditing(true)}>Correct client</Button>}
            <RefreshControl query={clients} />
          </>
        }
      />
      <QueryContent query={clients} what="client">
        {(all) => {
          const found = all.find((each) => each.id === clientId);
          return found ? (
            <>
              {historyOpen && <DirectoryHistoryTable record={{ kind: "client", id: found.id }} />}
              <div className={styles.cards}>
                <DeliveryCard clientId={found.id} destinations={destinations.data ?? []} />
              </div>
              <ClientLocations client={found} destinations={destinations.data ?? []} />
              <ClientDestinations client={found} clients={all} destinations={destinations} />
              {editing && (
                <CorrectClientDialog
                  record={found}
                  kind="client"
                  onClose={() => setEditing(false)}
                />
              )}
            </>
          ) : (
            <EmptyState
              title="Client not found"
              description="No client has this identifier. Open the client from the list of clients."
            />
          );
        }}
      </QueryContent>
    </Page>
  );
}
