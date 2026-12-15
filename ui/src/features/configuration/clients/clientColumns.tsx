import { useContext } from "react";
import type { DataGridColumn } from "@/components/DataGrid";
import { StatusBadge } from "@/components/StatusBadge";
import type { ClientActivityView } from "@/generated/ClientActivityView";
import type { ClientView } from "@/generated/ClientView";
import { formatShortDay, LabTimeZoneContext, useFormatTime } from "@/lib/format";
import { AvailabilityBadge, availabilityText } from "../../accessioning/material-config/setupParts";
import {
  type Activity,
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

/** A red tag for destinations reports cannot reach, a yellow one for those not verified yet, then how many are verified. */
function DestinationsText({ summary }: { summary: DestinationSummary }) {
  if (summary.active === 0) return <span className={styles.muted}>None</span>;
  return (
    <span className={styles.destinations}>
      {summary.blocked > 0 && (
        <StatusBadge tone="danger">{`${summary.blocked} blocked`}</StatusBadge>
      )}
      {summary.unverified > 0 && (
        <StatusBadge tone="warning">{`${summary.unverified} not verified`}</StatusBadge>
      )}
      <span className={styles.muted}>{`${summary.verified} verified`}</span>
    </span>
  );
}

/** When the latest order came in, as a short day (`today`, `20 Nov`), or None. */
export function LastOrderText({
  activity,
}: {
  activity: Pick<ClientActivityView, "lastOrderAt"> | undefined;
}) {
  const zone = useContext(LabTimeZoneContext);
  const formatTime = useFormatTime();
  if (!activity?.lastOrderAt) return <span className={styles.muted}>None</span>;
  return (
    <time dateTime={activity.lastOrderAt} title={formatTime(activity.lastOrderAt)}>
      {formatShortDay(activity.lastOrderAt, zone, new Date())}
    </time>
  );
}

/** The client list's columns: client, locations, delivery destinations, last order, availability. */
export function clientColumns(
  summaries: Summaries,
  activity: Activity,
): readonly DataGridColumn<ClientView>[] {
  return [
    {
      id: "client",
      header: "Client",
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
      id: "lastOrder",
      header: "Last order",
      cell: (client) => <LastOrderText activity={activity.get(client.id)} />,
      sortValue: (client) => activity.get(client.id)?.lastOrderAt ?? "",
      width: 150,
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
