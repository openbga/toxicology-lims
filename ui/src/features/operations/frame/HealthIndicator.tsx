import {
  ArrowRight,
  CircleCheck,
  CircleX,
  HeartPulse,
  type LucideIcon,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";
import { Dialog, DialogTrigger, Popover } from "react-aria-components";
import { useNavigate } from "react-router";
import { Button } from "@/components/Button";
import { NameTip } from "@/components/NameTip";
import { RecentTime } from "@/components/RecentTime";
import { StatusBadge } from "@/components/StatusBadge";
import { IconWithDot } from "@/components/StatusDot";
import type { Tone } from "@/components/tones";
import type { HostHealthView } from "@/generated/HostHealthView";
import { useCommandQuery } from "@/lib/commands";
import { GET_HOST_HEALTH } from "../contract";
import { countByState, countUnknown } from "../health/stateFilter";
import { useRefreshHealth } from "../health/useRefreshHealth";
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
            {({ close }) => (
              <HealthPanel health={health} title={label} tone={tone} onClose={close} />
            )}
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
  tone,
  onClose,
}: {
  health: HealthQuery;
  title: string;
  tone: Tone | null;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { refresh, checkNow } = useRefreshHealth(true);
  // A failed read shows no state, never the last one that was read.
  const data = health.isSuccess ? health.data : undefined;
  const checks = data?.checks ?? [];
  const counts = countByState(checks);
  const unknown = countUnknown(checks);
  const alerts = checks.filter((check) => check.state === "alert");
  const lastChecked = checks
    .map((check) => check.observedAt)
    .sort()
    .at(-1);
  return (
    <>
      <div className={styles.healthHead}>
        <span className={styles.healthMark} data-tone={tone ?? "neutral"}>
          <HeartPulse aria-hidden="true" />
        </span>
        <div className={styles.healthHeading}>
          <h2 className={styles.healthTitle}>{title}</h2>
          {lastChecked && (
            <p className={styles.healthChecked}>
              Checked <RecentTime value={lastChecked} />
            </p>
          )}
        </div>
        {data && <OverallBadge counts={counts} />}
      </div>
      {data && (
        <div className={styles.healthTiles}>
          <CountTile
            count={counts.alert}
            label="Alerts"
            note="need action now"
            tone="danger"
            icon={CircleX}
          />
          <CountTile
            count={counts.warning}
            label="Warnings"
            note={unknown > 0 ? `incl. ${unknown} Unknown` : "need a look"}
            tone="warning"
            icon={TriangleAlert}
          />
          <CountTile count={counts.ok} label="OK" note="checks" tone="success" icon={CircleCheck} />
        </div>
      )}
      {alerts.length > 0 && (
        <>
          <h3 className={styles.healthSection}>Alerts</h3>
          <ul className={styles.healthAlerts}>
            {alerts.map((check) => (
              <li key={check.check}>
                <CircleX aria-hidden="true" className={styles.healthAlertIcon} />
                <strong>{check.label}</strong>
                <span>{check.summary}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className={styles.healthActions}>
        <Button
          variant="primary"
          onPress={() => {
            onClose();
            navigate("/operations/health");
          }}
        >
          <ArrowRight aria-hidden="true" />
          Open Host health
        </Button>
        <Button isPending={refresh.isPending} onPress={checkNow}>
          <RefreshCw aria-hidden="true" />
          Check now
        </Button>
      </div>
      {counts.warning > 0 && (
        <p className={styles.healthNote}>
          {counts.warning === 1
            ? "The warning is listed in Host health."
            : `The ${counts.warning} warnings are listed in Host health.`}
        </p>
      )}
    </>
  );
}

/** The overall state in words, as the count that decides it: alerts, else warnings, else OK. */
function OverallBadge({ counts }: { counts: ReturnType<typeof countByState> }) {
  if (counts.alert > 0) {
    return (
      <StatusBadge tone="danger">{`${counts.alert} ${counts.alert === 1 ? "alert" : "alerts"}`}</StatusBadge>
    );
  }
  if (counts.warning > 0) {
    return (
      <StatusBadge tone="warning">
        {`${counts.warning} ${counts.warning === 1 ? "warning" : "warnings"}`}
      </StatusBadge>
    );
  }
  return <StatusBadge tone="success">All OK</StatusBadge>;
}

/** A count in its state's tone with what it means; a zero is gray, so the eye goes to the rest. */
function CountTile({
  count,
  label,
  note,
  tone,
  icon: Icon,
}: {
  count: number;
  label: string;
  note: string;
  tone: Tone;
  icon: LucideIcon;
}) {
  return (
    <div className={styles.healthTile} data-tone={count === 0 ? "neutral" : tone}>
      <span className={styles.healthTileLabel}>
        <Icon aria-hidden="true" />
        {label}
      </span>
      <strong className={styles.healthTileCount}>{count}</strong>
      <span className={styles.healthTileNote}>{note}</span>
    </div>
  );
}
