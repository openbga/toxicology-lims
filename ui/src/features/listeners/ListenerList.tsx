import {
  Activity,
  ArrowDownToLine,
  FileInput,
  type LucideIcon,
  Plug,
  PowerOff,
  Radio,
  TriangleAlert,
} from "lucide-react";
import type { ReactNode } from "react";
import { Alert } from "@/components/Alert";
import { RecentTime } from "@/components/RecentTime";
import { StatusBadge } from "@/components/StatusBadge";
import type { ChangeStamp } from "@/generated/ChangeStamp";
import type { ListenerRestartView } from "@/generated/ListenerRestartView";
import type { ListenerState } from "@/generated/ListenerState";
import type { ListenerStatusView } from "@/generated/ListenerStatusView";
import { useCommandQuery } from "@/lib/commands";
import { LISTENER_STATES, listenerCounts, listenerDetailText } from "@/lib/listenerDetail";
import { usePersonText } from "@/lib/person";
import styles from "./listeners.module.css";

/** How often the state is asked for again while it is on screen. */
const POLL_INTERVAL_MS = 10_000;

export type ListenersQuery = ReturnType<typeof useCommandQuery<ListenerStatusView[]>>;

export function useListeners(): ListenersQuery {
  return useCommandQuery<ListenerStatusView[]>("list_listener_status", undefined, {
    refetchInterval: POLL_INTERVAL_MS,
  });
}

/** What a row shows besides the state, for people who manage analyzers (ticket #4746). */
export interface RowControls {
  /** The analyzer's name, as a link to its settings. */
  nameOf: (listener: ListenerStatusView) => ReactNode;
  /** Its Enable or Disable button. */
  actionOf: (listener: ListenerStatusView) => ReactNode;
  /** Who disabled it and when, when recorded. */
  disabledOf: (listener: ListenerStatusView) => ChangeStamp | undefined;
}

/**
 * The window's heading: a mark and the title, the analyzers counted by state, and the overall
 * state in words, as the Health panel's heading does. Nothing is counted while the state is not
 * known; a failed read never shows the last counts.
 */
export function ListenersHeader({ listeners }: { listeners: ListenersQuery }) {
  const all = listeners.isSuccess ? listeners.data : [];
  const failed = all.filter((listener) => listener.state === "error").length;
  const tone = failed > 0 ? "danger" : all.length > 0 ? "success" : "neutral";
  return (
    <div className={styles.panelHead}>
      <span className={styles.mark} data-tone={tone}>
        <Activity aria-hidden="true" />
      </span>
      <div className={styles.panelHeading}>
        <h2 className={styles.panelTitle}>Analyzer listeners</h2>
        {all.length > 0 && <p className={styles.counts}>{listenerCounts(all).join(" · ")}</p>}
      </div>
      {all.length > 0 && (
        <StatusBadge tone={tone}>{failed > 0 ? `${failed} in error` : "All working"}</StatusBadge>
      )}
    </div>
  );
}

/**
 * After the first start of a new version: how many listeners the app started again, and each
 * enabled one that did not start, with the reason (ADR 0020).
 */
export function RestartSummary() {
  const restart = useCommandQuery<ListenerRestartView | null>("get_listener_restart");
  const summary = restart.data;
  if (!summary || (summary.listening === 0 && summary.failed.length === 0)) return null;
  const listening = `${summary.listening} ${summary.listening === 1 ? "analyzer" : "analyzers"} listening again`;
  if (summary.failed.length === 0) {
    return (
      <Alert tone="success" title="Updated">
        {listening}.
      </Alert>
    );
  }
  return (
    <Alert tone="warning" title="Updated; some analyzers did not start listening">
      {listening}. These did not start:
      <ul>
        {summary.failed.map((listener) => (
          <li key={listener.instrumentId}>
            {listener.instrumentName}: {listenerDetailText(listener) ?? "No reason was reported."}
          </li>
        ))}
      </ul>
      Check them in Laboratory setup › Instruments.
    </Alert>
  );
}

export function ListenerList({
  listeners,
  controls,
}: {
  listeners: ListenersQuery;
  controls?: RowControls;
}) {
  if (listeners.isPending) return <StatusBadge tone="neutral">Checking</StatusBadge>;
  // Stale states are not shown as current: a failed refresh shows "unavailable".
  if (listeners.isError) return <StatusBadge tone="neutral">Status unavailable</StatusBadge>;
  if (listeners.data.length === 0) return <span>No instruments configured</span>;
  return (
    <ul className={styles.stacked}>
      {listeners.data.map((listener) => (
        <ListenerRow key={listener.instrumentId} listener={listener} controls={controls} />
      ))}
    </ul>
  );
}

/** The mark of each state: what the analyzer is doing, in the tone of its badge. */
const STATE_ICONS: Record<ListenerState, LucideIcon> = {
  connected: Plug,
  receiving: ArrowDownToLine,
  listening: Radio,
  manual_only: FileInput,
  disabled: PowerOff,
  error: TriangleAlert,
};

/**
 * One analyzer in the window: the mark of its state; its name on the first line and, below it,
 * why and when in the muted small text; then its state as a badge and its Enable or Disable
 * button at the right (ticket #4746).
 */
function ListenerRow({
  listener,
  controls,
}: {
  listener: ListenerStatusView;
  controls?: RowControls;
}) {
  const state = LISTENER_STATES[listener.state];
  const detail = listenerDetailText(listener);
  const Icon = STATE_ICONS[listener.state];
  return (
    <li className={styles.row}>
      <span className={styles.mark} data-tone={state.tone}>
        <Icon aria-hidden="true" />
      </span>
      <span className={styles.name}>
        {controls ? controls.nameOf(listener) : listener.instrumentName}
      </span>
      <span className={styles.meta} data-error={listener.state === "error" || undefined}>
        {detail && <span>{detail}</span>}
        <WhenText listener={listener} disabled={controls?.disabledOf(listener)} />
      </span>
      <span className={styles.state}>
        <StatusBadge tone={state.tone}>{state.label}</StatusBadge>
      </span>
      {controls && <span className={styles.action}>{controls.actionOf(listener)}</span>}
    </li>
  );
}

/**
 * When, after the state: since when an analyzer in error has been failing, when and by whom a
 * disabled one was turned off, otherwise its last activity (ticket #5051). Who disabled it is
 * configuration, shown to people who manage analyzers; a disabled analyzer without that record,
 * turned off before it was kept or seen by someone else, says nothing more.
 */
function WhenText({
  listener,
  disabled,
}: {
  listener: ListenerStatusView;
  disabled: ChangeStamp | undefined;
}) {
  const personText = usePersonText();
  if (listener.state === "error" && listener.lastErrorAt) {
    return (
      <span>
        since <RecentTime value={listener.lastErrorAt} />
      </span>
    );
  }
  if (listener.state === "disabled") {
    if (!disabled) return null;
    return (
      <span>
        Disabled <RecentTime value={disabled.at} /> by {personText(disabled.by, disabled.byDisplay)}
      </span>
    );
  }
  if (!listener.lastActivityAt) return null;
  return (
    <span>
      Last activity <RecentTime value={listener.lastActivityAt} />
    </span>
  );
}
