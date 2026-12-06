import { useContext } from "react";
import { formatShortReceived, LabTimeZoneContext, useFormatTime } from "@/lib/format";

interface TimestampProps {
  /** An engine timestamp (RFC 3339). */
  value: string;
  /** Adds seconds (also in the short format), where events within one minute must be told apart. */
  seconds?: boolean;
  /**
   * For a list row: `today 12:22`, `yesterday 09:05` or `20 Nov 14:31`, without the zone, which
   * the list names once in its column header. The full time with the zone is the tooltip.
   */
  short?: boolean;
}

/** An engine timestamp in the laboratory time zone, with the zone named. */
export function Timestamp({ value, seconds, short }: TimestampProps) {
  const zone = useContext(LabTimeZoneContext);
  const formatTime = useFormatTime();
  if (short) {
    return (
      <time dateTime={value} title={formatTime(value, { seconds })}>
        {formatShortReceived(value, zone, new Date(), true, seconds)}
      </time>
    );
  }
  return <time dateTime={value}>{formatTime(value, { seconds })}</time>;
}
