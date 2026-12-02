import type { OrderSummary } from "@/generated/OrderSummary";
import { TestsTooltip } from "@/lib/TestsTooltip";

/**
 * The order's test count, marked as hoverable; hovering it or focusing its cell lists the
 * ordered tests (#4747), as `TestsTooltip` does.
 */
export function OrderedTests({ order }: { order: OrderSummary }) {
  return (
    <TestsTooltip tests={order.orderedTests} count={order.itemCount}>
      {order.itemCount}
    </TestsTooltip>
  );
}
