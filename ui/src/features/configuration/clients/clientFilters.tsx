import { useMemo } from "react";
import type { ClientView } from "@/generated/ClientView";
import type { Choice } from "@/lib/choices";
import type { DirectoryFilters } from "../Directory";
import { useShowFilter } from "../showFilter";
import { type Summaries, summaryOf } from "./clientSummary";

type Show = "all" | "active" | "retired" | "blocked";

const LABELS: readonly Choice<Show>[] = [
  { id: "all", label: "All clients" },
  { id: "active", label: "Active" },
  { id: "retired", label: "Retired" },
  { id: "blocked", label: "Destination blocked" },
];

/**
 * "Show": all, active, retired, or a destination that reports cannot reach, each with its
 * count over all clients, kept in the address as `?show=`. The engine returns every client,
 * so the filter runs here.
 */
export function useClientFilters(
  clients: readonly ClientView[],
  summaries: Summaries,
): DirectoryFilters<ClientView> {
  const keeps = useMemo(
    () => ({
      all: () => true,
      active: (client: ClientView) => client.active,
      retired: (client: ClientView) => !client.active,
      blocked: (client: ClientView) => summaryOf(summaries, client).blocked > 0,
    }),
    [summaries],
  );
  return useShowFilter({
    labels: LABELS,
    keeps,
    rows: clients,
    summary: (counts) =>
      `Active (${counts.active}) · Retired (${counts.retired}) · Destination blocked (${counts.blocked})`,
  });
}
