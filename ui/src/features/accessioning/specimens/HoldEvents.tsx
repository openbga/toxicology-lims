import { Link } from "react-router";
import { StatusBadge } from "@/components/StatusBadge";
import { Timestamp } from "@/components/Timestamp";
import type { MaterialHistoryEntry } from "@/generated/MaterialHistoryEntry";
import { labelOf } from "@/lib/choices";
import { usePersonText } from "@/lib/person";
import { HOLD_KINDS, withoutFullStop } from "./labels";

/**
 * The hold stream, one line for each placement and each release, oldest first, as
 * `[Excursion] hold placed – time – person – reason.`; an excursion hold links to its excursion.
 */
export function HoldEvents({ entries }: { entries: MaterialHistoryEntry[] }) {
  const person = usePersonText();
  return (
    <ul>
      {entries.map((entry) => (
        <li key={entry.id}>
          {entry.holdKind && (
            <>
              <StatusBadge tone="neutral">{labelOf(HOLD_KINDS, entry.holdKind)}</StatusBadge>{" "}
            </>
          )}
          {entry.kind === "hold_released" ? "hold released" : "hold placed"} –{" "}
          <Timestamp value={entry.recordedAt} short /> – {person(entry.actor, entry.actorDisplay)}
          {entry.reason && ` – ${withoutFullStop(entry.reason)}.`}
          {entry.excursionId && (
            <>
              {" "}
              <Link to={`/specimens/storage?excursionId=${entry.excursionId}`}>View excursion</Link>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
