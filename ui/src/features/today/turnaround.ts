import { calendarDayToday } from "@/lib/format";

/** The periods the chart offers, in days. */
export const PERIODS = [14, 30, 90] as const;
export type Period = (typeof PERIODS)[number];

const DAY_SECONDS = 86_400;
const HOUR_SECONDS = 3_600;
const MINUTE_SECONDS = 60;
const DAY_MS = DAY_SECONDS * 1000;

/** One report's first release and how long after receipt of its specimen. */
export interface Release {
  releasedAt: string;
  seconds: number;
}

/** One laboratory day: the median time of the reports first released that day, if any. */
export interface DayPoint {
  /** `YYYY-MM-DD` in the laboratory's time zone. */
  day: string;
  median: number | null;
  released: number;
}

export interface Turnaround {
  points: DayPoint[];
  /** Median over the whole period, and over the period before it; null without releases. */
  median: number | null;
  previousMedian: number | null;
  released: number;
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const low = sorted[middle - 1] ?? 0;
  const high = sorted[middle] ?? 0;
  return sorted.length % 2 === 1 ? high : (low + high) / 2;
}

/**
 * The turnaround of the last `period` laboratory days (today included) from the first releases
 * the engine returned for twice that long: one point per day, the period's median and the
 * median of the period before it.
 */
export function buildTurnaround(
  releases: readonly Release[],
  period: number,
  now: Date,
  zone: string | null,
): Turnaround {
  const days = Array.from({ length: period }, (_, back) =>
    calendarDayToday(new Date(now.getTime() - (period - 1 - back) * DAY_MS), zone),
  );
  const first = days[0] ?? "";
  const byDay = new Map<string, number[]>();
  const before: number[] = [];
  const within: number[] = [];
  for (const release of releases) {
    const day = calendarDayToday(new Date(release.releasedAt), zone);
    if (day < first) {
      before.push(release.seconds);
      continue;
    }
    within.push(release.seconds);
    byDay.set(day, [...(byDay.get(day) ?? []), release.seconds]);
  }
  return {
    points: days.map((day) => ({
      day,
      median: median(byDay.get(day) ?? []),
      released: byDay.get(day)?.length ?? 0,
    })),
    median: median(within),
    // The engine returns twice the period, so what falls before it is the period before.
    previousMedian: median(before),
    released: within.length,
  };
}

/** A time as the chart words it: "1.8 days", "5.2 hours" or "12 min". */
export function formatDuration(seconds: number): string {
  if (seconds >= DAY_SECONDS) return `${round(seconds / DAY_SECONDS)} days`;
  if (seconds >= HOUR_SECONDS) return `${round(seconds / HOUR_SECONDS)} hours`;
  return `${Math.max(1, Math.round(seconds / MINUTE_SECONDS))} min`;
}

const round = (value: number) => String(Math.round(value * 10) / 10);

/**
 * How much faster (positive) or slower (negative) the period was than the one before, in whole
 * percent of that one; null when either has no releases or the change rounds to nothing.
 */
export function change(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null || previous === 0) return null;
  const percent = Math.round(((previous - current) / previous) * 100);
  return percent === 0 ? null : percent;
}
