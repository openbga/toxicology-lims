import type { UseQueryResult } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/Button";
import { DataGrid, type DataGridColumn, type GridRowActions } from "@/components/DataGrid";
import { QueryContent } from "@/components/QueryContent";
import { Section } from "@/components/Section";
import { Timestamp } from "@/components/Timestamp";
import type { ClientView } from "@/generated/ClientView";
import type { CommandError } from "@/generated/CommandError";
import { labelOf } from "@/lib/choices";
import { useHasCapability } from "@/lib/commands";
import { auditPath } from "../../accessioning/material-config/setupParts";
import { AddDestinationDialog } from "../destinations/AddDestinationDialog";
import type { DestinationView } from "../destinations/contract";
import { useDestinationActions } from "../destinations/DestinationActions";
import { DestinationStatus } from "../destinations/destinationColumns";
import { CHANNELS } from "../destinations/labels";
import { useDialog } from "../useDialog";
import styles from "./clients.module.css";
import { ShowRetired } from "./ShowRetired";

const getRowId = (row: DestinationView) => row.destinationId;
const destinationPath = (row: DestinationView) =>
  `/configuration/destinations?open=${row.destinationId}`;

const dash = <span className={styles.muted}>—</span>;

/** The person who verified it, with the date and how it was checked under the name. */
function Verified({ destination }: { destination: DestinationView }) {
  if (!destination.verified) return dash;
  const { by, at, method, byCreator } = destination.verified;
  return (
    <span className={styles.verifier}>
      {by.displayName}
      <span className={styles.detail}>
        <Timestamp value={at} /> · {method}
        {byCreator && " · verified by its creator"}
      </span>
    </span>
  );
}

/** The client's destinations: label, location, channel, address, state and who verified it. */
function columns(client: ClientView): readonly DataGridColumn<DestinationView>[] {
  const location = (row: DestinationView) =>
    client.locations.find((each) => each.id === row.clientLocationId)?.name ?? null;
  return [
    {
      id: "label",
      header: "Label",
      identifier: true,
      cell: (row) => row.label,
      sortValue: (row) => row.label,
    },
    {
      id: "location",
      header: "Location",
      cell: (row) => location(row) ?? dash,
      sortValue: (row) => location(row) ?? "",
    },
    {
      id: "channel",
      header: "Channel",
      cell: (row) => labelOf(CHANNELS, row.channel),
      sortValue: (row) => row.channel,
    },
    { id: "address", header: "Address", cell: (row) => row.address ?? dash },
    {
      id: "state",
      header: "State",
      cell: (row) => <DestinationStatus destination={row} />,
      sortValue: (row) => row.state,
      width: 150,
    },
    {
      id: "verification",
      header: "Verified by",
      cell: (row) => <Verified destination={row} />,
      wrap: true,
    },
  ];
}

/**
 * Where this client's reports go (REQ-RPT-012): its destinations, 1–5 per client; retired
 * ones show only with "Show retired". A row opens the destination in the delivery
 * destinations directory, and its menu offers the actions the engine allows on it.
 */
export function ClientDestinations({
  client,
  clients,
  destinations,
}: {
  client: ClientView;
  clients: readonly ClientView[];
  destinations: UseQueryResult<DestinationView[], CommandError>;
}) {
  const navigate = useNavigate();
  const dialog = useDialog();
  const [showRetired, setShowRetired] = useState(false);
  const canAudit = useHasCapability("view_audit");
  const { actionsOf, dialog: actionDialog } = useDestinationActions(destinations.data ?? []);
  const grid = useMemo(() => columns(client), [client]);
  const rowActions: GridRowActions<DestinationView> = {
    label: (row) => row.label,
    hasItems: () => true,
    items: (row) => [
      { id: "open", label: "Open", onAction: () => void navigate(destinationPath(row)) },
      ...actionsOf(row),
      ...(canAudit
        ? [
            {
              id: "audit",
              label: "View in audit trail",
              onAction: () => navigate(auditPath("delivery_destination", row.destinationId)),
            },
          ]
        : []),
    ],
  };
  const visible = (rows: readonly DestinationView[]) =>
    showRetired ? rows : rows.filter((row) => !row.retired);
  return (
    <Section
      title={`Delivery destinations (${visible(destinations.data ?? []).length})`}
      actions={
        <>
          <ShowRetired isSelected={showRetired} onChange={setShowRetired} />
          <Button onPress={dialog.open}>Add destination</Button>
        </>
      }
    >
      <QueryContent
        query={destinations}
        what="delivery destinations"
        loadingRows={3}
        empty={{
          when: (rows) => visible(rows).length === 0,
          title: "No delivery destinations yet",
          description: "Add where this client's reports go.",
        }}
      >
        {(rows) => (
          <DataGrid
            label={`Delivery destinations of ${client.name}`}
            columns={grid}
            rows={visible(rows)}
            getRowId={getRowId}
            onRowAction={(row) => void navigate(destinationPath(row))}
            rowActions={rowActions}
          />
        )}
      </QueryContent>
      {dialog.isOpen && (
        <AddDestinationDialog clients={clients} presetClientId={client.id} onClose={dialog.close} />
      )}
      {actionDialog}
    </Section>
  );
}
