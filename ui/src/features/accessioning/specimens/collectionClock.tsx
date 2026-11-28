import { CalendarClock } from "lucide-react";
import { useContext } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { Button } from "@/components/Button";
import { LabTimeZoneContext, wallClockAtOffset, wallClockNow } from "@/lib/format";
import type { AccessionFormValues } from "./accessionValues";
import { OFFSET_FORMAT } from "./formats";

/**
 * The collection site's wall clock now (`day`, `time`), from the UTC offset or the named zone
 * the form holds, else the laboratory's zone; `null` when none of them is known, so no clock
 * is assumed.
 */
export function useSiteClock() {
  const { control } = useFormContext<AccessionFormValues>();
  const labTimeZone = useContext(LabTimeZoneContext);
  const [kind, zone, offset] = useWatch({ control, name: ["timeKind", "timeZone", "utcOffset"] });
  const named = zone.trim() || labTimeZone;
  if (kind === "datetime" && OFFSET_FORMAT.pattern.test(offset.trim())) {
    return () => wallClockAtOffset(new Date(), offset.trim());
  }
  return named ? () => wallClockNow(new Date(), named) : null;
}

/**
 * "Set date and time to now" (REQ-SPC-002): one press fills today's date and the current time
 * on the collection site's clock, and sets the laboratory's time zone if none is set yet. It
 * fills nothing until pressed, and every value can still be changed.
 */
export function SetNowButton() {
  const { control, setValue } = useFormContext<AccessionFormValues>();
  const labTimeZone = useContext(LabTimeZoneContext);
  const clock = useSiteClock();
  const [kind, zone] = useWatch({ control, name: ["timeKind", "timeZone"] });
  if (!clock) return null;
  const options = { shouldDirty: true, shouldValidate: true };
  return (
    <Button
      onPress={() => {
        if (kind === "zoned" && zone.trim() === "" && labTimeZone) {
          setValue("timeZone", labTimeZone, options);
        }
        const { day, time } = clock();
        setValue("collectedDate", day, options);
        setValue("collectedTime", time, options);
      }}
    >
      <CalendarClock aria-hidden="true" />
      Set date and time to now
    </Button>
  );
}
