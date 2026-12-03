import type { DataGridColumn } from "@/components/DataGrid";
import { StatusBadge } from "@/components/StatusBadge";
import type { ClientView } from "@/generated/ClientView";
import { AvailabilityBadge, availabilityText } from "../../accessioning/material-config/setupParts";
import {
  activeLocations,
  type DestinationSummary,
  type Summaries,
  summaryOf,
} from "./clientSummary";
import styles from "./clients.module.css";

/** The name, styled as a link as the row opens the client, with the code under it. */
function ClientCell({ client }: { client: ClientView }) {
  return (
    <>
      <span className={styles.name}>{client.name}</span>
      <span className={styles.detail}>{client.code}</span>
    </>
  );
}

/** How many locations are in use and their names, or None. */
function LocationsText({ client }: { client: ClientView }) {
  const active = activeLocations(client);
  if (active.length === 0) return <span className={styles.muted}>None</span>;
  return <>{`${active.length} · ${active.map((location) => location.name).join(", ")}`}</>;
}

/** A red tag for destinations reports cannot reach, then how many are verified. */
function DestinationsText({ summary }: { summary: DestinationSummary }) {
  if (summary.active === 0) return <span className={styles.muted}>None</span>;
  return (
    <span className={styles.destinations}>
      {summary.blocked > 0 && (
        <StatusBadge tone="danger">{`${summary.blocked} blocked`}</StatusBadge>
      )}
      <span>{`${summary.verified} verified`}</span>
    </span>
  );
}

/** The client list's columns: client, locations, delivery destinations, availability. */
export function clientColumns(summaries: Summaries): readonly DataGridColumn<ClientView>[] {
  return [
    {
      id: "client",
      header: "Client",
      identifier: true,
      cell: (client) => <ClientCell client={client} />,
      sortValue: (client) => client.name,
      wrap: true,
    },
    {
      id: "locations",
      header: "Locations",
      cell: (client) => <LocationsText client={client} />,
      sortValue: (client) => activeLocations(client).length,
      wrap: true,
    },
    {
      id: "destinations",
      header: "Delivery destinations",
      cell: (client) => <DestinationsText summary={summaryOf(summaries, client)} />,
      sortValue: (client) => summaryOf(summaries, client).blocked,
    },
    {
      id: "state",
      header: "Availability",
      cell: (client) => <AvailabilityBadge active={client.active} />,
      sortValue: (client) => availabilityText(client),
      width: 140,
    },
  ];
}
