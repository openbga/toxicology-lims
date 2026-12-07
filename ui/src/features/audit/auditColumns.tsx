import { Link } from "react-router";
import type { DataGridColumn } from "@/components/DataGrid";
import { StatusBadge } from "@/components/StatusBadge";
import { Timestamp } from "@/components/Timestamp";
import type { Tone } from "@/components/tones";
import type { AuditEventView } from "@/generated/AuditEventView";
import { LABEL_OUTCOMES } from "../accessioning/specimens/labels";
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
  // An excursion's label starts with where it was: "Excursion · Fridge 1 (2–8 °C) · …".
  const joiner = event.recordType === "excursion" && event.recordLabel ? " · " : " ";
  return id === null ? type : `${type}${joiner}${id}`;
}

/** The UTC instant an excursion's label carries for its start. */
const LABEL_INSTANT = /\d{4}-\d{2}-\d{2}T[\d:.]+Z/;

/** The Record text with an excursion's start in the laboratory's zone, as a short time. */
function RecordText({ event }: { event: AuditEventView }) {
  const text = recordText(event);
  const instant = event.recordType === "excursion" ? LABEL_INSTANT.exec(text) : null;
  if (!instant) return text;
  const [at] = instant;
  return (
    <>
      {text.slice(0, instant.index)}
      <Timestamp value={at} short />
      {text.slice(instant.index + at.length)}
    </>
  );
}

/** The Record cell: an excursion's text links to the excursion on Storage excursions. */
function RecordCell({ event }: { event: AuditEventView }) {
  const text = <RecordText event={event} />;
  if (event.recordType !== "excursion" || event.recordId === null) return text;
  return <Link to={`/specimens/storage?excursionId=${event.recordId}`}>{text}</Link>;
}

type Outcome = Pick<AuditEventView, "outcome" | "resultLabel" | "resultFailed">;

/**
 * The outcome badge. A label outcome event succeeded in recording what the printer answered,
 * so its badge shows that answer, not "Succeeded" (the action says it in full); the recorded outcome stays in the event panel.
 */
export function OutcomeBadge({ event }: { event: Outcome }) {
  // The engine sends `null` for an event with no recorded result, so test for a value.
  const badge = !event.resultLabel
    ? OUTCOMES[event.outcome]
    : LABEL_OUTCOMES[event.resultFailed ? "failed" : "handed_off"];
  return <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>;
}

export const AUDIT_COLUMNS: readonly DataGridColumn<AuditEventView>[] = [
  {
    id: "seq",
    header: "Seq.",
    cell: (event) => event.seq,
    sortValue: (event) => event.seq,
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
    cell: (event) => <Timestamp short value={event.occurredAt} />,
    zoned: true,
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
  {
    id: "record",
    header: "Record",
    cell: (event) => <RecordCell event={event} />,
    sortValue: recordText,
  },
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
