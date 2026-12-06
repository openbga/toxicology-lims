import { useContext } from "react";
import { formatRecentTime, LabTimeZoneContext, useFormatTime } from "@/lib/format";

/** A recent time without the zone; the full time, with the zone, shows on hover. */
export function RecentTime({ value }: { value: string }) {
  const timeZone = useContext(LabTimeZoneContext);
  const formatTime = useFormatTime();
  return (
    <time dateTime={value} title={formatTime(value)}>
      {formatRecentTime(value, timeZone, new Date())}
    </time>
  );
}
