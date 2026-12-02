import { type ReactNode, useRef } from "react";
import { Tooltip, TooltipTriggerStateContext, VisuallyHidden } from "react-aria-components";
import tooltipStyles from "@/lib/cellTooltip.module.css";
import { useCellTooltip } from "@/lib/useCellTooltip";
import styles from "./TestsTooltip.module.css";

/** A test or panel as a list names it. */
export interface TestRef {
  code: string;
  name: string;
}

/** The tooltip title: "1 test ordered", "4 tests ordered". */
const testsOrdered = (count: number) => `${count} ${count === 1 ? "test" : "tests"} ordered`;

/**
 * The tests of an order, in the order first ordered: identical tests (same code and name) are
 * listed once with how many times they were ordered, `Name (CODE) × 4`; one ordered once keeps
 * its own plain line (#4960).
 */
function groupTests(tests: readonly TestRef[]): { text: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const test of tests) {
    const text = `${test.name} (${test.code})`;
    counts.set(text, (counts.get(text) ?? 0) + 1);
  }
  return [...counts].map(([text, count]) => ({ text, count }));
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
  const spoken = grouped.map(({ text, count: times }) => (times > 1 ? `${text} × ${times}` : text));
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
            {grouped.map(({ text, count: times }) => (
              <li key={text}>
                <span>{text}</span>
                {times > 1 && (
                  <>
                    {" "}
                    <strong className={styles.count}>× {times}</strong>
                  </>
                )}
              </li>
            ))}
          </ul>
        </Tooltip>
      </TooltipTriggerStateContext.Provider>
    </>
  );
}
