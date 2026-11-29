import { useRef } from "react";
import { Tooltip, TooltipTriggerStateContext, VisuallyHidden } from "react-aria-components";
import type { OrderSummary } from "@/generated/OrderSummary";
import tooltipStyles from "@/lib/cellTooltip.module.css";
import { useCellTooltip } from "@/lib/useCellTooltip";
import styles from "./OrderedTests.module.css";

/** The tooltip title: "1 test ordered", "4 tests ordered". */
const testsOrdered = (count: number) => `${count} ${count === 1 ? "test" : "tests"} ordered`;

/**
 * The tests of an order, in the order first ordered: identical tests (same code and name) are
 * listed once with how many times they were ordered, `Name (CODE) × 4`; one ordered once keeps
 * its own plain line (#4960).
 */
function groupTests(order: OrderSummary): { text: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const test of order.orderedTests) {
    const text = `${test.name} (${test.code})`;
    counts.set(text, (counts.get(text) ?? 0) + 1);
  }
  return [...counts].map(([text, count]) => ({ text, count }));
}

/**
 * The order's test count, marked as hoverable; hovering it or focusing its cell lists the
 * ordered tests, one per line with name and code (#4747), identical ones once with their
 * count. Screen readers hear the list with the cell.
 */
export function OrderedTests({ order }: { order: OrderSummary }) {
  const ref = useRef<HTMLSpanElement>(null);
  const state = useCellTooltip(ref);
  const title = testsOrdered(order.itemCount);
  const tests = groupTests(order);
  const spoken = tests.map(({ text, count }) => (count > 1 ? `${text} × ${count}` : text));
  return (
    <>
      <span
        ref={ref}
        aria-hidden="true"
        className={tooltipStyles.trigger}
        onPointerEnter={() => state.open()}
        onPointerLeave={() => state.close()}
      >
        {order.itemCount}
      </span>
      <VisuallyHidden>{`${title}: ${spoken.join("; ")}`}</VisuallyHidden>
      <TooltipTriggerStateContext.Provider value={state}>
        <Tooltip triggerRef={ref} placement="bottom end" className={tooltipStyles.tooltip}>
          <div className={styles.title}>{title}</div>
          <ul className={styles.tests}>
            {tests.map(({ text, count }) => (
              <li key={text}>
                <span>{text}</span>
                {count > 1 && (
                  <>
                    {" "}
                    <strong className={styles.count}>× {count}</strong>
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
