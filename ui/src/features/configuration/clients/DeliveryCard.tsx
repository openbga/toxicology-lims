import { Link } from "react-router";
import type { DestinationView } from "../destinations/contract";
import { summarizeDestinations } from "./clientSummary";
import styles from "./clients.module.css";

/**
 * Whether the client's reports can reach it: red when a destination was reported wrong, with
 * a link to its destinations in the directory.
 */
export function DeliveryCard({
  clientId,
  destinations,
}: {
  clientId: string;
  destinations: readonly DestinationView[];
}) {
  const summary = summarizeDestinations(destinations).get(clientId);
  const blocked = summary?.blocked ?? 0;
  const text = !summary
    ? "No delivery destinations"
    : blocked > 0
      ? `${blocked} ${blocked === 1 ? "destination" : "destinations"} blocked`
      : summary.verified === summary.active
        ? "All destinations verified"
        : `${summary.active - summary.verified} not verified`;
  return (
    <div className={styles.card} data-tone={blocked > 0 ? "danger" : undefined}>
      <span className={styles.cardLabel}>Delivery</span>
      <span className={styles.cardValue}>{text}</span>
      <Link to={`/configuration/destinations?client=${clientId}`}>Open in Delivery</Link>
    </div>
  );
}
