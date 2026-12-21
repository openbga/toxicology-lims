import { useContext, useState } from "react";
import { ToggleButton, ToggleButtonGroup } from "react-aria-components";
import { Section } from "@/components/Section";
import { StatusBadge } from "@/components/StatusBadge";
import type { ListReportTurnaroundsInput } from "@/generated/ListReportTurnaroundsInput";
import type { ReportTurnaroundView } from "@/generated/ReportTurnaroundView";
import { useCommandQuery } from "@/lib/commands";
import { LabTimeZoneContext } from "@/lib/format";
import { TurnaroundChart } from "./TurnaroundChart";
import styles from "./today.module.css";
import {
  buildTurnaround,
  change,
  formatDuration,
  PERIODS,
  type Period,
  type Turnaround,
} from "./turnaround";

const LIST_REPORT_TURNAROUNDS = "list_report_turnarounds";

/** How long reports took from receipt of the specimen to their first release, per day. */
export function TurnaroundCard() {
  const [period, setPeriod] = useState<Period>(14);
  const zone = useContext(LabTimeZoneContext);
  const input: ListReportTurnaroundsInput = { days: period * 2 };
  const read = useCommandQuery<ReportTurnaroundView[]>(LIST_REPORT_TURNAROUNDS, { input });
  const result = read.isSuccess ? buildTurnaround(read.data, period, new Date(), zone) : null;
  const faster = result ? change(result.median, result.previousMedian) : null;
  return (
    <Section
      title={
        <span className={styles.titleLine}>
          Turnaround
          <span className={styles.subtitle}>receipt to release, median per day</span>
          {faster !== null && (
            <StatusBadge tone={faster > 0 ? "success" : "warning"}>
              {`${Math.abs(faster)}% ${faster > 0 ? "faster" : "slower"}`}
            </StatusBadge>
          )}
        </span>
      }
      actions={
        <ToggleButtonGroup
          aria-label="Period"
          className={styles.periods}
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[String(period)]}
          onSelectionChange={(keys) => setPeriod(Number([...keys][0]) as Period)}
        >
          {PERIODS.map((days) => (
            <ToggleButton key={days} id={String(days)} className={styles.period}>
              {`${days} days`}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      }
    >
      <TurnaroundBody period={period} failed={read.isError} result={result} faster={faster} />
    </Section>
  );
}

interface BodyProps {
  period: Period;
  failed: boolean;
  result: Turnaround | null;
  faster: number | null;
}

/** The figures and the chart, or why there are none. */
function TurnaroundBody({ period, failed, result, faster }: BodyProps) {
  if (failed) return <p className={styles.muted}>The turnaround could not be read.</p>;
  if (!result) return <p className={styles.muted}>Checking…</p>;
  if (result.released === 0)
    return <p className={styles.muted}>{`No reports released in the last ${period} days.`}</p>;
  return (
    <>
      <div className={styles.stats}>
        <div>
          <p className={styles.kpiLabel}>{`Median, last ${period} days`}</p>
          <p className={styles.kpiValue}>
            {result.median === null ? "—" : formatDuration(result.median)}
          </p>
          {faster !== null && (
            <p className={styles.kpiCaption}>
              {`${Math.abs(faster)}% ${faster > 0 ? "faster" : "slower"} than the ${period} days before`}
            </p>
          )}
        </div>
        <div>
          <p className={styles.kpiLabel}>Released</p>
          <p className={styles.kpiValue}>{`${result.released} reports`}</p>
          <p className={styles.kpiCaption}>{`in ${period} days`}</p>
        </div>
      </div>
      <TurnaroundChart points={result.points} />
    </>
  );
}
