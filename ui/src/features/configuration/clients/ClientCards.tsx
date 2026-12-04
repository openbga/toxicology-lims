import type { ReactNode } from "react";
import { Link } from "react-router";
import type { ClientActivityView } from "@/generated/ClientActivityView";
import type { ClientView } from "@/generated/ClientView";
import type { DestinationView } from "../destinations/contract";
import { type DestinationSummary, summarizeDestinations } from "./clientSummary";
import styles from "./clients.module.css";

function Card({
  label,
  value,
  to,
  link,
  tone,
  state,
}: {
  label: string;
  value: ReactNode;
  to: string;
  link: string;
  tone?: "danger";
  /** Sent with the link, for the page it opens. */
  state?: unknown;
}) {
  return (
    <div className={styles.card} data-tone={tone}>
      <span className={styles.cardLabel}>{label}</span>
      <span className={styles.cardValue}>{value}</span>
      <Link to={to} state={state}>
        {link}
      </Link>
    </div>
  );
}

/** What the delivery card says: red when a destination was reported wrong. */
function deliveryText(summary: DestinationSummary | undefined) {
  if (!summary) return "No delivery destinations";
  if (summary.blocked > 0) {
    return `${summary.blocked} ${summary.blocked === 1 ? "destination" : "destinations"} blocked`;
  }
  if (summary.verified === summary.active) return "All destinations verified";
  return `${summary.active - summary.verified} not verified`;
}

/**
 * The three summary cards of a client's page: its orders of the last 30 days and its released
 * reports, each with a link to that list found by the client's name, and whether its reports
 * can reach it.
 */
export function ClientCards({
  client,
  activity,
  destinations,
}: {
  client: ClientView;
  activity: ClientActivityView | undefined;
  destinations: readonly DestinationView[];
}) {
  const summary = summarizeDestinations(destinations).get(client.id);
  const find = new URLSearchParams({ q: client.name });
  return (
    <div className={styles.cards}>
      <Card
        label="Orders in the last 30 days"
        value={activity?.ordersLast30Days ?? "—"}
        to={`/orders?${find}`}
        link="Open in Orders"
      />
      <Card
        label="Reports released"
        value={activity?.reportsReleased ?? "—"}
        to={`/reports?${find}`}
        link="Open in Reports"
      />
      <Card
        label="Delivery"
        value={deliveryText(summary)}
        to={`/configuration/destinations?client=${client.id}`}
        link="Open in Delivery"
        state={{ fromClient: { id: client.id, name: client.name } }}
        tone={summary && summary.blocked > 0 ? "danger" : undefined}
      />
    </div>
  );
}
