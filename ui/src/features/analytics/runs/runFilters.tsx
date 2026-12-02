import { Button } from "@/components/Button";
import { FindField } from "@/components/FindField";
import { Select } from "@/components/Select";
import type { InstrumentReadinessView } from "@/generated/InstrumentReadinessView";
import type { MethodView } from "@/generated/MethodView";
import type { RunCounts } from "@/generated/RunCounts";
import type { RunState } from "@/generated/RunState";
import { type Choice, choiceOf, optionalText } from "@/lib/choices";
import { useCommandQuery } from "@/lib/commands";
import { useFindParam } from "@/lib/findParam";
import { useClearSearchParams, useSearchParam } from "@/lib/searchParam";
import { LIST_INSTRUMENT_READINESS, LIST_METHODS } from "../contract";

const ALL = "all";
type Shown = RunState | typeof ALL;

const SHOWN: readonly Choice<Shown>[] = [
  { id: "open", label: "Open runs" },
  { id: "closed", label: "Closed runs" },
  { id: ALL, label: "All runs" },
];

/** The Show filter's choices, each followed by how many runs it holds when the engine said. */
function shownOptions(counts: RunCounts | undefined): readonly Choice<Shown>[] {
  if (!counts) return SHOWN;
  const total = { open: counts.open, closed: counts.closed, [ALL]: counts.open + counts.closed };
  return SHOWN.map(({ id, label }) => ({ id, label: `${label} (${total[id]})` }));
}

/**
 * The list's filters as the address holds them (`?state=`, `?instrument=`, `?method=`, `?q=`):
 * the state to show (open by default), the instrument and method code when they name a real
 * one, and the find text.
 */
export function useRunFilters() {
  const [stateParam, setState] = useSearchParam("state");
  const [instrumentParam, setInstrument] = useSearchParam("instrument");
  const [methodParam, setMethod] = useSearchParam("method");
  const clear = useClearSearchParams("instrument", "method");
  const [search, setSearch] = useFindParam();
  const instruments = useCommandQuery<InstrumentReadinessView[]>(LIST_INSTRUMENT_READINESS);
  const methods = useCommandQuery<MethodView[]>(LIST_METHODS);
  const instrumentId = instruments.data?.find(
    (instrument) => instrument.instrumentId === instrumentParam,
  )?.instrumentId;
  const methodCode = methods.data?.find((method) => method.code === methodParam)?.code;
  return {
    shown: choiceOf(SHOWN, stateParam) ?? "open",
    setShown: (next: string | null) => setState(choiceOf(SHOWN, next) ?? "open"),
    instruments: instruments.data ?? [],
    instrumentId,
    setInstrument,
    methods: methods.data ?? [],
    methodCode,
    setMethod,
    clear,
    search,
    searched: optionalText(search),
    setSearch,
  };
}

export type RunFilters = ReturnType<typeof useRunFilters>;

/** Find, Show with its counts, Instrument and Method, and Clear filters while one is set. */
export function RunFilterControls({
  filters,
  counts,
}: {
  filters: RunFilters;
  counts: RunCounts | undefined;
}) {
  const { instrumentId, methodCode, setInstrument, setMethod, clear } = filters;
  return (
    <>
      <FindField
        label="Find runs by method, instrument, container label or accession number"
        placeholder="Method, instrument, label, accession"
        isWide
        value={filters.search}
        onChange={filters.setSearch}
      />
      <Select
        layout="inline"
        label="Show"
        name="state"
        options={shownOptions(counts)}
        value={filters.shown}
        onChange={filters.setShown}
      />
      <Select
        layout="inline"
        label="Instrument"
        name="instrument"
        options={[
          { id: ALL, label: "All instruments" },
          ...filters.instruments.map(({ instrumentId: id, name }) => ({ id, label: name })),
        ]}
        value={instrumentId ?? ALL}
        onChange={(next) => setInstrument(next === ALL ? null : next)}
      />
      <Select
        layout="inline"
        label="Method"
        name="method"
        options={[
          { id: ALL, label: "All methods" },
          ...filters.methods.map(({ code }) => ({ id: code, label: code })),
        ]}
        value={methodCode ?? ALL}
        onChange={(next) => setMethod(next === ALL ? null : next)}
      />
      {(instrumentId !== undefined || methodCode !== undefined) && (
        <Button variant="quiet" onPress={clear}>
          Clear filters
        </Button>
      )}
    </>
  );
}
