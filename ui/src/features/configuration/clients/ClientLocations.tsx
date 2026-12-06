import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/Button";
import { DataGrid, type DataGridColumn, type GridRowActions } from "@/components/DataGrid";
import { DetailPanel } from "@/components/DetailPanel";
import { Facts } from "@/components/Facts";
import { Section } from "@/components/Section";
import type { ClientLocationView } from "@/generated/ClientLocationView";
import type { ClientView } from "@/generated/ClientView";
import { useHasCapability } from "@/lib/commands";
import {
  AvailabilityBadge,
  auditPath,
  availabilityText,
} from "../../accessioning/material-config/setupParts";
import type { DestinationView } from "../destinations/contract";
import { useDialog } from "../useDialog";
import { AddLocationDialog } from "./AddLocationDialog";
import { CorrectClientDialog } from "./CorrectClientDialog";
import styles from "./clients.module.css";
import { DirectoryHistory } from "./DirectoryHistory";
import { ShowRetired } from "./ShowRetired";

const getRowId = (location: ClientLocationView) => location.id;

/** Code, name, availability, and how many destinations that are not retired use the location. */
function columns(
  destinations: readonly DestinationView[],
): readonly DataGridColumn<ClientLocationView>[] {
  const using = (location: ClientLocationView) =>
    destinations.filter((each) => each.clientLocationId === location.id && !each.retired).length;
  return [
    {
      id: "code",
      header: "Code",
      cell: (row) => row.code,
      sortValue: (row) => row.code,
      width: 180,
    },
    {
      id: "name",
      header: "Name",
      cell: (row) => row.name,
      sortValue: (row) => row.name,
    },
    {
      id: "state",
      header: "Availability",
      cell: (row) => <AvailabilityBadge active={row.active} />,
      sortValue: availabilityText,
      width: 140,
    },
    {
      id: "destinations",
      header: "Destinations",
      cell: using,
      sortValue: using,
      width: 300,
    },
  ];
}

/**
 * Locations retain identity and correction history when their facts or availability change.
 * Retired locations show only with "Show retired".
 */
export function ClientLocations({
  client,
  destinations,
}: {
  client: ClientView;
  destinations: readonly DestinationView[];
}) {
  const dialog = useDialog();
  const navigate = useNavigate();
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [showRetired, setShowRetired] = useState(false);
  const canEdit = useHasCapability("manage_configuration");
  const canAudit = useHasCapability("view_audit");
  const shown = useMemo(
    () => (showRetired ? client.locations : client.locations.filter((each) => each.active)),
    [client.locations, showRetired],
  );
  const grid = useMemo(() => columns(destinations), [destinations]);
  const location = client.locations.find((row) => row.id === selected);
  const rowActions: GridRowActions<ClientLocationView> = {
    label: (row) => row.name,
    hasItems: () => canEdit || canAudit,
    items: (row) => [
      ...(canEdit
        ? [
            {
              id: "correct",
              label: "Correct location",
              onAction: () => {
                setSelected(row.id);
                setEditing(true);
              },
            },
          ]
        : []),
      ...(canAudit
        ? [
            {
              id: "audit",
              label: "View in audit trail",
              onAction: () => navigate(auditPath("location", row.id)),
            },
          ]
        : []),
    ],
  };
  return (
    <Section
      title={`Locations (${shown.length})`}
      actions={
        <div className={styles.sectionActions}>
          <ShowRetired isSelected={showRetired} onChange={setShowRetired} />
          <Button onPress={dialog.open}>Add location</Button>
        </div>
      }
    >
      {shown.length === 0 ? (
        <p>{client.locations.length === 0 ? "No locations yet." : "No locations in use."}</p>
      ) : (
        <DataGrid
          label={`Locations of ${client.name}`}
          columns={grid}
          rows={shown}
          getRowId={getRowId}
          onRowAction={(row) => setSelected(row.id)}
          rowActions={rowActions}
        />
      )}
      {location && (
        <DetailPanel
          identifier={location.name}
          onClose={() => setSelected(null)}
          actions={canEdit && <Button onPress={() => setEditing(true)}>Correct location</Button>}
        >
          <Facts
            items={[
              { label: "Code", value: location.code },
              { label: "Availability", value: <AvailabilityBadge active={location.active} /> },
              { label: "Revision", value: location.revision },
            ]}
          />
          <DirectoryHistory key={location.id} record={{ kind: "location", id: location.id }} />
        </DetailPanel>
      )}
      {editing && location && (
        <CorrectClientDialog kind="location" record={location} onClose={() => setEditing(false)} />
      )}
      {dialog.isOpen && <AddLocationDialog client={client} onClose={dialog.close} />}
    </Section>
  );
}
