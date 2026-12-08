import { describe, expect, it } from "vitest";
import {
  formatBirthDate,
  formatRecentTime,
  formatShortDay,
  formatShortReceived,
  formatTimestamp,
  isCalendarDate,
  labDayStart,
  wallClockAtOffset,
  wallClockNow,
  wallClockWithOffset,
  zoneName,
} from "./format";

describe("formatTimestamp", () => {
  it("formats in the laboratory zone and names it, across daylight saving", () => {
    expect(formatTimestamp("2026-10-12T14:03:05Z", "America/Chicago")).toBe("2026-10-12 09:03 CDT");
    expect(formatTimestamp("2026-12-01T14:03:05Z", "America/Chicago")).toBe("2026-12-01 08:03 CST");
  });

  it("uses UTC, named, without a laboratory zone", () => {
    expect(formatTimestamp("2026-10-12T00:30:00Z", null)).toBe("2026-10-12 00:30 UTC");
  });

  it("falls back to UTC for a zone the web engine does not know", () => {
    expect(formatTimestamp("2026-10-12T14:03:05Z", "Not/AZone")).toBe("2026-10-12 14:03 UTC");
  });

  it("shows a value that does not parse as received", () => {
    expect(formatTimestamp("unknown", "America/Chicago")).toBe("unknown");
  });

  it("leaves out the date only on the same day in the laboratory zone", () => {
    // 04:30 UTC on 13 October is still 12 October in Chicago.
    const today = new Date("2026-10-13T04:30:00Z");
    expect(formatTimestamp("2026-10-12T14:03:05Z", "America/Chicago", { today })).toBe("09:03 CDT");
    expect(formatTimestamp("2026-10-12T14:03:05Z", null, { today })).toBe("2026-10-12 14:03 UTC");
  });
});

describe("formatRecentTime (#4885)", () => {
  it("says today or yesterday by the laboratory's calendar, and the date before that", () => {
    // 04:30 UTC on 13 October is still 12 October in Chicago.
    const now = new Date("2026-10-13T04:30:00Z");
    expect(formatRecentTime("2026-10-12T14:03:05Z", "America/Chicago", now)).toBe("today 09:03");
    expect(formatRecentTime("2026-10-11T14:03:05Z", "America/Chicago", now)).toBe(
      "yesterday 09:03",
    );
    expect(formatRecentTime("2026-10-10T14:03:05Z", "America/Chicago", now)).toBe(
      "2026-10-10 09:03",
    );
    expect(formatRecentTime("2026-10-12T14:03:05Z", null, now)).toBe("yesterday 14:03");
  });

  it("counts yesterday across a month end and shows a value that does not parse as received", () => {
    const now = new Date("2026-11-01T12:00:00Z");
    expect(formatRecentTime("2026-10-31T08:00:00Z", "Not/AZone", now)).toBe("yesterday 08:00");
    expect(formatRecentTime("unknown", null, now)).toBe("unknown");
  });
});

describe("formatBirthDate", () => {
  // Noon UTC, so the calendar date is the same in UTC and Chicago.
  const now = new Date("2026-10-13T12:00:00Z");

  it("names the month and gives the age in years from 2 years", () => {
    expect(formatBirthDate("1961-11-09", now, "America/Chicago")).toBe("Nov 9, 1961 (64 y)");
    expect(formatBirthDate("1961-10-13", now, "America/Chicago")).toBe("Oct 13, 1961 (65 y)");
    expect(formatBirthDate("2024-10-13", now, null)).toBe("Oct 13, 2024 (2 y)");
  });

  it("gives the age in months under 2 years", () => {
    expect(formatBirthDate("2024-10-14", now, null)).toBe("Oct 14, 2024 (23 mo)");
    expect(formatBirthDate("2026-02-13", now, null)).toBe("Feb 13, 2026 (8 mo)");
    expect(formatBirthDate("2026-09-13", now, null)).toBe("Sep 13, 2026 (1 mo)");
  });

  it("gives the age in days under 1 month, for neonatal specimens", () => {
    expect(formatBirthDate("2026-10-01", now, null)).toBe("Oct 1, 2026 (12 d)");
    expect(formatBirthDate("2026-09-14", now, null)).toBe("Sep 14, 2026 (29 d)");
    expect(formatBirthDate("2026-10-13", now, null)).toBe("Oct 13, 2026 (0 d)");
  });

  it("counts to today in the laboratory zone, without shifting the birth date", () => {
    // 03:00 UTC on 13 October is still 12 October in Chicago: the birthday is tomorrow there.
    const early = new Date("2026-10-13T03:00:00Z");
    expect(formatBirthDate("2025-10-13", early, "America/Chicago")).toBe("Oct 13, 2025 (11 mo)");
    expect(formatBirthDate("2025-10-13", early, null)).toBe("Oct 13, 2025 (12 mo)");
    expect(formatBirthDate("2025-10-13", early, "Not/AZone")).toBe("Oct 13, 2025 (12 mo)");
  });

  it("shows a birth date after today without an age", () => {
    expect(formatBirthDate("2026-10-14", now, null)).toBe("Oct 14, 2026");
  });

  it("shows a value that is not a calendar date as received", () => {
    expect(formatBirthDate("1961-02-30", now, null)).toBe("1961-02-30");
    expect(formatBirthDate("11/09/1961", now, null)).toBe("11/09/1961");
    expect(formatBirthDate("", now, null)).toBe("");
  });
});

describe("labDayStart", () => {
  it("gives the instant a laboratory day begins, and the next day for an inclusive end", () => {
    expect(labDayStart("2026-10-12", "America/Chicago")).toBe("2026-10-12T05:00:00.000000000Z");
    expect(labDayStart("2026-10-12", "America/Chicago", 1)).toBe("2026-10-13T05:00:00.000000000Z");
    expect(labDayStart("2026-10-12", "Asia/Tokyo")).toBe("2026-10-11T15:00:00.000000000Z");
  });

  it("follows the zone's offset across daylight saving changes", () => {
    expect(labDayStart("2026-11-01", "America/Chicago", 1)).toBe("2026-11-02T06:00:00.000000000Z");
    expect(labDayStart("2026-03-08", "America/Chicago")).toBe("2026-03-08T06:00:00.000000000Z");
    expect(labDayStart("2026-03-08", "America/Chicago", 1)).toBe("2026-03-09T05:00:00.000000000Z");
  });

  it("uses UTC without a known zone, and refuses a date that is not real", () => {
    expect(labDayStart("2026-10-12", null)).toBe("2026-10-12T00:00:00.000000000Z");
    expect(labDayStart("2026-10-12", "Mars/Olympus")).toBe("2026-10-12T00:00:00.000000000Z");
    expect(labDayStart("2026-02-30", null)).toBeNull();
    expect(isCalendarDate("2026-02-28")).toBe(true);
    expect(isCalendarDate("2026-2-28")).toBe(false);
  });
});

describe("wallClockNow and wallClockAtOffset (#4953)", () => {
  const now = new Date("2026-11-27T22:54:00Z");

  it("reads the day and time on a named zone's clock, across midnight", () => {
    expect(wallClockNow(now, "Europe/Bucharest")).toEqual({ day: "2026-11-28", time: "00:54" });
    expect(wallClockNow(now, "America/New_York")).toEqual({ day: "2026-11-27", time: "17:54" });
  });

  it("falls back to UTC for no zone or an unknown one", () => {
    expect(wallClockNow(now, null)).toEqual({ day: "2026-11-27", time: "22:54" });
    expect(wallClockNow(now, "Unknown/Zone")).toEqual({ day: "2026-11-27", time: "22:54" });
  });

  it("reads the clock at a fixed UTC offset", () => {
    expect(wallClockAtOffset(now, "+02:00")).toEqual({ day: "2026-11-28", time: "00:54" });
    expect(wallClockAtOffset(now, "-05:30")).toEqual({ day: "2026-11-27", time: "17:24" });
  });
});

describe("formatShortReceived and zoneName (#4960)", () => {
  const now = new Date("2026-11-28T10:00:00Z");

  it("says today, yesterday or the date, in the zone's days", () => {
    expect(formatShortReceived("2026-11-28T09:02:00Z", "UTC", now)).toBe("today 09:02");
    expect(formatShortReceived("2026-11-27T14:31:00Z", "UTC", now)).toBe("yesterday 14:31");
    expect(formatShortReceived("2026-11-19T21:49:00Z", "UTC", now)).toBe("19 Nov 21:49");
    // 23:30 UTC the day before is already today in Bucharest.
    expect(formatShortReceived("2026-11-27T23:30:00Z", "Europe/Bucharest", now)).toBe(
      "today 01:30",
    );
  });

  it("adds the year for another year, and keeps a value that does not parse", () => {
    expect(formatShortReceived("2025-01-05T10:00:00Z", null, now)).toBe("5 Jan 2025 10:00");
    expect(formatShortReceived("not a time", null, now)).toBe("not a time");
  });

  it("names its own offset when it differs from today's (#5131)", () => {
    const winter = new Date("2026-12-08T10:00:00Z");
    // 17:32 GMT+3 (summer time) before the change to winter time on 2026-10-25.
    expect(formatShortReceived("2026-10-22T14:32:00Z", "Europe/Bucharest", winter)).toBe(
      "22 Oct 17:32 GMT+3",
    );
    expect(formatShortReceived("2026-11-02T14:32:00Z", "Europe/Bucharest", winter)).toBe(
      "2 Nov 16:32",
    );
    // The day alone has no offset to name.
    expect(formatShortDay("2026-10-22T14:32:00Z", "Europe/Bucharest", winter)).toBe("22 Oct");
    // Seen from summer, a winter time names its offset instead.
    const summer = new Date("2027-04-10T10:00:00Z");
    expect(formatShortReceived("2027-03-20T10:00:00Z", "Europe/Bucharest", summer)).toBe(
      "20 Mar 12:00 GMT+2",
    );
  });

  it("names the zone once", () => {
    expect(zoneName(now, "Europe/Bucharest")).toBe("GMT+2");
    expect(zoneName(now, "America/Chicago")).toBe("CST");
    expect(zoneName(now, null)).toBe("UTC");
  });
});

describe("wallClockWithOffset", () => {
  it("writes the wall clock with the zone's offset at that moment", () => {
    expect(wallClockWithOffset("2026-10-12", "09:30", "America/Chicago")).toBe(
      "2026-10-12T09:30:00-05:00",
    );
    expect(wallClockWithOffset("2026-12-03", "09:30", "America/Chicago")).toBe(
      "2026-12-03T09:30:00-06:00",
    );
    expect(wallClockWithOffset("2026-12-03", "09:30", null)).toBe("2026-12-03T09:30:00+00:00");
  });

  it("refuses a day or time that is not real", () => {
    expect(wallClockWithOffset("2026-02-30", "09:30", null)).toBeNull();
    expect(wallClockWithOffset("2026-12-03", "24:00", null)).toBeNull();
    expect(wallClockWithOffset("2026-12-03", "9:30", null)).toBeNull();
  });
});

describe("wallClockWithOffset on a day the clocks change", () => {
  it("takes the offset in force at that time and refuses a time the clocks skip", () => {
    // America/Chicago moved to daylight time on 2026-03-08 at 02:00.
    expect(wallClockWithOffset("2026-03-08", "01:30", "America/Chicago")).toBe(
      "2026-03-08T01:30:00-06:00",
    );
    expect(wallClockWithOffset("2026-03-08", "03:30", "America/Chicago")).toBe(
      "2026-03-08T03:30:00-05:00",
    );
    expect(wallClockWithOffset("2026-03-08", "02:30", "America/Chicago")).toBeNull();
  });
});
