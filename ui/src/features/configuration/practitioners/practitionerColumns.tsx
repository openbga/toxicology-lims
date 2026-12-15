import type { DataGridColumn } from "@/components/DataGrid";
import { StatusBadge } from "@/components/StatusBadge";
import type { ClientView } from "@/generated/ClientView";
import type { PractitionerActivityView } from "@/generated/PractitionerActivityView";
import type { PractitionerView } from "@/generated/PractitionerView";
import { AvailabilityBadge } from "../../accessioning/material-config/setupParts";
import { LastOrderText } from "../clients/clientColumns";
import { linkLabels } from "./ordersFor";

/** A practitioner registered before the phone was required. */
export const NO_PHONE = "Not recorded";

export function practitionerName({ familyName, givenNames }: PractitionerView): string {
  return givenNames ? `${familyName}, ${givenNames}` : familyName;
}

/** The activity of each practitioner, by practitioner ID. */
export type PractitionerActivity = ReadonlyMap<string, PractitionerActivityView>;

export const indexPractitionerActivity = (
  rows: readonly PractitionerActivityView[],
): PractitionerActivity => new Map(rows.map((row) => [row.practitionerId, row]));

/** The clients and locations the practitioner orders for, or a warning badge when none. */
function ClientsText({
  practitioner,
  clients,
}: {
  practitioner: PractitionerView;
  clients: readonly ClientView[];
}) {
  if (practitioner.ordersFor.length === 0)
    return <StatusBadge tone="warning">No client</StatusBadge>;
  return <>{linkLabels(clients, practitioner.ordersFor).join(", ")}</>;
}

/** The practitioner list's columns: name, clients, last order, availability, NPI, phone. */
export function practitionerColumns(
  clients: readonly ClientView[],
  activity: PractitionerActivity,
): readonly DataGridColumn<PractitionerView>[] {
  return [
    {
      id: "name",
      header: "Name",
      identifier: true,
      cell: practitionerName,
      sortValue: practitionerName,
    },
    {
      id: "clients",
      header: "Clients",
      cell: (row) => <ClientsText practitioner={row} clients={clients} />,
      sortValue: (row) => row.ordersFor.length,
      wrap: true,
    },
    {
      id: "lastOrder",
      header: "Last order",
      cell: (row) =>
        activity.get(row.id)?.lastOrderAt ? <LastOrderText activity={activity.get(row.id)} /> : "—",
      sortValue: (row) => activity.get(row.id)?.lastOrderAt ?? "",
      width: 150,
    },
    {
      id: "state",
      header: "Availability",
      cell: (row) => <AvailabilityBadge active={row.active} />,
      sortValue: (row) => (row.active ? "Active" : "Retired"),
      width: 110,
    },
    { id: "npi", header: "NPI", cell: (row) => row.npi, sortValue: (row) => row.npi, width: 110 },
    {
      id: "phone",
      header: "Phone",
      cell: (row) => row.phone ?? <StatusBadge tone="warning">{NO_PHONE}</StatusBadge>,
      width: 180,
    },
  ];
}
