import { ChevronDown, ChevronRight } from "lucide-react";
import type { CSSProperties } from "react";
import { Link } from "react-router";
import type { DataGridColumn } from "@/components/DataGrid";
import { StatusBadge } from "@/components/StatusBadge";
import type { LocationActivity } from "@/generated/LocationActivity";
import type { StorageLocationView } from "@/generated/StorageLocationView";
import { labelOf } from "@/lib/choices";
import styles from "./activity.module.css";
import { fillState, LOCATION_TYPES, type LocationTree, rangeText, usedText } from "./locationTree";
import { EXCURSIONS_PATH } from "./setupParts";

/**
 * The code, indented by how deep the location is, with a button that expands or collapses the
 * locations inside it. A row's own click still opens the record.
 */
export function treeCodeColumn(
  tree: LocationTree,
  collapsed: ReadonlySet<string>,
  toggle: (id: string) => void,
): DataGridColumn<StorageLocationView> {
  return {
    id: "code",
    header: "Code",
    width: 260,
    identifier: true,
    cell: (row) => {
      const id = row.locationId;
      const isCollapsed = collapsed.has(id);
      return (
        <span
          className={styles.treeCode}
          style={{ "--depth": tree.depth.get(id) ?? 0 } as CSSProperties}
        >
          {tree.parents.has(id) ? (
            <button
              type="button"
              className={styles.treeToggle}
              aria-expanded={!isCollapsed}
              aria-label={`${isCollapsed ? "Expand" : "Collapse"} ${row.code}`}
              onClick={(event) => {
                event.stopPropagation();
                toggle(id);
              }}
            >
              {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
            </button>
          ) : (
            <span className={styles.treeToggle} aria-hidden="true" />
          )}
          {row.code}
        </span>
      );
    },
  };
}

/** The type and the allowed temperature range, "Not recorded" when none is set. */
export const LOCATION_DETAIL_COLUMNS: readonly DataGridColumn<StorageLocationView>[] = [
  {
    id: "type",
    header: "Type",
    width: 140,
    cell: (row) => (row.locationType ? labelOf(LOCATION_TYPES, row.locationType) : "Not recorded"),
  },
  {
    id: "range",
    header: "Temperature range",
    width: 160,
    cell: (row) => rangeText(row) ?? "Not recorded",
  },
];

/**
 * The two location columns: containers inside it now (its own and those of the locations
 * inside it) of its capacity, a link that opens the location's panel with its contents, marked
 * when full or nearly full; and open excursions, a yellow "N open" link to Storage
 * excursions, or a dash.
 */
export function locationActivityColumns(
  activity: Map<string, LocationActivity>,
  inside: ReadonlyMap<string, number>,
  open: (row: StorageLocationView) => void,
): DataGridColumn<StorageLocationView>[] {
  return [
    {
      id: "containersHere",
      header: "Containers (used of capacity)",
      cell: (row) => {
        const used = inside.get(row.locationId);
        if (used === undefined) return null;
        if (used === 0 && row.capacity === null) return "—";
        const fill = fillState(used, row.capacity);
        return (
          <>
            <button
              type="button"
              className={styles.countLink}
              onClick={(event) => {
                event.stopPropagation();
                open(row);
              }}
            >
              {usedText(used, row.capacity)}
            </button>
            {fill && (
              <StatusBadge tone="warning">{fill === "full" ? "Full" : "Nearly full"}</StatusBadge>
            )}
          </>
        );
      },
      sortValue: (row) => inside.get(row.locationId) ?? 0,
    },
    {
      id: "openExcursions",
      header: "Open excursions",
      cell: (row) => {
        const count = activity.get(row.locationId)?.openExcursions;
        if (count === undefined) return null;
        return count > 0 ? (
          <Link to={EXCURSIONS_PATH}>
            <StatusBadge tone="warning">{`${count} open`}</StatusBadge>
          </Link>
        ) : (
          "—"
        );
      },
      sortValue: (row) => activity.get(row.locationId)?.openExcursions ?? 0,
    },
  ];
}
