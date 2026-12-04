import { useContext } from "react";
import { Controller, useFormContext } from "react-hook-form";
import { DatePickerButton, TimePickerButton } from "@/components/FieldPicker";
import { TextField } from "@/components/TextField";
import { textFieldProps } from "@/lib/form";
import { calendarDayToday, LabTimeZoneContext, wallClockWithOffset } from "@/lib/format";
import styles from "./ObservedTimeInput.module.css";
/** Preserve fractional precision while converting an explicitly supplied offset to UTC. */
export function observedInstant(value: string): string | null {
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:\d{2})$/.exec(
    value.trim(),
  );
  if (!match) return null;
  const civil = new Date(`${match[1]}Z`);
  if (!Number.isFinite(civil.getTime()) || civil.toISOString().slice(0, 19) !== match[1])
    return null;
  const date = new Date(`${match[1]}${match[3]}`);
  if (!Number.isFinite(date.getTime())) return null;
  return date.toISOString().replace(/\.\d{3}Z$/, `.${(match[2] ?? "").padEnd(9, "0")}Z`);
}
export function ObservedTimeInput({
  name,
  label,
  required = false,
}: {
  name: string;
  label: string;
  required?: boolean;
}) {
  const { control, setValue } = useFormContext();
  const zone = useContext(LabTimeZoneContext);
  const today = calendarDayToday(new Date(), zone);
  /** The day, `HH:MM` and the rest (seconds, fraction, offset) already in the field, if any. */
  const parts = (value: string) => /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(.*)$/.exec(value.trim());
  const put = (text: string | null) => {
    if (text) setValue(name, text, { shouldDirty: true, shouldValidate: true });
  };
  /**
   * A new day keeps the typed time exactly as it is, with its seconds and offset; only an empty
   * field gets the laboratory's zone, as a midnight start the person then adjusts.
   */
  const pickDay = (day: string, value: string) => {
    const typed = parts(value);
    put(typed ? `${day}T${typed[2]}${typed[3]}` : wallClockWithOffset(day, "00:00", zone));
  };
  /** A new time keeps the typed day and offset; seconds and fraction restart at zero. */
  const pickTime = (time: string, value: string) => {
    const typed = parts(value);
    if (!typed) return put(wallClockWithOffset(today, time, zone));
    const offset = /(Z|[+-]\d{2}:\d{2})$/.exec(typed[3] ?? "")?.[1];
    put(
      offset
        ? `${typed[1]}T${time}:00${offset}`
        : wallClockWithOffset(typed[1] ?? today, time, zone),
    );
  };
  return (
    <Controller
      name={name}
      control={control}
      rules={{
        validate: (value: string) =>
          (!value.trim() && !required) ||
          observedInstant(value) !== null ||
          "Enter a valid ISO date/time with seconds and Z or a UTC offset.",
      }}
      render={(controller) => (
        <TextField
          {...textFieldProps(controller)}
          label={label}
          isRequired={required}
          description="As observed, with timezone: YYYY-MM-DDTHH:MM:SS-04:00 or UTC ending Z. No time is assumed."
          autoComplete="off"
          adornment={
            <span className={styles.pickers}>
              <DatePickerButton
                label={`Choose the ${label.toLowerCase()} date`}
                today={today}
                onPick={(day) => pickDay(day, controller.field.value)}
              />
              <TimePickerButton
                label={`Choose the ${label.toLowerCase()} time`}
                title={label}
                value={parts(controller.field.value)?.[2] ?? ""}
                onPick={(time) => pickTime(time, controller.field.value)}
              />
            </span>
          }
        />
      )}
    />
  );
}
