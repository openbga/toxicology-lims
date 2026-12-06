import { CircleX, HeartPulse } from "lucide-react";
import { Dialog, DialogTrigger, Popover } from "react-aria-components";
import { Link } from "react-router";
import { Button } from "@/components/Button";
import { NameTip } from "@/components/NameTip";
import { RecentTime } from "@/components/RecentTime";
import { StatusBadge } from "@/components/StatusBadge";
import { IconWithDot } from "@/components/StatusDot";
import type { Tone } from "@/components/tones";
import type { HostHealthView } from "@/generated/HostHealthView";
import { useCommandQuery } from "@/lib/commands";
import { GET_HOST_HEALTH } from "../contract";
import { countByState } from "../health/stateFilter";
import { healthState } from "../labels";
import styles from "./frame.module.css";

/** How often the frame asks for the health state again; the engine evaluates every 5 minutes. */
export const FRAME_POLL_MS = 60_000;

type HealthQuery = ReturnType<typeof useCommandQuery<HostHealthView>>;

/**
 * The host's overall health in the top bar as a heart with a colored dot, as the engine
 * evaluated it (REQ-OPS-008; ticket #5051). Pressing it opens a panel with the state, how many
 * checks are in each state and, when there are alerts, each alert with its summary, and one
 * link to the health screen. A failed read says "unavailable", never a stale state, and no dot
 * shows while the first check is not finished.
 */
export function HealthIndicator() {
  const health = useCommandQuery<HostHealthView>(GET_HOST_HEALTH, undefined, {
    refetchInterval: FRAME_POLL_MS,
  });
  const { label, tone } = describe(health);
  return (
    <NameTip text="Health">
      <DialogTrigger>
        <Button variant="quiet" aria-label={label}>
          <IconWithDot icon={HeartPulse} tone={tone} />
        </Button>
        <Popover placement="bottom end" className={styles.healthPopover}>
          <Dialog aria-label="Health" className={styles.healthPanel}>
            {({ close }) => <HealthPanel health={health} title={label} onClose={close} />}
          </Dialog>
        </Popover>
      </DialogTrigger>
    </NameTip>
  );
}

function describe(health: HealthQuery): { label: string; tone: Tone | null } {
  if (health.isPending) return { label: "Health: checking", tone: null };
  if (health.isError) return { label: "Health: unavailable", tone: null };
  const state = healthState(health.data.overall);
  return { label: `Health: ${state.label}`, tone: state.tone };
}

function HealthPanel({
  health,
  title,
  onClose,
}: {
  health: HealthQuery;
  title: string;
  onClose: () => void;
}) {
  // A failed read shows no state, never the last one that was read.
  const data = health.isSuccess ? health.data : undefined;
  const checks = data?.checks ?? [];
  const counts = countByState(checks);
  const alerts = checks.filter((check) => check.state === "alert");
  const lastChecked = checks
    .map((check) => check.observedAt)
    .sort()
    .at(-1);
  return (
    <>
      <h2 className={styles.healthTitle}>{title}</h2>
      {data && (
        <p className={styles.healthCounts}>
          <CountBadge count={counts.alert} one="Alert" many="Alerts" tone="danger" />
          <CountBadge count={counts.warning} one="Warning" many="Warnings" tone="warning" />
          <CountBadge count={counts.ok} one="OK" many="OK" tone="success" />
        </p>
      )}
      {alerts.length > 0 && (
        <ul className={styles.healthAlerts}>
          {alerts.map((check) => (
            <li key={check.check}>
              <CircleX aria-hidden="true" className={styles.healthAlertIcon} />
              <strong>{check.label}</strong>
              <span>{check.summary}</span>
            </li>
          ))}
        </ul>
      )}
      {data?.overall === "ok" && lastChecked && (
        <p className={styles.healthChecked}>
          Last checked <RecentTime value={lastChecked} />
        </p>
      )}
      <Link to="/operations/health" className={styles.healthLink} onClick={onClose}>
        Open Host health
      </Link>
    </>
  );
}

/** A count in its state's tone; a zero is gray, so the eye goes to what is not zero. */
function CountBadge({
  count,
  one,
  many,
  tone,
}: {
  count: number;
  one: string;
  many: string;
  tone: Tone;
}) {
  return (
    <StatusBadge tone={count === 0 ? "neutral" : tone} variant="tint">
      {`${count} ${count === 1 ? one : many}`}
    </StatusBadge>
  );
}
