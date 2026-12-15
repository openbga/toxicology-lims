import { useMemo } from "react";
import { Select } from "@/components/Select";
import { type Choice, choiceOf } from "@/lib/choices";
import { useSearchParam } from "@/lib/searchParam";
import styles from "./configuration.module.css";
import { type DirectoryFilters, useClearParams } from "./Directory";

const PARAM = "show";
const PARAMS = [PARAM];

interface ShowFilter<Row extends object, Show extends string> {
  /** The choices, "all" among them; each shows its count over all rows. */
  labels: readonly Choice<Show>[];
  /** Which rows each choice keeps. Keep stable between renders (`useMemo` or a constant). */
  keeps: Record<Show, (row: Row) => boolean>;
  rows: readonly Row[];
  /** The line after the select, from the counts. */
  summary: (counts: Record<Show, number>) => string;
}

/**
 * "Show" for a directory: all, or one kind of record, each with its count over all rows and
 * kept in the address as `?show=`. The engine returns every record, so the filter runs here.
 */
export function useShowFilter<Row extends object, Show extends string>({
  labels,
  keeps,
  rows,
  summary,
}: ShowFilter<Row, Show>): DirectoryFilters<Row> {
  const [param, setParam] = useSearchParam(PARAM);
  const clear = useClearParams(PARAMS);
  const all = "all" as Show;
  const show = choiceOf(labels, param) ?? all;
  const counts = useMemo(
    () =>
      Object.fromEntries(
        labels.map((choice) => [choice.id, rows.filter(keeps[choice.id]).length]),
      ) as Record<Show, number>,
    [labels, keeps, rows],
  );
  const options = labels.map((choice) => ({
    ...choice,
    label: `${choice.label} (${counts[choice.id]})`,
  }));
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
            const chosen = choiceOf(labels, next) ?? all;
            setParam(chosen === all ? null : chosen);
          }}
        />
        <span className={styles.counts}>{summary(counts)}</span>
      </>
    ),
    isSet: show !== all,
    keep: keeps[show],
    clear,
  };
}
