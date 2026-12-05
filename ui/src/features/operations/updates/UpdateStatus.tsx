import { RefreshCw } from "lucide-react";
import { useContext, useId } from "react";
import { Button } from "@/components/Button";
import { Timestamp } from "@/components/Timestamp";
import { type Tone, toneIcons } from "@/components/tones";
import type { InstalledVersionView } from "@/generated/InstalledVersionView";
import type { UpdateFeedView } from "@/generated/UpdateFeedView";
import { formatRecentTime, LabTimeZoneContext, zoneName } from "@/lib/format";
import { Person } from "../Person";
import styles from "./AvailableUpdates.module.css";

interface UpdateStatusProps {
  /** Unknown only when neither feed could be read. */
  running?: string;
  /** The running version's record, for when it was accepted for clinical use; unknown until read. */
  installed?: InstalledVersionView | undefined;
  /** The feeds that were read; a feed that could not be read is left out. */
  feeds: UpdateFeedView[];
  failed: boolean;
  refresh: { dataUpdatedAt: number; isFetching: boolean; refetch: () => unknown };
}

/**
 * The answer first: whether a newer version is published for this app, the installed version,
 * when it was accepted for clinical use, when the app last asked, and Check now (ADR 0020). Color is paired with an icon and words, never
 * alone.
 */
export function UpdateStatus({ running, installed, feeds, failed, refresh }: UpdateStatusProps) {
  const id = useId();
  const zone = useContext(LabTimeZoneContext);
  const newer = feeds.flatMap((feed) => feed.builds.filter((build) => build.newer));
  const status: { tone: Tone; title: string } =
    newer.length > 0
      ? { tone: "info", title: "An update is available" }
      : failed
        ? { tone: "warning", title: "Updates could not be checked" }
        : { tone: "success", title: "This app is up to date" };
  const Icon = toneIcons[status.tone];
  return (
    <section aria-labelledby={id} className={styles.status} data-tone={status.tone}>
      <Icon aria-hidden="true" className={styles.statusIcon} />
      <div className={styles.statusText}>
        <h2 id={id} className={styles.statusTitle}>
          {status.title}
        </h2>
        {running && (
          <p>
            Installed version: <strong>{running}</strong>
            {installed && <Acceptance version={installed} />}
          </p>
        )}
        {refresh.dataUpdatedAt > 0 && (
          <p className={styles.meta}>
            Last checked for updates{" "}
            {formatRecentTime(new Date(refresh.dataUpdatedAt).toISOString(), zone, new Date())}{" "}
            {zoneName(new Date(), zone)}
          </p>
        )}
      </div>
      <Button isPending={refresh.isFetching} onPress={() => void refresh.refetch()}>
        <RefreshCw aria-hidden="true" />
        Check now
      </Button>
    </section>
  );
}

/** When the running version was accepted for clinical use and by whom, or that it was not. */
function Acceptance({ version }: { version: InstalledVersionView }) {
  const { acceptance } = version;
  if (!acceptance) return " · not yet accepted for clinical use";
  return (
    <>
      {" · accepted for clinical use "}
      <Timestamp short value={acceptance.at} /> by{" "}
      <Person id={acceptance.by} display={acceptance.byDisplay} />
    </>
  );
}
