import { useContext } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/Button";
import { DetailPanel } from "@/components/DetailPanel";
import { Facts } from "@/components/Facts";
import type { ClientActivityView } from "@/generated/ClientActivityView";
import type { ClientView } from "@/generated/ClientView";
import { useHasCapability } from "@/lib/commands";
import { formatShortDay, LabTimeZoneContext } from "@/lib/format";
import { AvailabilityBadge, auditPath } from "../../accessioning/material-config/setupParts";
import type { DestinationView } from "../destinations/contract";
import { ClientDestinationBadge } from "./ClientDestinationBadge";
import { activeLocations } from "./clientSummary";
import styles from "./clients.module.css";
import { clientPath } from "./clientValues";

interface ClientPanelProps {
  client: ClientView;
  /** The client's destinations that are not retired. */
  destinations: readonly DestinationView[];
  activity: ClientActivityView | undefined;
  onCorrect: () => void;
  onClose: () => void;
  onPrevious: (() => void) | undefined;
  onNext: (() => void) | undefined;
}

/** A destination as the panel lists it: a blocked one is one red tag, the others a state tag. */
function PanelDestination({ destination }: { destination: DestinationView }) {
  if (destination.state === "reported_wrong") {
    return (
      <ClientDestinationBadge destination={destination} label={`${destination.label} – blocked`} />
    );
  }
  return (
    <>
      <span>{`${destination.label} –`}</span>
      <ClientDestinationBadge destination={destination} />
    </>
  );
}

/** The latest order as `today · ORD-1006`, or None. */
export function lastOrderText(
  activity: Pick<ClientActivityView, "lastOrderAt" | "lastOrderRef"> | undefined,
  zone: string | null,
) {
  if (!activity?.lastOrderAt) return "None";
  const day = formatShortDay(activity.lastOrderAt, zone, new Date());
  return activity.lastOrderRef ? `${day} · ${activity.lastOrderRef}` : day;
}

/** One client beside the list: its locations, where its reports go, its last order. */
export function ClientPanel({
  client,
  destinations,
  activity,
  onCorrect,
  ...navigation
}: ClientPanelProps) {
  const canEdit = useHasCapability("manage_configuration");
  const canAudit = useHasCapability("view_audit");
  const navigate = useNavigate();
  const zone = useContext(LabTimeZoneContext);
  const locations = activeLocations(client);
  return (
    <DetailPanel
      identifier={client.name}
      status={<AvailabilityBadge active={client.active} />}
      subtitle={client.code}
      actions={
        <>
          {canEdit && <Button onPress={onCorrect}>Correct client</Button>}
          <Button onPress={() => void navigate(clientPath(client.id))}>Open client page</Button>
        </>
      }
      {...navigation}
    >
      <Facts
        items={[
          {
            label: "Locations",
            value:
              locations.length === 0
                ? "None"
                : locations.map((location) => location.name).join(" · "),
          },
          {
            label: "Destinations",
            value:
              destinations.length === 0 ? (
                "None"
              ) : (
                <ul className={styles.list}>
                  {destinations.map((destination) => (
                    <li key={destination.destinationId}>
                      <PanelDestination destination={destination} />
                    </li>
                  ))}
                </ul>
              ),
          },
          { label: "Last order", value: lastOrderText(activity, zone) },
          ...(canAudit
            ? [
                {
                  label: "Audit",
                  value: <Link to={auditPath("client", client.id)}>View in audit trail</Link>,
                },
              ]
            : []),
        ]}
      />
    </DetailPanel>
  );
}
