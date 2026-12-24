import { useState } from "react";
import styles from "./today.module.css";
import { type DayPoint, formatDuration } from "./turnaround";

const WIDTH = 600;
const HEIGHT = 190;
const LEFT = 36;
const RIGHT = 12;
const TOP = 12;
const BOTTOM = 24;
const DAY_SECONDS = 86_400;
const HOUR_SECONDS = 3_600;
const MAX_STEPS = 4;
const STEPS = [1, 2, 5, 10, 20, 50, 100];

/** `3 Dec` from a `YYYY-MM-DD` day. */
function shortDay(day: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}

/** `Thu, 3 Dec` from a `YYYY-MM-DD` day. */
function longDay(day: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
}

/** The axis: days when any day's median reaches one, else hours; ticks from 0 in round steps. */
function axis(points: readonly DayPoint[]) {
  const highest = Math.max(...points.map((point) => point.median ?? 0), 0);
  const unit = highest >= DAY_SECONDS ? DAY_SECONDS : HOUR_SECONDS;
  const needed = Math.max(1, Math.ceil(highest / unit));
  const step = STEPS.find((each) => needed / each <= MAX_STEPS) ?? needed;
  const top = Math.ceil(needed / step) * step;
  const ticks = Array.from({ length: top / step + 1 }, (_, index) => index * step);
  return { unit, top, ticks, suffix: unit === DAY_SECONDS ? "d" : "h" };
}

/**
 * A line of each day's median turnaround, with a shaded area, a point per day that has
 * releases and, on hover or focus of a day, a tooltip with its median and how many reports
 * that day released. Drawn here as SVG: it is the only chart, so no chart library.
 */
export function TurnaroundChart({ points }: { points: readonly DayPoint[] }) {
  const [shown, setShown] = useState<number | null>(null);
  const { unit, top, ticks, suffix } = axis(points);
  const plotWidth = WIDTH - LEFT - RIGHT;
  const plotHeight = HEIGHT - TOP - BOTTOM;
  const x = (index: number) =>
    LEFT + (points.length === 1 ? plotWidth / 2 : (index / (points.length - 1)) * plotWidth);
  const y = (seconds: number) => TOP + plotHeight - (seconds / (top * unit)) * plotHeight;
  const known = points.flatMap((point, index) =>
    point.median === null ? [] : [{ index, point, cx: x(index), cy: y(point.median) }],
  );
  const line = known
    .map((each, order) => `${order === 0 ? "M" : "L"}${each.cx},${each.cy}`)
    .join(" ");
  const first = known[0];
  const last = known[known.length - 1];
  const area =
    first && last
      ? `${line} L${last.cx},${TOP + plotHeight} L${first.cx},${TOP + plotHeight} Z`
      : "";
  const labelEvery = Math.ceil(points.length / 8);
  const hovered = shown === null ? undefined : points[shown];
  return (
    <div className={styles.chart}>
      {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: the hover tooltip is a sighted aid; the figures above the chart say the same. */}
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Median turnaround for each of the last ${points.length} days`}
        onMouseLeave={() => setShown(null)}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              className={styles.grid}
              x1={LEFT}
              x2={WIDTH - RIGHT}
              y1={y(tick * unit)}
              y2={y(tick * unit)}
            />
            <text className={styles.axisText} x={LEFT - 6} y={y(tick * unit) + 4} textAnchor="end">
              {`${tick} ${suffix}`}
            </text>
          </g>
        ))}
        {points.map((point, index) =>
          index % labelEvery === 0 ? (
            <text
              key={point.day}
              className={styles.axisText}
              x={x(index)}
              y={HEIGHT - 6}
              textAnchor="middle"
            >
              {shortDay(point.day)}
            </text>
          ) : null,
        )}
        <path className={styles.area} d={area} />
        <path className={styles.line} d={line} />
        {known.map((each) => (
          <circle
            key={each.point.day}
            className={styles.dot2}
            cx={each.cx}
            cy={each.cy}
            r={shown === each.index ? 5 : 3}
          />
        ))}
        {points.map((point, index) => (
          // biome-ignore lint/a11y/noStaticElementInteractions: the hover tooltip is a sighted aid; the figures above the chart say the same.
          <rect
            key={point.day}
            className={styles.hit}
            x={x(index) - plotWidth / points.length / 2}
            y={TOP}
            width={plotWidth / points.length}
            height={plotHeight}
            onMouseEnter={() => setShown(index)}
          />
        ))}
      </svg>
      {hovered && (
        <div
          className={styles.tooltip}
          style={{ left: `${(x(shown ?? 0) / WIDTH) * 100}%` }}
          data-testid="turnaround-tooltip"
        >
          <span className={styles.muted}>{longDay(hovered.day)}</span>
          <strong>
            {hovered.median === null
              ? "No reports released"
              : `${formatDuration(hovered.median)} median`}
          </strong>
          {hovered.median !== null && (
            <span className={styles.muted}>
              {hovered.released} {hovered.released === 1 ? "report" : "reports"} released
            </span>
          )}
        </div>
      )}
    </div>
  );
}
