import { type ReactNode, useMemo } from "react";
import { FindCount, FindField, findRows, NoResults } from "@/components/FindField";
import { Select } from "@/components/Select";
import { Toolbar } from "@/components/Toolbar";
import { choiceOf } from "@/lib/choices";
import { useFindParam } from "@/lib/findParam";
import { useSearchParam } from "@/lib/searchParam";
import styles from "./updates.module.css";

/** The rows of a list that is not loaded yet; one array, so the memoized views hold. */
export const NO_ROWS: readonly never[] = [];

/** One value of "Show": the rows it keeps, with the label its count follows. */
export interface ShowChoice<Row, Id extends string> {
  id: Id;
  label: string;
  keep: (row: Row) => boolean;
}

/** The rows Find and Show leave, with what the toolbar needs to show and clear them. */
export interface RowView<Row, Id extends string> {
  shown: readonly Row[];
  total: number;
  query: string;
  setQuery: (text: string) => void;
  show: Id;
  setShow: (id: Id | null) => void;
  counts: Record<Id, number>;
  clear: () => void;
}

/**
 * Find (`?q=`) and Show (`?show=`) over the engine's whole list, which is small: the first
 * choice shows every row. `findFields` must stay the same between renders (`useCallback`).
 */
export function useRowView<Row, Id extends string>(
  rows: readonly Row[],
  choices: readonly [ShowChoice<Row, Id>, ...ShowChoice<Row, Id>[]],
  findFields: (row: Row) => readonly (string | null)[],
): RowView<Row, Id> {
  const [query, setQuery] = useFindParam();
  const [param, setShow] = useSearchParam("show");
  const [all] = choices;
  const show = choiceOf(choices, param) ?? all.id;
  const counts = useMemo(
    () =>
      Object.fromEntries(
        choices.map((choice) => [choice.id, rows.filter(choice.keep).length]),
      ) as Record<Id, number>,
    [choices, rows],
  );
  const keep = (choices.find((choice) => choice.id === show) ?? all).keep;
  const shown = useMemo(
    () => findRows(rows.filter(keep), query, findFields),
    [rows, keep, query, findFields],
  );
  const clear = () => (query.trim() === "" ? setShow(null) : setQuery(""));
  return { shown, total: rows.length, query, setQuery, show, setShow, counts, clear };
}

interface RowViewToolbarProps<Row, Id extends string> {
  view: RowView<Row, Id>;
  choices: readonly ShowChoice<Row, Id>[];
  /** The list's plural and singular, lower case: "installed versions". */
  noun: [many: string, one: string];
  /** The fields Find searches, as its placeholder. */
  placeholder: string;
  /** Buttons before Find, such as the approval that starts from outside the app. */
  actions?: ReactNode;
  /** Counts of some choices beside Show, as text. */
  summary?: string;
}

/** Find, Show with the count of each value, and "8 of 17 shown". */
export function RowViewToolbar<Row, Id extends string>({
  view,
  choices,
  noun,
  placeholder,
  actions,
  summary,
}: RowViewToolbarProps<Row, Id>) {
  const [many, one] = noun;
  return (
    <Toolbar
      variant="collection"
      count={<FindCount shown={view.shown.length} total={view.total} noun={many} one={one} />}
    >
      {actions}
      <FindField
        label={`Find ${many}`}
        placeholder={placeholder}
        value={view.query}
        onChange={view.setQuery}
      />
      <Select
        layout="inline"
        label="Show"
        name="show"
        options={choices.map(({ id, label }) => ({ id, label: `${label} (${view.counts[id]})` }))}
        value={view.show}
        onChange={(next) => view.setShow(choiceOf(choices, next) ?? null)}
      />
      {summary && <span className={styles.summary}>{summary}</span>}
    </Toolbar>
  );
}

/** "No … match" when Find or Show excludes every row. */
export function NoMatches<Row, Id extends string>({
  view,
  noun,
}: {
  view: RowView<Row, Id>;
  noun: string;
}) {
  return <NoResults noun={noun} query={view.query} onClear={view.clear} />;
}
