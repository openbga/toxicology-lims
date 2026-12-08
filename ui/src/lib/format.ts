import { createContext, useCallback, useContext } from "react";

/**
 * The laboratory's IANA time zone from its profile, or `null` before a profile exists (or
 * while it cannot be read). Provided once by the app frame; without a provider, times show
 * in UTC.
 */
export const LabTimeZoneContext = createContext<string | null>(null);

interface TimeOptions {
  /** Adds seconds, where events within one minute must be told apart (the audit trail). */
  seconds?: boolean;
  /** Leaves out the date when it is the same day as `today` in the zone: `14:03 CDT`. */
  today?: Date;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string, seconds: boolean): Intl.DateTimeFormat {
  const key = `${timeZone}|${seconds}`;
  let formatter = formatters.get(key);
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: seconds ? "2-digit" : undefined,
      hourCycle: "h23",
      timeZoneName: "short",
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

function zonedParts(date: Date, timeZone: string, seconds: boolean) {
  const parts = formatterFor(timeZone, seconds).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((each) => each.type === type)?.value ?? "";
  const time = [part("hour"), part("minute"), ...(seconds ? [part("second")] : [])].join(":");
  return {
    day: `${part("year")}-${part("month")}-${part("day")}`,
    time,
    timeAndZone: `${time} ${part("timeZoneName")}`,
  };
}

function zonedText(date: Date, timeZone: string, { seconds = false, today }: TimeOptions): string {
  const { day, timeAndZone } = zonedParts(date, timeZone, seconds);
  if (today !== undefined && zonedParts(today, timeZone, seconds).day === day) return timeAndZone;
  return `${day} ${timeAndZone}`;
}

/**
 * An engine timestamp (RFC 3339) as `2026-10-12 09:03 CDT` in `timeZone`, always naming the
 * zone so it is never ambiguous. A zone this web engine does not know falls back to UTC; a
 * value that does not parse is shown as received.
 */
export function formatTimestamp(
  timestamp: string,
  timeZone: string | null,
  options: TimeOptions = {},
): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return timestamp;
  try {
    return zonedText(date, timeZone ?? "UTC", options);
  } catch {
    return zonedText(date, "UTC", options);
  }
}

/**
 * A recent engine timestamp in `timeZone` as `today 15:53` or `yesterday 15:53`, otherwise
 * `2026-11-18 15:53`, without the zone (ticket #4885). For short status lines whose full time,
 * with the zone, is available beside them; a value that does not parse is shown as received.
 */
export function formatRecentTime(timestamp: string, timeZone: string | null, now: Date): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return timestamp;
  const recentIn = (zone: string) => {
    const { day, time } = zonedParts(date, zone, false);
    const today = zonedParts(now, zone, false).day;
    if (day === today) return `today ${time}`;
    return day === dayBefore(today) ? `yesterday ${time}` : `${day} ${time}`;
  };
  try {
    return recentIn(timeZone ?? "UTC");
  } catch {
    return recentIn("UTC");
  }
}

/**
 * An order's receipt for a list row: `today 12:02`, `yesterday 14:31`, `19 Nov 21:49`, with the
 * year (`19 Nov 2025 21:49`) when it is not this year's; the zone is named once, in the list's
 * header (see `zoneName`). A time whose offset differs from today's, from before a clock
 * change, names its own: `22 Oct 17:32 GMT+3` (ticket #5131). A value that does not parse is
 * shown as received.
 */
export function formatShortReceived(
  timestamp: string,
  timeZone: string | null,
  now: Date,
  withTime = true,
): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return timestamp;
  const shortIn = (zone: string) => {
    const { day, time, timeAndZone } = zonedParts(date, zone, false);
    const current = zonedParts(now, zone, false);
    const today = current.day;
    const differs = zoneOf(timeAndZone) !== zoneOf(current.timeAndZone);
    const at = withTime ? ` ${differs ? timeAndZone : time}` : "";
    if (day === today) return `today${at}`;
    if (day === dayBefore(today)) return `yesterday${at}`;
    const [year = "", month = "1", dayOfMonth = "1"] = day.split("-");
    const named = `${Number(dayOfMonth)} ${MONTHS[Number(month) - 1]}`;
    return `${named}${year === today.slice(0, 4) ? "" : ` ${year}`}${at}`;
  };
  try {
    return shortIn(timeZone ?? "UTC");
  } catch {
    return shortIn("UTC");
  }
}

/** The same without the time: `today`, `yesterday`, `20 Nov` or `20 Nov 2025`. */
export const formatShortDay = (timestamp: string, timeZone: string | null, now: Date) =>
  formatShortReceived(timestamp, timeZone, now, false);

/** The zone name in `14:03 CDT`. */
const zoneOf = (timeAndZone: string) => timeAndZone.split(" ").slice(1).join(" ");

/** The short name of `timeZone` at `now`, such as `GMT+2` or `CDT`; `UTC` for an unknown one. */
export function zoneName(now: Date, timeZone: string | null): string {
  const nameIn = (zone: string) => zoneOf(zonedParts(now, zone, false).timeAndZone);
  try {
    return nameIn(timeZone ?? "UTC");
  } catch {
    return nameIn("UTC");
  }
}

/** The `YYYY-MM-DD` day before `day`, counted on the calendar, not in hours. */
function dayBefore(day: string): string | null {
  const date = parseCalendarDate(day);
  if (date === null) return null;
  return new Date(Date.UTC(date.year, date.month - 1, date.day - 1)).toISOString().slice(0, 10);
}

/** Formats engine timestamps in the laboratory time zone (UTC until a profile exists). */
export function useFormatTime(): (timestamp: string, options?: TimeOptions) => string {
  const timeZone = useContext(LabTimeZoneContext);
  return useCallback(
    (timestamp: string, options?: TimeOptions) => formatTimestamp(timestamp, timeZone, options),
    [timeZone],
  );
}

/** The laboratory calendar day (`YYYY-MM-DD`) of an engine timestamp. */
export function useFormatDay(): (timestamp: string) => string {
  const timeZone = useContext(LabTimeZoneContext);
  return useCallback(
    (timestamp: string) => {
      const date = new Date(timestamp);
      return Number.isNaN(date.getTime()) ? timestamp : calendarDayToday(date, timeZone);
    },
    [timeZone],
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

interface CalendarDate {
  year: number;
  month: number;
  day: number;
}

/** A `YYYY-MM-DD` calendar date, or `null` when it is not a real date. */
function parseCalendarDate(text: string): CalendarDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  // Date.UTC rolls 2026-02-30 over to March; a real date survives the round trip.
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return { year, month, day };
}

/** Today's `YYYY-MM-DD` in `timeZone` (UTC without one, or for a zone this engine lacks). */
export function calendarDayToday(now: Date, timeZone: string | null): string {
  try {
    return zonedParts(now, timeZone ?? "UTC", false).day;
  } catch {
    return zonedParts(now, "UTC", false).day;
  }
}

/** The date (`YYYY-MM-DD`) and 24-hour time (`HH:MM`) on a wall clock. */
interface WallClock {
  day: string;
  time: string;
}

/** The wall clock in `timeZone` now (UTC without one, or for a zone this engine lacks). */
export function wallClockNow(now: Date, timeZone: string | null): WallClock {
  try {
    const { day, time } = zonedParts(now, timeZone ?? "UTC", false);
    return { day, time };
  } catch {
    const { day, time } = zonedParts(now, "UTC", false);
    return { day, time };
  }
}

/** The wall clock at a fixed UTC offset (`±HH:MM`) now; UTC for a value that is not one. */
export function wallClockAtOffset(now: Date, offset: string): WallClock {
  const match = /^([+-])(\d{2}):(\d{2})$/.exec(offset);
  const minutes = match ? Number(match[2]) * 60 + Number(match[3]) : 0;
  const shifted = new Date(now.getTime() + (match?.[1] === "-" ? -minutes : minutes) * 60_000);
  const iso = shifted.toISOString();
  return { day: iso.slice(0, 10), time: iso.slice(11, 16) };
}

/** Whether `text` is a real `YYYY-MM-DD` calendar date. */
export function isCalendarDate(text: string): boolean {
  return parseCalendarDate(text) !== null;
}

/** `timeZone`'s offset from UTC at `date`, in milliseconds. */
function zoneOffset(date: Date, timeZone: string): number {
  const parts = formatterFor(timeZone, true).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((each) => each.type === type)?.value);
  const wall = Date.UTC(
    part("year"),
    part("month") - 1,
    part("day"),
    part("hour"),
    part("minute"),
    part("second"),
  );
  return wall - Math.floor(date.getTime() / 1000) * 1000;
}

/**
 * The engine timestamp at which the `YYYY-MM-DD` day `days` after `day` begins in `timeZone`
 * (UTC without one, or for a zone this engine lacks), or `null` for a date that is not real.
 * `days = 1` gives the end of `day`, for a range that includes it.
 */
export function labDayStart(day: string, timeZone: string | null, days = 0): string | null {
  const date = parseCalendarDate(day);
  if (date === null) return null;
  const midnight = Date.UTC(date.year, date.month - 1, date.day + days);
  const startIn = (zone: string) => {
    // The offset at UTC midnight, then at the local midnight it gives, for a day the zone
    // changes its offset.
    const first = midnight - zoneOffset(new Date(midnight), zone);
    return midnight - zoneOffset(new Date(first), zone);
  };
  let start: number;
  try {
    start = startIn(timeZone ?? "UTC");
  } catch {
    start = midnight;
  }
  return new Date(start).toISOString().replace(/\.(\d{3})Z$/, ".$1000000Z");
}

/**
 * The text `YYYY-MM-DDTHH:MM:00±HH:MM` for the wall clock `day` (`YYYY-MM-DD`) and `time`
 * (`HH:MM`) in `timeZone` (UTC without one), with that zone's offset at that moment; `null` for
 * a day or time that is not real.
 */
export function wallClockWithOffset(
  day: string,
  time: string,
  timeZone: string | null,
): string | null {
  const date = parseCalendarDate(day);
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (date === null || !match || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
  const wall = Date.UTC(date.year, date.month - 1, date.day, Number(match[1]), Number(match[2]));
  let minutes = 0;
  if (timeZone !== null) {
    try {
      // The offset in force at the instant the wall clock names; if the clocks skip that time,
      // the instant's own wall clock differs and there is no such time.
      const first = wall - zoneOffset(new Date(wall), timeZone);
      const instant = wall - zoneOffset(new Date(first), timeZone);
      if (instant + zoneOffset(new Date(instant), timeZone) !== wall) return null;
      minutes = Math.round(zoneOffset(new Date(instant), timeZone) / 60_000);
    } catch {
      minutes = 0;
    }
  }
  const absolute = Math.abs(minutes);
  const hours = String(Math.floor(absolute / 60)).padStart(2, "0");
  const rest = String(absolute % 60).padStart(2, "0");
  return `${day}T${time}:00${minutes < 0 ? "-" : "+"}${hours}:${rest}`;
}

function calendarToday(now: Date, timeZone: string | null): CalendarDate | null {
  return parseCalendarDate(calendarDayToday(now, timeZone));
}

/**
 * Completed days under 1 month, months under 2 years, then years, because neonatal specimens
 * exist; `null` for a birth date after today.
 */
function ageText(birth: CalendarDate, today: CalendarDate): string | null {
  const months =
    (today.year - birth.year) * 12 + (today.month - birth.month) - (today.day < birth.day ? 1 : 0);
  if (months < 0) return null;
  if (months >= 24) return `${Math.floor(months / 12)} y`;
  if (months >= 1) return `${months} mo`;
  const days =
    (Date.UTC(today.year, today.month - 1, today.day) -
      Date.UTC(birth.year, birth.month - 1, birth.day)) /
    86_400_000;
  return `${days} d`;
}

/**
 * A birth date (`YYYY-MM-DD`, a calendar date never shifted by a zone) with the month as
 * text and the age on today's date in the laboratory zone: `Nov 9, 1961 (64 y)`. A date
 * after today shows without an age; a value that does not parse is shown as received.
 */
export function formatBirthDate(birthDate: string, now: Date, timeZone: string | null): string {
  const birth = parseCalendarDate(birthDate);
  if (birth === null) return birthDate;
  const date = `${MONTHS[birth.month - 1]} ${birth.day}, ${birth.year}`;
  const today = calendarToday(now, timeZone);
  const age = today === null ? null : ageText(birth, today);
  return age === null ? date : `${date} (${age})`;
}

/** Formats birth dates with the age counted to today in the laboratory time zone. */
export function useFormatBirthDate(): (birthDate: string) => string {
  const timeZone = useContext(LabTimeZoneContext);
  return useCallback(
    (birthDate: string) => formatBirthDate(birthDate, new Date(), timeZone),
    [timeZone],
  );
}
