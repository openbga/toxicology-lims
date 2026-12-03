import { StatusBadge } from "@/components/StatusBadge";
import type { DestinationView } from "../destinations/contract";
import { destinationStatus } from "../destinations/labels";

/**
 * The destination's state as a client's views name it: "Blocked" (red) for an address a
 * delivery attempt reported wrong, otherwise the directory's own state.
 */
export function ClientDestinationBadge({
  destination,
  label,
}: {
  destination: DestinationView;
  /** The badge's text when it is not just the state, such as "Test – blocked". */
  label?: string;
}) {
  const status =
    destination.state === "reported_wrong"
      ? { label: "Blocked", tone: "danger" as const }
      : destinationStatus(destination);
  return <StatusBadge tone={status.tone}>{label ?? status.label}</StatusBadge>;
}
