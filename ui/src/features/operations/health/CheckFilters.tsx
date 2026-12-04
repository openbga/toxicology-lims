import { Button } from "@/components/Button";
import { Select } from "@/components/Select";
import { Toolbar } from "@/components/Toolbar";
import type { HealthCheckView } from "@/generated/HealthCheckView";
import { choiceOf } from "@/lib/choices";
import { countByState, countUnknown, STATE_FILTERS, type StateFilter } from "./stateFilter";

/** The option for "no filter". */
const ALL = "all";

interface CheckFiltersProps {
  checks: readonly HealthCheckView[];
  filter: StateFilter | null;
  onApply: (filter: StateFilter | null) => void;
}

const unknownHint = (unknown: number) =>
  `Includes ${unknown} ${unknown === 1 ? "check" : "checks"} that could not be read (Unknown); ${unknown === 1 ? "it counts" : "they count"} as a warning so ${unknown === 1 ? "it is" : "they are"} never shown as fine.`;

/**
 * The State filter and the count of checks in each state ("6 Alert, 2 Warning, 5 OK"). Warning
 * adds "(1 Unknown)" when an Unknown check is counted in it, with a hint saying why. Pressing a
 * count applies the same filter as choosing it; All shows every check again.
 */
export function CheckFilters({ checks, filter, onApply }: CheckFiltersProps) {
  const counts = countByState(checks);
  const unknown = countUnknown(checks);
  return (
    <Toolbar
      variant="collection"
      align="end"
      actions={STATE_FILTERS.map(({ id, label }) => (
        <span key={id} title={id === "warning" && unknown > 0 ? unknownHint(unknown) : undefined}>
          <Button variant="quiet" isDisabled={counts[id] === 0} onPress={() => onApply(id)}>
            {`${counts[id]} ${label}${id === "warning" && unknown > 0 ? ` (${unknown} Unknown)` : ""}`}
          </Button>
        </span>
      ))}
    >
      <Select
        label="State"
        name="state"
        options={[{ id: ALL, label: "All" }, ...STATE_FILTERS]}
        value={filter ?? ALL}
        onChange={(next) => onApply(choiceOf(STATE_FILTERS, next))}
      />
    </Toolbar>
  );
}
