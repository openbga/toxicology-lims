import type { ClientActivityView } from "@/generated/ClientActivityView";
import type { ClientView } from "@/generated/ClientView";
import type { DestinationView } from "../destinations/contract";

/** One client's destinations that are not retired, counted by what they can deliver. */
export interface DestinationSummary {
  active: number;
  verified: number;
  /** Not verified yet: nobody has recorded a check of the address. */
  unverified: number;
  /** Reported wrong by a delivery attempt: reports do not reach the client by them. */
  blocked: number;
}

const NONE: DestinationSummary = { active: 0, verified: 0, unverified: 0, blocked: 0 };

/** The summary of each client's destinations, by client ID; retired destinations do not count. */
export function summarizeDestinations(
  destinations: readonly DestinationView[],
): ReadonlyMap<string, DestinationSummary> {
  const summaries = new Map<string, DestinationSummary>();
  for (const destination of destinations) {
    if (destination.retired) continue;
    const summary = summaries.get(destination.clientId) ?? { ...NONE };
    summary.active += 1;
    if (destination.state === "verified") summary.verified += 1;
    if (destination.state === "unverified") summary.unverified += 1;
    if (destination.state === "reported_wrong") summary.blocked += 1;
    summaries.set(destination.clientId, summary);
  }
  return summaries;
}

export type Summaries = ReadonlyMap<string, DestinationSummary>;

export const summaryOf = (summaries: Summaries, client: ClientView): DestinationSummary =>
  summaries.get(client.id) ?? NONE;

/** The activity of each client, by client ID. */
export type Activity = ReadonlyMap<string, ClientActivityView>;

export const indexActivity = (rows: readonly ClientActivityView[]): Activity =>
  new Map(rows.map((row) => [row.clientId, row]));

/** The client's locations that are not retired. */
export const activeLocations = (client: ClientView) =>
  client.locations.filter((location) => location.active);
