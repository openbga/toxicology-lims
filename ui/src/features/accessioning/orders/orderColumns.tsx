import type { DataGridColumn } from "@/components/DataGrid";
import { StatusBadge } from "@/components/StatusBadge";
import type { Tone } from "@/components/tones";
import type { OrderSummary } from "@/generated/OrderSummary";
import { orderStatus } from "./labels";
import { AccessionCell, PatientCell, patientName, ReceivedCell } from "./OrderCells";
import { OrderedTests } from "./OrderedTests";

export const orderPath = (orderId: string) => `/orders/${orderId}`;

const accessionNumbers = (order: OrderSummary) =>
  order.accessions.map((accession) => accession.accessionNumber).join(", ");

/**
 * Where the order is: not yet accepted, accepted and waiting for material, accepted with
 * specimens received, in testing (a specimen has been tested, and not every tested specimen
 * is reported yet), reported (every tested specimen has a report in effect), or rejected.
 */
export function listStatus(order: OrderSummary): { label: string; tone: Tone } {
  if (order.status === "received") return { label: "Received – not yet accepted", tone: "warning" };
  if (order.status === "rejected") return orderStatus("rejected");
  if (order.progress === "reported") return { label: "Reported", tone: "success" };
  if (order.progress === "in_testing") return { label: "In testing", tone: "info" };
  return order.accessions.length === 0
    ? { label: "Accepted – waiting for specimens", tone: "info" }
    : { label: "Accepted – specimens received", tone: "success" };
}

/**
 * The order of a laboratory's work in seven columns: when the order came in (its number under
 * it, the zone named once in the header), the patient (birth date and identifiers under the
 * name), the client, the tests, the accession with its container, open holds only, and where
 * the order is, last. Nothing supplied is a gray dash (#4960).
 */
export function orderColumns(zone: string): readonly DataGridColumn<OrderSummary>[] {
  return [
    {
      id: "received",
      header: `Order received (${zone})`,
      cell: (order) => <ReceivedCell order={order} />,
      sortValue: (order) => order.receivedAt,
      width: 150,
      wrap: true,
    },
    {
      id: "patient",
      header: "Patient",
      cell: (order) => <PatientCell order={order} />,
      sortValue: patientName,
      wrap: true,
    },
    {
      id: "client",
      header: "Client",
      cell: (order) => order.clientName,
      sortValue: (order) => order.clientName,
    },
    {
      id: "items",
      header: "Tests",
      cell: (order) => <OrderedTests order={order} />,
      sortValue: (order) => order.itemCount,
      width: 90,
    },
    {
      id: "accessions",
      header: "Accession · container",
      cell: (order) => <AccessionCell order={order} />,
      sortValue: accessionNumbers,
      wrap: true,
    },
    {
      id: "holds",
      header: "Holds",
      // Empty unless a hold is open.
      cell: (order) =>
        order.openHoldCount === 0 ? null : (
          <StatusBadge tone="hold">{`${order.openHoldCount} open`}</StatusBadge>
        ),
      sortValue: (order) => order.openHoldCount,
      width: 100,
    },
    {
      id: "status",
      header: "Status",
      cell: (order) => {
        const status = listStatus(order);
        return <StatusBadge tone={status.tone}>{status.label}</StatusBadge>;
      },
      sortValue: (order) => listStatus(order).label,
    },
  ];
}
