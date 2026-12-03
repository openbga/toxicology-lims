import { ChevronDown, ChevronUp, Clock } from "lucide-react";
import { useState } from "react";
import { Button as AriaButton, Group, Input, Label, NumberField } from "react-aria-components";
import { Button } from "@/components/Button";
import styles from "./FieldPicker.module.css";

const pad = (value: number) => String(value).padStart(2, "0");
const parse = (time: string): [number, number] => {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  return [hour, minute];
};

/** One part of the time: a big box with its arrows above and below and its name under it. */
function Spinner({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <NumberField
      value={value}
      minValue={0}
      maxValue={max}
      onChange={(next) => Number.isNaN(next) || onChange(next)}
      formatOptions={{ minimumIntegerDigits: 2, useGrouping: false }}
      className={styles.spinner}
    >
      <Group className={styles.spinnerGroup}>
        <AriaButton
          slot="increment"
          aria-label={`Increase ${label.toLowerCase()}`}
          className={styles.trigger}
        >
          <ChevronUp aria-hidden="true" />
        </AriaButton>
        <Input className={styles.spinnerBox} />
        <AriaButton
          slot="decrement"
          aria-label={`Decrease ${label.toLowerCase()}`}
          className={styles.trigger}
        >
          <ChevronDown aria-hidden="true" />
        </AriaButton>
      </Group>
      <Label className={styles.spinnerLabel}>{label}</Label>
    </NumberField>
  );
}

/**
 * The panel of the time picker: Hour and Minute boxes that step with their arrows (holding
 * repeats), the mouse wheel or the keyboard, Now, Cancel and Set. `clock` reads the collection
 * site's clock (`HH:MM`); with `capAtNow` the boxes stop there, so a later time cannot be picked.
 */
export function TimePanel({
  title,
  value,
  clock,
  capAtNow,
  onSet,
  onCancel,
}: {
  title: string;
  value: string;
  clock?: (() => string) | undefined;
  capAtNow?: boolean | undefined;
  onSet: (value: string) => void;
  onCancel: () => void;
}) {
  const limit = capAtNow && clock ? parse(clock()) : ([23, 59] as const);
  const maxMinute = (hour: number) => (hour >= limit[0] ? limit[1] : 59);
  const [initial, setInitial] = useState<[number, number]>(() => {
    const [hour, minute] = /^\d{2}:\d{2}$/.test(value) ? parse(value) : [0, 0];
    const capped = Math.min(hour, limit[0]);
    return [capped, Math.min(minute, maxMinute(capped))];
  });
  const [hour, minute] = initial;
  const setHour = (next: number) => setInitial([next, Math.min(minute, maxMinute(next))]);
  const chosen = `${pad(hour)}:${pad(minute)}`;
  return (
    <div className={styles.timePanel}>
      <p className={styles.timeTitle}>{title}</p>
      <div className={styles.time}>
        <Spinner label="Hour" value={hour} max={limit[0]} onChange={setHour} />
        <span className={styles.timeColon} aria-hidden="true">
          :
        </span>
        <Spinner
          label="Minute"
          value={minute}
          max={maxMinute(hour)}
          onChange={(next) => setInitial([hour, next])}
        />
      </div>
      <div className={styles.timeActions}>
        {clock && (
          <Button
            onPress={() => {
              const [nowHour, nowMinute] = parse(clock());
              setInitial([nowHour, nowMinute]);
            }}
          >
            <Clock aria-hidden="true" />
            Now
          </Button>
        )}
        <Button onPress={onCancel}>Cancel</Button>
        <Button variant="primary" onPress={() => onSet(chosen)}>
          Set {chosen}
        </Button>
      </div>
    </div>
  );
}
