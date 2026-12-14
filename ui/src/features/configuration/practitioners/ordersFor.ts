import type { RecordOption } from "@/components/RecordPicker";
import type { ClientView } from "@/generated/ClientView";
import type { OrdersFor } from "@/generated/OrdersFor";
import type { PractitionerView } from "@/generated/PractitionerView";

/** A client, or one of its locations, named by `clients`; `null` when it is no longer listed. */
function placeOf(clients: readonly ClientView[], id: string) {
  for (const client of clients) {
    if (client.id === id) return { client, location: null };
    const location = client.locations.find((each) => each.id === id);
    if (location) return { client, location };
  }
  return null;
}

/** The ID a link is chosen by: its location, or its client for the whole client. */
export const linkChoice = (link: OrdersFor): string => link.clientLocationId ?? link.clientId;

/** The links for the chosen IDs; an ID no client or location has is dropped. */
export function linksFor(clients: readonly ClientView[], chosen: readonly string[]): OrdersFor[] {
  return chosen.flatMap((id) => {
    const place = placeOf(clients, id);
    if (!place) return [];
    return [{ clientId: place.client.id, clientLocationId: place.location?.id ?? null }];
  });
}

/** `Demo Clinic`, or `Demo Clinic › Annex` for one location. */
export function linkLabel(clients: readonly ClientView[], id: string): string {
  const place = placeOf(clients, id);
  if (!place) return "Unknown client";
  return place.location ? `${place.client.name} › ${place.location.name}` : place.client.name;
}

/** The clients and locations a practitioner orders for, as one line each. */
export const linkLabels = (clients: readonly ClientView[], links: readonly OrdersFor[]) =>
  links.map((link) => linkLabel(clients, linkChoice(link))).sort((a, b) => a.localeCompare(b));

/** One line of the panel: the client or location, and when the link was made. */
export interface LinkRow {
  label: string;
  linkedAt: string | undefined;
}

/** The practitioner's links as panel lines, by name. */
export function linkRows(
  clients: readonly ClientView[],
  practitioner: PractitionerView,
): LinkRow[] {
  return practitioner.ordersFor
    .map((link) => ({
      label: linkLabel(clients, linkChoice(link)),
      linkedAt: practitioner.linkedSince.find(
        (since) =>
          since.clientId === link.clientId &&
          (since.clientLocationId ?? null) === (link.clientLocationId ?? null),
      )?.linkedAt,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * What the Orders for field offers: every active client and active location, and any chosen
 * one that has since been retired, so it can be seen and removed.
 */
export function ordersForOptions(
  clients: readonly ClientView[],
  chosen: readonly string[],
): RecordOption[] {
  const keep = (active: boolean, id: string) => active || chosen.includes(id);
  return clients.flatMap((client) => [
    ...(keep(client.active, client.id)
      ? [{ id: client.id, label: client.name, description: client.code }]
      : []),
    ...client.locations
      .filter((location) => keep(location.active, location.id))
      .map((location) => ({
        id: location.id,
        label: `${client.name} › ${location.name}`,
        description: location.code,
      })),
  ]);
}
