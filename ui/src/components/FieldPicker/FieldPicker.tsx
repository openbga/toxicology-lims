import { CalendarDays, Clock } from "lucide-react";
import { type ReactNode, type RefObject, useState } from "react";
import { Button, Dialog, DialogTrigger, Popover } from "react-aria-components";
import { DateCalendar } from "./DateCalendar";
import styles from "./FieldPicker.module.css";
import { TimePanel } from "./TimePanel";

/** Called with the picked value in the field's own text format. */
type Pick = (value: string) => void;

/** The icon button inside a text field and the popover it opens. */
function PickerTrigger({
  label,
  icon,
  anchorRef,
  placement = "bottom end",
  children,
}: {
  label: string;
  icon: ReactNode;
  anchorRef?: RefObject<HTMLElement | null> | undefined;
  placement?: "bottom end" | "bottom start";
  children: (close: () => void) => ReactNode;
}) {
  const [isOpen, setOpen] = useState(false);
  return (
    <DialogTrigger isOpen={isOpen} onOpenChange={setOpen}>
      <Button aria-label={label} className={styles.trigger}>
        {icon}
      </Button>
      <Popover placement={placement} triggerRef={anchorRef} className={styles.popover}>
        <Dialog aria-label={label} className={styles.dialog}>
          {children(() => setOpen(false))}
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

/**
 * A calendar that fills a `YYYY-MM-DD` field. Days after `latest` (`YYYY-MM-DD`) can't be
 * picked; `today` adds a Today action. The field still takes typed dates, which its own
 * validation checks.
 */
export function DatePickerButton({
  label,
  latest,
  today,
  onPick,
}: {
  label: string;
  latest?: string | undefined;
  today?: string | undefined;
  onPick: Pick;
}) {
  return (
    <PickerTrigger label={label} icon={<CalendarDays aria-hidden="true" />}>
      {(close) => (
        <DateCalendar
          label={label}
          latest={latest}
          today={today}
          onPick={(value) => {
            onPick(value);
            close();
          }}
        />
      )}
    </PickerTrigger>
  );
}

/**
 * A panel that fills an `HH:MM` field: Hour and Minute boxes, Now (the site's clock, when
 * `clock` is given), Cancel and Set. With `capAtNow` the boxes stop at the clock's time.
 * `anchorRef` opens the panel below that element instead of below the button.
 */
export function TimePickerButton({
  label,
  title = label,
  value,
  clock,
  capAtNow,
  anchorRef,
  onPick,
}: {
  label: string;
  title?: string;
  value: string;
  clock?: () => string;
  capAtNow?: boolean;
  anchorRef?: RefObject<HTMLElement | null>;
  onPick: Pick;
}) {
  return (
    <PickerTrigger
      label={label}
      icon={<Clock aria-hidden="true" />}
      anchorRef={anchorRef}
      placement={anchorRef ? "bottom start" : "bottom end"}
    >
      {(close) => (
        <TimePanel
          title={title}
          value={value}
          clock={clock}
          capAtNow={capAtNow}
          onCancel={close}
          onSet={(next) => {
            onPick(next);
            close();
          }}
        />
      )}
    </PickerTrigger>
  );
}
