import { type ReactNode, useRef } from "react";
import { Tooltip, TooltipTriggerStateContext, VisuallyHidden } from "react-aria-components";
import type { ItemKind } from "@/generated/ItemKind";
import tooltipStyles from "@/lib/cellTooltip.module.css";
import { useCellTooltip } from "@/lib/useCellTooltip";
import styles from "./TestsTooltip.module.css";

/** A test or panel as a list names it. */
export interface TestRef {
  code: string;
  name: string;
  /** How it was ordered; with it a repeated test says how each time was ordered. */
  kind?: ItemKind;
}

/** The tooltip title: "1 test ordered", "4 tests ordered". */
const testsOrdered = (count: number) => `${count} ${count === 1 ? "test" : "tests"} ordered`;

/**
 * The tests of an order, in the order first ordered: identical tests (same code and name) are
 * listed once with how many times they were ordered, `Name (CODE) × 4`; one ordered once keeps
 * its own plain line (#4960).
 */
function groupTests(
  tests: readonly TestRef[],
): { text: string; count: number; how: string | null }[] {
  const groups = new Map<string, TestRef[]>();
  for (const test of tests) {
    const text = `${test.name} (${test.code})`;
    groups.set(text, [...(groups.get(text) ?? []), test]);
  }
  return [...groups].map(([text, same]) => ({
    text,
    count: same.length,
    how: same.length > 1 ? howOrdered(same) : null,
  }));
}

const HOW_ORDERED: readonly [ItemKind, string][] = [
  ["initial", "initial"],
  ["add_on", "add-on"],
  ["reflex", "reflex"],
];

/** "1 initial, 3 add-on": how many of the identical tests were ordered each way. */
function howOrdered(same: readonly TestRef[]): string | null {
  if (same.some((test) => test.kind === undefined)) return null;
  return HOW_ORDERED.flatMap(([kind, word]) => {
    const times = same.filter((test) => test.kind === kind).length;
    return times > 0 ? [`${times} ${word}`] : [];
  }).join(", ");
}

/**
 * `children`, marked as hoverable (a dotted underline), such as an order's test count or a
 * report's "+2 more"; hovering it or focusing its grid cell lists the `tests` ordered, one
 * per line with name and code (#4747), identical ones once with their count. Screen readers
 * hear the list with the cell. `count` is the number the title states.
 */
export function TestsTooltip({
  tests,
  count,
  children,
}: {
  tests: readonly TestRef[];
  count: number;
  children: ReactNode;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const state = useCellTooltip(ref);
  const title = testsOrdered(count);
  const grouped = groupTests(tests);
  const spoken = grouped.map(({ text, count: times, how }) =>
    times > 1 ? `${text} × ${times}${how ? ` (${how})` : ""}` : text,
  );
  return (
    <>
      <span
        ref={ref}
        aria-hidden="true"
        className={tooltipStyles.trigger}
        onPointerEnter={() => state.open()}
        onPointerLeave={() => state.close()}
      >
        {children}
      </span>
      <VisuallyHidden>{`${title}: ${spoken.join("; ")}`}</VisuallyHidden>
      <TooltipTriggerStateContext.Provider value={state}>
        <Tooltip triggerRef={ref} placement="bottom end" className={tooltipStyles.tooltip}>
          <div className={styles.title}>{title}</div>
          <ul className={styles.tests}>
            {grouped.map(({ text, count: times, how }) => (
              <li key={text}>
                <div className={styles.line}>
                  <span>{text}</span>
                  {times > 1 && (
                    <>
                      {" "}
                      <strong className={styles.count}>× {times}</strong>
                    </>
                  )}
                </div>
                {how && <div className={styles.how}>{how}</div>}
              </li>
            ))}
          </ul>
        </Tooltip>
      </TooltipTriggerStateContext.Provider>
    </>
  );
}
