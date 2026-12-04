import { useMemo } from "react";
import { Select } from "@/components/Select";
import type { ClientView } from "@/generated/ClientView";
import { type Choice, choiceOf } from "@/lib/choices";
import { useSearchParam } from "@/lib/searchParam";
import { type DirectoryFilters, useClearParams } from "../Directory";
import { type Summaries, summaryOf } from "./clientSummary";
import styles from "./clients.module.css";

type Show = "all" | "active" | "retired" | "blocked";
const PARAM = "show";
const PARAMS = [PARAM];

const keeps: Record<Show, (client: ClientView, summaries: Summaries) => boolean> = {
  all: () => true,
  active: (client) => client.active,
  retired: (client) => !client.active,
  blocked: (client, summaries) => summaryOf(summaries, client).blocked > 0,
};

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
  const [param, setParam] = useSearchParam(PARAM);
  const clear = useClearParams(PARAMS);
  const show = choiceOf(LABELS, param) ?? "all";
  const counts = useMemo(
    () =>
      Object.fromEntries(
        LABELS.map((choice) => [
          choice.id,
          clients.filter((client) => keeps[choice.id](client, summaries)).length,
        ]),
      ) as Record<Show, number>,
    [clients, summaries],
  );
  const options = LABELS.map((choice) => ({
    ...choice,
    label: `${choice.label} (${counts[choice.id]})`,
  }));
  const keep = useMemo(
    () => (client: ClientView) => keeps[show](client, summaries),
    [show, summaries],
  );
  return {
    controls: (
      <>
        <Select
          layout="inline"
          label="Show"
          name="show"
          options={options}
          value={show}
          onChange={(next) => {
            const chosen = choiceOf(LABELS, next) ?? "all";
            setParam(chosen === "all" ? null : chosen);
          }}
        />
        <span className={styles.counts}>
          {`Active (${counts.active}) · Retired (${counts.retired}) · Destination blocked (${counts.blocked})`}
        </span>
      </>
    ),
    isSet: show !== "all",
    keep,
    clear,
  };
}
