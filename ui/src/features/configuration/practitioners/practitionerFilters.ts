import type { PractitionerView } from "@/generated/PractitionerView";
import type { Choice } from "@/lib/choices";
import type { DirectoryFilters } from "../Directory";
import { useShowFilter } from "../showFilter";

type Show = "all" | "active" | "retired" | "noClient" | "noPhone";

const LABELS: readonly Choice<Show>[] = [
  { id: "all", label: "All practitioners" },
  { id: "active", label: "Active" },
  { id: "retired", label: "Retired" },
  { id: "noClient", label: "No client" },
  { id: "noPhone", label: "No phone" },
];

const KEEPS: Record<Show, (practitioner: PractitionerView) => boolean> = {
  all: () => true,
  active: (practitioner) => practitioner.active,
  retired: (practitioner) => !practitioner.active,
  noClient: (practitioner) => practitioner.ordersFor.length === 0,
  noPhone: (practitioner) => !practitioner.phone,
};

/**
 * "Show": all, active, retired, without a client or without a phone, each with its count over
 * all practitioners, kept in the address as `?show=`. The engine returns every practitioner,
 * so the filter runs here.
 */
export function usePractitionerFilters(
  practitioners: readonly PractitionerView[],
): DirectoryFilters<PractitionerView> {
  return useShowFilter({
    labels: LABELS,
    keeps: KEEPS,
    rows: practitioners,
    summary: (counts) =>
      `Active (${counts.active}) · Retired (${counts.retired}) · No client (${counts.noClient}) · No phone (${counts.noPhone})`,
  });
}
