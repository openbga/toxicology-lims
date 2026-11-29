import type { DataGridColumn } from "@/components/DataGrid";
import { StatusBadge } from "@/components/StatusBadge";
import { Timestamp } from "@/components/Timestamp";
import type { Tone } from "@/components/tones";
import type { AuditEventView } from "@/generated/AuditEventView";
import styles from "./audit.module.css";
import { streamLabel } from "./streams";

const OUTCOMES: Record<AuditEventView["outcome"], { tone: Tone; label: string }> = {
  succeeded: { tone: "success", label: "Succeeded" },
  denied: { tone: "warning", label: "Denied" },
  failed: { tone: "danger", label: "Failed" },
};

const PRINCIPAL_KINDS: Record<AuditEventView["principalKind"], string> = {
  user: "User",
  instrument: "Instrument",
  partner: "Partner",
  system: "System",
};

/** Shown for a field the event does not have. */
export const NONE = "—";

/** Who acted: the engine's display name with the kind of principal, or the kind and ID. */
export function principalText(event: AuditEventView): string {
  const kind = PRINCIPAL_KINDS[event.principalKind];
  return event.principalDisplay
    ? `${event.principalDisplay} (${kind.toLowerCase()})`
    : `${kind} ${event.principalId}`;
}

/** What was done, in the engine's words; an action without them shows as recorded. */
export function actionText(event: AuditEventView): string {
  const action = event.actionLabel ?? event.action;
  return event.resultLabel ? `${action}: ${event.resultLabel}` : action;
}

/**
 * The record the event is about: its type and its human identifier, in the engine's words
 * where it has them, otherwise as recorded.
 */
export function recordText(event: AuditEventView): string {
  if (event.recordType === null) return NONE;
  const type = event.recordTypeLabel ?? event.recordType;
  const id = event.recordLabel ?? event.recordId;
  return id === null ? type : `${type} ${id}`;
}

type Outcome = Pick<AuditEventView, "outcome" | "resultLabel" | "resultFailed">;

/**
 * Every outcome badge has the same width, so a column of them lines up. A label outcome event
 * succeeded in recording what the printer answered, so its badge shows that answer, not
 * "Succeeded" (the action says it in full); the recorded outcome stays in the event panel.
 */
export function OutcomeBadge({ event }: { event: Outcome }) {
  // The engine sends `null` for an event with no recorded result, so test for a value.
  const badge = !event.resultLabel
    ? OUTCOMES[event.outcome]
    : event.resultFailed
      ? { tone: "danger" as const, label: "Failed" }
      : { tone: "neutral" as const, label: "Handed off" };
  return (
    <span className={styles.outcome}>
      <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
    </span>
  );
}

export const AUDIT_COLUMNS: readonly DataGridColumn<AuditEventView>[] = [
  {
    id: "seq",
    header: "Seq.",
    cell: (event) => event.seq,
    sortValue: (event) => event.seq,
    align: "end",
    width: 90,
    identifier: true,
  },
  {
    id: "stream",
    header: "Stream",
    cell: (event) => streamLabel(event.stream),
    sortValue: (event) => event.stream,
    width: 110,
  },
  {
    id: "occurredAt",
    header: "Occurred",
    cell: (event) => <Timestamp value={event.occurredAt} seconds />,
    sortValue: (event) => event.occurredAt,
    width: 200,
  },
  { id: "principal", header: "By", cell: principalText, sortValue: principalText },
  {
    id: "action",
    header: "Action",
    cell: actionText,
    sortValue: actionText,
    wrap: true,
  },
  {
    id: "outcome",
    header: "Outcome",
    cell: (event) => <OutcomeBadge event={event} />,
    sortValue: (event) => event.resultLabel ?? event.outcome,
    width: 130,
  },
  { id: "record", header: "Record", cell: recordText, sortValue: recordText },
  {
    id: "reason",
    header: "Reason",
    // Clamped to two lines, so one long reason does not make one row fill the grid.
    cell: (event) =>
      event.reason === null ? (
        NONE
      ) : (
        <span className={styles.reason} title={event.reason}>
          {event.reason}
        </span>
      ),
    wrap: true,
  },
];
