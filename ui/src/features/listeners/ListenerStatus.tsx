import { Activity, ChevronDown, ChevronRight } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/Button";
import { NameTip } from "@/components/NameTip";
import { StatusBadge } from "@/components/StatusBadge";
import { StatusDot } from "@/components/StatusDot";
import type { Tone } from "@/components/tones";
import type { ListenerState } from "@/generated/ListenerState";
import { LISTENER_STATES } from "@/lib/listenerDetail";
import { type ListenersQuery, RestartSummary, useListeners } from "./ListenerList";
import { ListenersPopover } from "./ListenersDialog";
import { ListenerTable } from "./ListenerTable";
import styles from "./listeners.module.css";

/** The order states are counted in the summaries: the ones needing attention first. */
const SUMMARY_ORDER: readonly ListenerState[] = [
  "error",
  "receiving",
  "connected",
  "listening",
  "manual_only",
  "disabled",
];

/**
 * The analyzers on the sign-in and lock screens, as a card under the form (REQ-OPS-013,
 * ticket #4885): one line counting them by state, which opens one row per analyzer with its
 * state and last activity. The card starts closed on every start (ticket #4951); the engine
 * keeps listening whoever is signed in.
 */
export function ListenerStatus({ initiallyOpen = false }: { initiallyOpen?: boolean }) {
  const listeners = useListeners();
  const [isOpen, setOpen] = useState(initiallyOpen);
  const listId = useId();
  const { tone, text } = summarize(listeners);
  const all = listeners.isSuccess ? listeners.data : [];
  const summary = <StatusBadge tone={tone}>{text}</StatusBadge>;
  const toggle = () => setOpen(!isOpen);
  const Chevron = isOpen ? ChevronDown : ChevronRight;
  return (
    <section aria-label="Analyzers" className={styles.card}>
      <RestartSummary />
      {all.length === 0 ? (
        <span className={styles.summary}>{summary}</span>
      ) : (
        <>
          <Button
            variant="quiet"
            aria-expanded={isOpen}
            aria-controls={isOpen ? listId : undefined}
            onPress={toggle}
          >
            <span className={styles.summary}>
              <span className={styles.title}>
                <span className={styles.heading}>Analyzers</span>
                {summary}
              </span>
              <Chevron aria-hidden="true" className={styles.chevron} />
            </span>
          </Button>
          <p className={styles.note}>Results are received while nobody is signed in.</p>
        </>
      )}
      {isOpen && all.length > 0 && <ListenerTable id={listId} listeners={all} />}
    </section>
  );
}

/**
 * The analyzers in the top bar as a short chip with a colored dot, for example "6 analyzers"
 * (REQ-OPS-013; ticket #5051). The dot is green while every analyzer works or waits (a
 * listening, manual-only or disabled one is normal) and red when one is in error; none shows
 * while the state is not known. Pointing at it shows the full count by state, which also
 * describes it to screen readers (the chip's name is its visible text). Pressing it shows every listener's state, why and since when, and last activity, after
 * an update with the restart summary; people who manage analyzers enable and disable them
 * there (ticket #4746).
 */
export function ListenerSummary() {
  const listeners = useListeners();
  const { text } = summarize(listeners);
  const { label, dot } = chipOf(listeners);
  return (
    <NameTip text={text}>
      <ListenersPopover listeners={listeners}>
        <Button variant="quiet">
          <Activity aria-hidden="true" />
          {label}
          {dot && <StatusDot tone={dot} />}
        </Button>
      </ListenersPopover>
    </NameTip>
  );
}

/** The chip's short text and the tone of its dot, none while the state is not known. */
function chipOf(listeners: ListenersQuery): { label: string; dot: Tone | null } {
  if (!listeners.isSuccess) return { label: "Analyzers", dot: null };
  const all = listeners.data;
  if (all.length === 0) return { label: "No analyzers", dot: null };
  const failed = all.some((listener) => listener.state === "error");
  return {
    label: `${all.length} ${all.length === 1 ? "analyzer" : "analyzers"}`,
    dot: failed ? "danger" : "success",
  };
}

function summarize(listeners: ListenersQuery): { tone: Tone; text: string } {
  if (listeners.isPending) return { tone: "neutral", text: "Analyzers: checking" };
  if (listeners.isError) return { tone: "neutral", text: "Analyzers: status unavailable" };
  const all = listeners.data;
  if (all.length === 0) return { tone: "neutral", text: "No instruments configured" };
  const counts = SUMMARY_ORDER.flatMap((state) => {
    const count = all.filter((listener) => listener.state === state).length;
    return count === 0 ? [] : [`${count} ${LISTENER_STATES[state].label.toLowerCase()}`];
  });
  return {
    tone: summaryTone(new Set(all.map((listener) => listener.state))),
    text: `${all.length} ${all.length === 1 ? "analyzer" : "analyzers"}: ${counts.join(", ")}`,
  };
}

/** The tone of the state counted first: an error, then a working, then a waiting listener. */
function summaryTone(states: Set<ListenerState>): Tone {
  const first = SUMMARY_ORDER.find((state) => states.has(state));
  return first === undefined ? "neutral" : LISTENER_STATES[first].tone;
}
