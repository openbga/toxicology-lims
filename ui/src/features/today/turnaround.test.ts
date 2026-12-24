import { describe, expect, it } from "vitest";
import { buildTurnaround, change, formatDuration, median } from "./turnaround";

const NOW = new Date("2026-10-13T12:00:00Z");
const DAY = 86_400;

describe("turnaround", () => {
  it("takes the median of an odd and an even number of values, none for no values", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it("gives one point per day with the day's median and how many were released", () => {
    const result = buildTurnaround(
      [
        { releasedAt: "2026-10-13T09:00:00Z", seconds: DAY },
        { releasedAt: "2026-10-13T10:00:00Z", seconds: 3 * DAY },
        { releasedAt: "2026-10-11T10:00:00Z", seconds: DAY },
      ],
      3,
      NOW,
      "UTC",
    );
    expect(result.points.map((point) => point.day)).toEqual([
      "2026-10-11",
      "2026-10-12",
      "2026-10-13",
    ]);
    expect(result.points.map((point) => point.median)).toEqual([DAY, null, 2 * DAY]);
    expect(result.points.map((point) => point.released)).toEqual([1, 0, 2]);
    expect(result.median).toBe(DAY);
    expect(result.released).toBe(3);
  });

  it("keeps the period before for the comparison and out of the days", () => {
    const result = buildTurnaround(
      [
        { releasedAt: "2026-10-09T10:00:00Z", seconds: 4 * DAY },
        { releasedAt: "2026-10-12T10:00:00Z", seconds: 2 * DAY },
      ],
      3,
      NOW,
      "UTC",
    );
    expect(result.previousMedian).toBe(4 * DAY);
    expect(result.median).toBe(2 * DAY);
    expect(result.released).toBe(1);
  });

  it("buckets by the laboratory's day, not UTC", () => {
    const result = buildTurnaround(
      [{ releasedAt: "2026-10-13T01:00:00Z", seconds: DAY }],
      2,
      NOW,
      "America/Chicago",
    );
    expect(result.points.find((point) => point.released === 1)?.day).toBe("2026-10-12");
  });

  it("words a time in days, hours or minutes", () => {
    expect(formatDuration(1.84 * DAY)).toBe("1.8 days");
    expect(formatDuration(5.2 * 3600)).toBe("5.2 hours");
    expect(formatDuration(720)).toBe("12 min");
  });

  it("says how much faster or slower, and nothing when it does not change", () => {
    expect(change(88, 100)).toBe(12);
    expect(change(120, 100)).toBe(-20);
    expect(change(100, 100)).toBeNull();
    expect(change(null, 100)).toBeNull();
    expect(change(5, 0)).toBeNull();
  });
});
