import { Package, Thermometer } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/Button";
import type { DataGridColumn } from "@/components/DataGrid";
import { DetailPanel } from "@/components/DetailPanel";
import { Facts } from "@/components/Facts";
import { Directory } from "@/features/configuration/Directory";
import { useRetiredFilter } from "@/features/configuration/useShowRetired";
import type { StorageLocationView } from "@/generated/StorageLocationView";
import { labelOf } from "@/lib/choices";
import { useCommandQuery, useHasCapability } from "@/lib/commands";
import { useFindParam } from "@/lib/findParam";
import { useOpenRecord } from "@/lib/openRecord";
import { openRecordPanel } from "@/lib/openRecordPanel";
import { LocationContents, useLocationActivity } from "./activity";
import {
  LOCATION_DETAIL_COLUMNS,
  locationActivityColumns,
  treeCodeColumn,
} from "./LocationColumns";
import { LocationDialog } from "./LocationDialog";
import { buildLocationTree, LOCATION_TYPES, rangeText } from "./locationTree";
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

/** The name and the storage condition, which come after the code and the type and range. */
const NAME: DataGridColumn<StorageLocationView> = {
  id: "name",
  header: "Name",
  cell: (row) => row.name,
};
const CONDITION: DataGridColumn<StorageLocationView> = {
  id: "condition",
  header: "Storage condition",
  cell: condition,
};

const AVAILABILITY: DataGridColumn<StorageLocationView> = {
  id: "state",
  header: "Availability",
  cell: (row) => <AvailabilityBadge active={row.active} />,
  sortValue: availabilityText,
};

const FIND_FIELDS = (row: StorageLocationView) => [row.code, row.name, row.storageCondition];
const NO_ROWS: StorageLocationView[] = [];
const byLocation = (row: StorageLocationView) => row.locationId;

/** The location this one is inside, as "code — name". */
function parentOf(parentId: string | null, all: readonly StorageLocationView[]) {
  const parent = all.find((row) => row.locationId === parentId);
  return parent && `${parent.code} — ${parent.name}`;
}

/** The range that applies, and where it comes from when it is the parent's. */
function rangeFact(row: StorageLocationView, all: readonly StorageLocationView[]) {
  const range = rangeText(row);
  if (range === null) return "Not recorded";
  const from = row.usesParentRange ? parentOf(row.parentId, all) : null;
  return from ? `${range} (range of ${from})` : range;
}

/** The Storage locations tab: Find, Show retired, Refresh, and a side panel for every user. */
export function LocationDirectory({ links }: { links: React.ReactNode }) {
  const locations = useCommandQuery<StorageLocationView[]>("list_locations");
  const record = useOpenRecord();
  const activity = useLocationActivity();
  const [find] = useFindParam();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const toggle = useCallback(
    (id: string) =>
      setCollapsed((old) => {
        const next = new Set(old);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    [],
  );
  const everyLocation = locations.data ?? NO_ROWS;
  const tree = useMemo(
    () => buildLocationTree(everyLocation, activity, collapsed, find.trim() !== ""),
    [everyLocation, activity, collapsed, find],
  );
  const columns = useMemo(
    () => [
      treeCodeColumn(tree, collapsed, toggle),
      NAME,
      ...LOCATION_DETAIL_COLUMNS,
      CONDITION,
      ...locationActivityColumns(activity, tree.inside, (row) => record.open(row.locationId)),
      AVAILABILITY,
    ],
    [tree, collapsed, toggle, activity, record.open],
  );
  // The directory shows the rows in tree order, without those inside a collapsed location.
  const shownQuery = useMemo(
    () => ({ ...locations, data: locations.data && tree.rows }) as typeof locations,
    [locations, tree.rows],
  );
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
      query={shownQuery}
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
              {
                label: "Inside",
                value: parentOf(open.parentId, everyLocation) ?? "Top level",
              },
              {
                label: "Type",
                value: open.locationType
                  ? labelOf(LOCATION_TYPES, open.locationType)
                  : "Not recorded",
              },
              { label: "Allowed temperature range", value: rangeFact(open, everyLocation) },
              {
                label: "Capacity",
                value: open.capacity === null ? "Not recorded" : `${open.capacity} positions`,
              },
              { label: "Storage condition", value: condition(open) },
              { label: "Availability", value: availabilityText(open) },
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
          {editing && (
            <LocationDialog
              location={open}
              locations={everyLocation}
              onClose={() => setEditing(false)}
            />
          )}
        </DetailPanel>
      ))}
      add={{
        label: "Add storage location",
        emptyText: "Add named locations before recording material moves or excursions.",
        dialog: (onClose) => <LocationDialog locations={everyLocation} onClose={onClose} />,
      }}
    />
  );
}
