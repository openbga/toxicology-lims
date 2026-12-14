import { Link } from "react-router";
import { RecordPickerInput } from "@/components/FormFields";
import { QueryContent } from "@/components/QueryContent";
import type { StorageLocationView } from "@/generated/StorageLocationView";
import { useCommandQuery, useHasCapability } from "@/lib/commands";
import { useLocationActivity } from "../material-config/activity";
import { buildLocationTree, fillState, usedText } from "../material-config/locationTree";
/**
 * The storage location picker. With `showFill`, a location that is full or nearly full is
 * marked in the list and the choice is still allowed.
 */
export function LocationChoice({ showFill = false }: { showFill?: boolean }) {
  const canConfigure = useHasCapability("manage_configuration");
  const query = useCommandQuery<StorageLocationView[]>("list_locations");
  const activity = useLocationActivity();
  return (
    <QueryContent query={query} what="storage locations">
      {(rows) => {
        const inside = buildLocationTree(rows, activity, new Set(), true).inside;
        const label = (r: StorageLocationView) => {
          const used = inside.get(r.locationId) ?? 0;
          const fill = showFill ? fillState(used, r.capacity) : null;
          const mark = fill === "full" ? "full" : "nearly full";
          return `${r.code} — ${r.name}${fill ? ` (${mark}: ${usedText(used, r.capacity)})` : ""}`;
        };
        return (
          <>
            <RecordPickerInput
              name="locationId"
              label="Storage location"
              options={rows
                .filter((r) => r.active)
                .map((r) => ({ id: r.locationId, label: label(r) }))}
              isRequired
            />
            {!rows.some((r) => r.active) && (
              <p>
                No active storage locations.{" "}
                {canConfigure ? (
                  <Link to="/setup/material?tab=locations">Configure storage locations</Link>
                ) : (
                  "An administrator must configure the required storage location."
                )}
              </p>
            )}
          </>
        );
      }}
    </QueryContent>
  );
}
