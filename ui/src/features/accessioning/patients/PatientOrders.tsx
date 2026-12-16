import { useContext } from "react";
import { Link } from "react-router";
import { StatusBadge } from "@/components/StatusBadge";
import type { OrderSummary } from "@/generated/OrderSummary";
import { useCommandQuery } from "@/lib/commands";
import { formatShortReceived, LabTimeZoneContext } from "@/lib/format";
import { LIST_ORDERS } from "../orders/contract";
import { listStatus, orderPath } from "../orders/orderColumns";
import styles from "./PatientPanel.module.css";

const SHOWN = 5;

/** What an order was for: its first tests by name, then how many more. */
function testsText(order: OrderSummary): string {
  const names = order.orderedTests.map((test) => test.name);
  const first = names.slice(0, 2).join(", ");
  return names.length > 2 ? `${first} +${names.length - 2}` : first;
}

/** The order's accession number once it has one, otherwise the clinic's order number. */
function orderTitle(order: OrderSummary): string {
  return order.accessions[0]?.accessionNumber ?? order.placerOrderId ?? "Order";
}

/** The patient's latest orders, newest first, each opening its order, with the full list one link away. */
export function PatientOrders({ subjectId }: { subjectId: string }) {
  const zone = useContext(LabTimeZoneContext);
  const orders = useCommandQuery<OrderSummary[]>(LIST_ORDERS, {
    input: {
      filter: "all",
      subjectId,
      limit: SHOWN + 1,
      beforeReceivedAt: null,
      beforeOrderId: null,
      search: null,
    },
  });
  const rows = orders.data?.slice(0, SHOWN) ?? [];
  const more = (orders.data?.length ?? 0) > SHOWN;
  return (
    <section aria-labelledby={`orders-${subjectId}`} className={styles.orders}>
      <div className={styles.ordersHeader}>
        <h3 id={`orders-${subjectId}`} className={styles.ordersTitle}>
          Orders
        </h3>
        {more && <Link to={`/orders?subjectId=${subjectId}`}>View all orders</Link>}
      </div>
      {orders.isError ? (
        <p className={styles.note}>The orders could not be loaded.</p>
      ) : orders.isPending ? (
        <p className={styles.note}>Loading orders…</p>
      ) : rows.length === 0 ? (
        <p className={styles.note}>No orders yet.</p>
      ) : (
        <ul className={styles.orderList}>
          {rows.map((order) => {
            const status = listStatus(order);
            return (
              <li key={order.orderId} className={styles.order}>
                <div className={styles.orderText}>
                  <Link to={orderPath(order.orderId)}>{orderTitle(order)}</Link>
                  <span className={styles.orderDetail}>
                    {[testsText(order), formatShortReceived(order.receivedAt, zone, new Date())]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
                <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
