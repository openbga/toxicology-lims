import { useCallback } from "react";
import type { InstrumentReadinessView } from "@/generated/InstrumentReadinessView";
import { useCommandQuery } from "@/lib/commands";
import { LIST_INSTRUMENT_READINESS } from "../contract";

/** An instrument's name by id, or the id itself until the instruments load. */
export function useInstrumentName(): (id: string) => string {
  const instruments = useCommandQuery<InstrumentReadinessView[]>(LIST_INSTRUMENT_READINESS);
  return useCallback(
    (id) => instruments.data?.find((instrument) => instrument.instrumentId === id)?.name ?? id,
    [instruments.data],
  );
}
