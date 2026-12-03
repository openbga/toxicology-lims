import { Link } from "react-router";
import { Button } from "@/components/Button";
import { DetailPanel } from "@/components/DetailPanel";
import { Facts } from "@/components/Facts";
import type { ClientView } from "@/generated/ClientView";
import { useHasCapability } from "@/lib/commands";
import { AvailabilityBadge, auditPath } from "../../accessioning/material-config/setupParts";
import type { DestinationView } from "../destinations/contract";
import { DestinationStatus } from "../destinations/destinationColumns";
import { activeLocations } from "./clientSummary";
import styles from "./clients.module.css";
import { clientPath } from "./clientValues";

interface ClientPanelProps {
  client: ClientView;
  /** The client's destinations that are not retired. */
  destinations: readonly DestinationView[];
  onCorrect: () => void;
  onClose: () => void;
  onPrevious: (() => void) | undefined;
  onNext: (() => void) | undefined;
}

/** One client beside the list: its locations, where its reports go, and its page. */
export function ClientPanel({ client, destinations, onCorrect, ...navigation }: ClientPanelProps) {
  const canEdit = useHasCapability("manage_configuration");
  const canAudit = useHasCapability("view_audit");
  const locations = activeLocations(client);
  return (
    <DetailPanel
      identifier={client.name}
      status={<AvailabilityBadge active={client.active} />}
      actions={canEdit && <Button onPress={onCorrect}>Correct client</Button>}
      pageHref={clientPath(client.id)}
      {...navigation}
    >
      <Facts
        items={[
          { label: "Code", value: client.code },
          {
            label: "Locations",
            value:
              locations.length === 0
                ? "None"
                : locations.map((location) => location.name).join(", "),
          },
          {
            label: "Delivery destinations",
            value:
              destinations.length === 0 ? (
                "None"
              ) : (
                <ul className={styles.list}>
                  {destinations.map((destination) => (
                    <li key={destination.destinationId}>
                      <span>{destination.label}</span>
                      <DestinationStatus destination={destination} />
                    </li>
                  ))}
                </ul>
              ),
          },
          { label: "Revision", value: client.revision },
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
