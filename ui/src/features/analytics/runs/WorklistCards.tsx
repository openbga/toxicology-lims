import { ArrowRight, Clock, FlaskConical } from "lucide-react";
import { useContext } from "react";
import { Button } from "@/components/Button";
import { Section } from "@/components/Section";
import { StatusBadge } from "@/components/StatusBadge";
import type { WorklistMethod } from "@/generated/WorklistMethod";
import type { WorklistVersion } from "@/generated/WorklistVersion";
import { formatShortReceived, LabTimeZoneContext } from "@/lib/format";
import styles from "./worklist.module.css";

/** The version new orders use: the one whose effective period is open, else the newest. */
export function versionInEffect(method: WorklistMethod): WorklistVersion {
  const current = method.versions.find((version) => version.current);
  return current ?? (method.versions[method.versions.length - 1] as WorklistVersion);
}

interface CardsProps {
  methods: readonly WorklistMethod[];
  onOpen: (method: WorklistMethod) => void;
  onCreateRun: (method: WorklistMethod) => void;
}

/** One card per method, in the engine's order: most containers waiting first. */
export function WorklistCards({ methods, onOpen, onCreateRun }: CardsProps) {
  return (
    <ul aria-label="Methods" className={styles.cards}>
      {methods.map((method) => (
        <li key={method.methodId}>
          <MethodCard
            method={method}
            onOpen={() => onOpen(method)}
            onCreateRun={() => onCreateRun(method)}
          />
        </li>
      ))}
    </ul>
  );
}

/**
 * A method with its version in effect, how many accepted containers wait and the oldest
 * receipt. A method with nothing waiting stays visible, muted and without buttons.
 */
function MethodCard({
  method,
  onOpen,
  onCreateRun,
}: {
  method: WorklistMethod;
  onOpen: () => void;
  onCreateRun: () => void;
}) {
  const zone = useContext(LabTimeZoneContext);
  const idle = method.waiting === 0;
  const waitingVersions = method.versions.filter((version) => version.waiting > 0).length;
  return (
    <div
      className={styles.card}
      data-idle={idle || undefined}
      data-last-used={method.lastUsed || undefined}
    >
      <Section
        title={
          <span className={styles.name}>
            <FlaskConical aria-hidden="true" className={styles.titleIcon} />
            {method.name}
          </span>
        }
        description={
          <span className={styles.version}>
            Version {versionInEffect(method).version} in effect
          </span>
        }
        actions={method.lastUsed && <StatusBadge tone="info">Last used</StatusBadge>}
      >
        <p className={styles.count}>
          <span className={styles.number}>{method.waiting}</span>
          <span className={styles.label}>containers waiting</span>
        </p>
        {waitingVersions > 1 && (
          <p className={styles.version}>Waiting under {waitingVersions} approved versions</p>
        )}
        {method.oldestReceivedAt === null ? (
          <p className={styles.version}>Nothing to run</p>
        ) : (
          <p className={styles.oldest}>
            <Clock aria-hidden="true" className={styles.icon} />
            Oldest received {formatShortReceived(method.oldestReceivedAt, zone, new Date())}
          </p>
        )}
        {!idle && (
          <div className={styles.buttons}>
            <Button variant="primary" onPress={onOpen}>
              Open worklist
              <ArrowRight aria-hidden="true" className={styles.icon} />
            </Button>
            <Button onPress={onCreateRun}>Create run</Button>
          </div>
        )}
      </Section>
    </div>
  );
}
