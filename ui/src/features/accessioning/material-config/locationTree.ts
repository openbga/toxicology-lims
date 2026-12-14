import type { LocationActivity } from "@/generated/LocationActivity";
import type { LocationType } from "@/generated/LocationType";
import type { StorageLocationView } from "@/generated/StorageLocationView";
import type { Choice } from "@/lib/choices";

export const LOCATION_TYPES: readonly Choice<LocationType>[] = [
  { id: "room", label: "Room" },
  { id: "refrigerator", label: "Refrigerator" },
  { id: "freezer", label: "Freezer" },
  { id: "shelf", label: "Shelf" },
  { id: "rack", label: "Rack" },
  { id: "box", label: "Box" },
];

/** A location is marked "Nearly full" from this share of its capacity. */
export const NEARLY_FULL_PERCENT = 90;

/** The allowed range that applies to a location, such as "2 to 8 °C", or null if none is set. */
export function rangeText(row: StorageLocationView): string | null {
  const low = row.effectiveLowestCelsius;
  const high = row.effectiveHighestCelsius;
  return low !== null && high !== null ? `${low} to ${high} °C` : null;
}

/** How full a location is: "full" at its capacity, "nearly" from `NEARLY_FULL_PERCENT`. */
export function fillState(used: number, capacity: number | null): "full" | "nearly" | null {
  if (capacity === null) return null;
  if (used >= capacity) return "full";
  return used * 100 >= capacity * NEARLY_FULL_PERCENT ? "nearly" : null;
}

/** "12 of 80" for a location with a capacity, otherwise just the count. */
export const usedText = (used: number, capacity: number | null) =>
  capacity === null ? String(used) : `${used} of ${capacity}`;

export interface LocationTree {
  /** Locations in tree order (each parent before its children), hiding collapsed branches. */
  rows: StorageLocationView[];
  depth: ReadonlyMap<string, number>;
  /** IDs of the locations that have locations inside them. */
  parents: ReadonlySet<string>;
  /** Containers stored in the location or any location inside it. */
  inside: ReadonlyMap<string, number>;
}

/**
 * Orders the flat list as a tree and counts containers inside each branch. A location whose
 * parent is not in `all` is shown at the top level. Branches in `collapsed` hide what is
 * inside them, unless `expandAll`.
 */
export function buildLocationTree(
  all: readonly StorageLocationView[],
  activity: ReadonlyMap<string, LocationActivity>,
  collapsed: ReadonlySet<string>,
  expandAll: boolean,
): LocationTree {
  const known = new Set(all.map((row) => row.locationId));
  const children = new Map<string | null, StorageLocationView[]>();
  for (const row of all) {
    const key = row.parentId !== null && known.has(row.parentId) ? row.parentId : null;
    children.set(key, [...(children.get(key) ?? []), row]);
  }
  const rows: StorageLocationView[] = [];
  const depth = new Map<string, number>();
  const inside = new Map<string, number>();
  const visit = (row: StorageLocationView, level: number): number => {
    const id = row.locationId;
    depth.set(id, level);
    rows.push(row);
    const shown = rows.length;
    let total = activity.get(id)?.containersHere ?? 0;
    for (const kid of children.get(id) ?? []) total += visit(kid, level + 1);
    if (!expandAll && collapsed.has(id)) rows.length = shown;
    inside.set(id, total);
    return total;
  };
  for (const root of children.get(null) ?? []) visit(root, 0);
  const parents = new Set([...children.keys()].filter((key): key is string => key !== null));
  return { rows, depth, parents, inside };
}

/** The location and everything inside it, for a parent choice that cannot create a loop. */
export function withDescendants(all: readonly StorageLocationView[], id: string): Set<string> {
  const found = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const row of all) {
      if (row.parentId !== null && found.has(row.parentId) && !found.has(row.locationId)) {
        found.add(row.locationId);
        grew = true;
      }
    }
  }
  return found;
}
