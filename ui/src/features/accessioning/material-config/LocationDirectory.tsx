import { Package, Thermometer } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/Button";
import type { DataGridColumn } from "@/components/DataGrid";
import { DetailPanel } from "@/components/DetailPanel";
import { Facts } from "@/components/Facts";
import { codedColumns } from "@/features/configuration/catalogColumns";
import { Directory } from "@/features/configuration/Directory";
import { useRetiredFilter } from "@/features/configuration/useShowRetired";
import type { StorageLocationView } from "@/generated/StorageLocationView";
import { useCommandQuery, useHasCapability } from "@/lib/commands";
import { useOpenRecord } from "@/lib/openRecord";
import { openRecordPanel } from "@/lib/openRecordPanel";
import { LocationContents, locationActivityColumns, useLocationActivity } from "./activity";
import { LocationDialog } from "./LocationDialog";
import {
  AvailabilityBadge,
  auditPath,
  availabilityText,
  EXCURSIONS_PATH,
  PAGE_TITLE,
  setupTabs,
  useSetupRowActions,
} from "./setupParts";

const condition = (row: StorageLocationView) => row.storageCondition ?? "Not recorded";

/** Code, name and storage condition; the activity columns follow, then Availability. */
const LEADING_COLUMNS: readonly DataGridColumn<StorageLocationView>[] = [
  ...codedColumns<StorageLocationView>(),
  { id: "condition", header: "Storage condition", cell: condition, sortValue: condition },
];

const AVAILABILITY: DataGridColumn<StorageLocationView> = {
  id: "state",
  header: "Availability",
  cell: (row) => <AvailabilityBadge active={row.active} />,
  sortValue: availabilityText,
};

const FIND_FIELDS = (row: StorageLocationView) => [row.code, row.name, row.storageCondition];
const byLocation = (row: StorageLocationView) => row.locationId;

/** The Storage locations tab: Find, Show retired, Refresh, and a side panel for every user. */
export function LocationDirectory({ links }: { links: React.ReactNode }) {
  const locations = useCommandQuery<StorageLocationView[]>("list_locations");
  const activity = useLocationActivity();
  const columns = useMemo(
    () => [
      ...LEADING_COLUMNS,
      ...locationActivityColumns(activity, (row) => record.open(row.locationId)),
      AVAILABILITY,
    ],
    [activity],
  );
  const record = useOpenRecord();
  const navigate = useNavigate();
  const filters = useRetiredFilter<StorageLocationView>("locations");
  const canEdit = useHasCapability("manage_configuration");
  const canAudit = useHasCapability("view_audit");
  const accession = useHasCapability("accession");
  const quality = useHasCapability("manage_quality");
  const canSeeExcursions = accession || quality;
  const [editing, setEditing] = useState(false);
  const rowActions = useSetupRowActions<StorageLocationView>({
    label: (row) => row.code,
    open: (row) => record.open(row.locationId),
    configure: {
      label: "Configure location",
      run: (row) => {
        record.open(row.locationId);
        setEditing(true);
      },
    },
    more: (row) =>
      canSeeExcursions
        ? [
            {
              id: "containers",
              label: "View containers here",
              icon: Package,
              onAction: () => record.open(row.locationId),
            },
            {
              id: "excursions",
              label: "View storage excursions",
              icon: Thermometer,
              onAction: () => navigate(EXCURSIONS_PATH),
            },
          ]
        : [],
    recordType: "location",
    recordId: byLocation,
  });
  return (
    <Directory
      title={PAGE_TITLE}
      gridLabel="Storage locations"
      description="Label printers for container labels, and named locations where material is stored."
      noun={{ many: "locations", one: "location", named: "storage locations" }}
      query={locations}
      columns={columns}
      filters={filters}
      tabs={setupTabs("locations")}
      links={links}
      refreshable
      getRowId={byLocation}
      findFields={FIND_FIELDS}
      findPlaceholder="Code, name or condition"
      onRowAction={(row, order) => record.open(row.locationId, order)}
      rowActions={rowActions}
      openRowId={record.openId}
      onOrderChange={record.followOrder}
      panel={openRecordPanel(record, locations.data, byLocation, (open) => (
        <DetailPanel
          identifier={open.code}
          status={<AvailabilityBadge active={open.active} />}
          actions={canEdit && <Button onPress={() => setEditing(true)}>Configure location</Button>}
          onClose={record.close}
          onPrevious={record.previous}
          onNext={record.next}
        >
          <Facts
            items={[
              { label: "Name", value: open.name },
              { label: "Storage condition", value: condition(open) },
              { label: "Availability", value: availabilityText(open) },
              {
                label: "Containers here",
                value: activity.get(open.locationId)?.containersHere ?? null,
              },
              {
                label: "Open excursions",
                value: activity.get(open.locationId)?.openExcursions ?? null,
              },
              { label: "Revision", value: open.revision },
              ...(canAudit
                ? [
                    {
                      label: "Audit",
                      value: (
                        <Link to={auditPath("location", open.locationId)}>View in audit trail</Link>
                      ),
                    },
                  ]
                : []),
            ]}
          />
          <LocationContents
            key={open.locationId}
            locationId={open.locationId}
            containersHere={activity.get(open.locationId)?.containersHere ?? 0}
            canSee={canSeeExcursions}
          />
          {editing && <LocationDialog location={open} onClose={() => setEditing(false)} />}
        </DetailPanel>
      ))}
      add={{
        label: "Add storage location",
        emptyText: "Add named locations before recording material moves or excursions.",
        dialog: (onClose) => <LocationDialog onClose={onClose} />,
      }}
    />
  );
}
