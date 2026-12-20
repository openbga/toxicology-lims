import { Link } from "react-router";
import { Section } from "@/components/Section";
import { StatusBadge } from "@/components/StatusBadge";
import { useListeners } from "@/features/listeners/ListenerList";
import { LISTENER_STATES } from "@/lib/listenerDetail";
import styles from "./today.module.css";

/** Every analyzer with its state, as the top bar's panel lists them, and whether all work. */
export function AnalyzersCard() {
  const listeners = useListeners();
  const all = listeners.isSuccess ? listeners.data : [];
  const failed = all.filter((listener) => listener.state === "error").length;
  return (
    <Section
      title={
        <span className={styles.titleLine}>
          Analyzers
          {all.length > 0 && (
            <StatusBadge tone={failed > 0 ? "danger" : "success"}>
              {failed > 0 ? `${failed} in error` : "All working"}
            </StatusBadge>
          )}
        </span>
      }
      actions={<Link to="/bench/setup/instruments">Listeners</Link>}
    >
      {listeners.isError ? (
        <p className={styles.muted}>The analyzers' status could not be read.</p>
      ) : all.length === 0 ? (
        <p className={styles.muted}>{listeners.isPending ? "Checking…" : "No analyzers set up."}</p>
      ) : (
        <ul className={styles.rows}>
          {all.map((listener) => {
            const state = LISTENER_STATES[listener.state];
            return (
              <li key={listener.instrumentId} className={styles.row}>
                <span>{listener.instrumentName}</span>
                <StatusBadge tone={state.tone}>{state.label}</StatusBadge>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
