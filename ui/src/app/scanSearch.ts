import type { QueryClient } from "@tanstack/react-query";
import type { CommandError } from "@/generated/CommandError";
import type { ContainerLookup } from "@/generated/ContainerLookup";
import type { OrderSummary } from "@/generated/OrderSummary";
import type { SubjectSummary } from "@/generated/SubjectSummary";
import { containerLookupPath } from "@/lib/containerPath";
import { call } from "@/lib/ipc";

/** Most orders asked for; only exact accession, order and barcode matches are kept from them. */
const ORDER_LIMIT = 20;
/** Most patients shown. One more is asked for, to tell whether others matched. */
export const PATIENT_SHOWN = 5;

interface AccessionHit {
  accessionId: string;
  accessionNumber: string;
  patient: string;
}
interface OrderHit {
  orderId: string;
  placerOrderId: string;
  patient: string;
  clientName: string;
}
interface ContainerHit {
  labelCode: string;
  accessionNumber: string | null;
}

/** What the text matched, by kind of record. */
export interface ScanMatches {
  accessions: AccessionHit[];
  orders: OrderHit[];
  containers: ContainerHit[];
  patients: SubjectSummary[];
  /** More patients than shown match the text. */
  morePatients: boolean;
}

/** The capabilities the search may use; each kind is searched only where the session may read it. */
export interface ScanAccess {
  orders: boolean;
  patients: boolean;
  containers: boolean;
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function patientName(order: OrderSummary): string {
  return order.patientGivenNames
    ? `${order.patientFamilyName}, ${order.patientGivenNames}`
    : order.patientFamilyName;
}

/** The accession, order and container matches among the orders the engine's find returned. */
function matchOrders(text: string, orders: OrderSummary[]) {
  const accessions: AccessionHit[] = [];
  const found: OrderHit[] = [];
  const containers = new Map<string, ContainerHit>();
  for (const order of orders) {
    const patient = patientName(order);
    const accession = order.accessions.find((each) => same(each.accessionNumber, text));
    if (accession) accessions.push({ ...accession, patient });
    if (order.placerOrderId && same(order.placerOrderId, text)) {
      found.push({
        orderId: order.orderId,
        placerOrderId: order.placerOrderId,
        patient,
        clientName: order.clientName,
      });
    }
    for (const labelCode of order.sampleBarcodes.filter((code) => same(code, text))) {
      containers.set(labelCode, {
        labelCode,
        accessionNumber: order.accessions[0]?.accessionNumber ?? null,
      });
    }
  }
  return { accessions, orders: found, containers: [...containers.values()] };
}

/** A refusal or an unknown record is "no match" for that kind; anything else is a failure. */
async function tolerated<T>(read: Promise<T>, empty: T): Promise<T> {
  try {
    return await read;
  } catch (error) {
    const code = (error as CommandError).code;
    if (code === "forbidden" || code === "not_found") return empty;
    throw error;
  }
}

/**
 * Searches accession numbers, order numbers, container barcodes and patients for the typed text
 * with the engine's existing audited reads: the order find (`list_orders`), the patient
 * directory (`search_subjects`) and, when no accession, order or container matched exactly,
 * `find_container` (a lot's container belongs to no order).
 * Every search runs fresh, so each one is audited as its own read.
 */
export async function searchEverything(
  client: QueryClient,
  text: string,
  access: ScanAccess,
): Promise<ScanMatches> {
  const read = <T>(command: Parameters<typeof call>[0], input: object) =>
    client.fetchQuery({
      queryKey: [command, { input }, performance.now()],
      queryFn: () => call<T>(command, { input }),
      staleTime: 0,
      gcTime: 0,
    });
  const [orders, patients] = await Promise.all([
    access.orders
      ? tolerated(
          read<OrderSummary[]>("list_orders", {
            filter: "all",
            subjectId: null,
            limit: ORDER_LIMIT,
            beforeReceivedAt: null,
            search: text,
          }),
          [],
        )
      : [],
    access.patients
      ? tolerated(
          read<SubjectSummary[]>("search_subjects", { query: text, limit: PATIENT_SHOWN + 1 }),
          [],
        )
      : [],
  ]);
  const matches = matchOrders(text, orders);
  // A lot's container belongs to no order, so a single word nothing exact matched is also asked
  // as a barcode; a patient who matches part of it does not stop a scan from opening its container.
  const foundExact =
    matches.accessions.length + matches.orders.length + matches.containers.length > 0;
  if (!foundExact && access.containers && !/\s/.test(text)) {
    const lookup = await tolerated(
      read<ContainerLookup | null>("find_container", { labelCode: text }),
      null,
    );
    if (lookup) {
      matches.containers.push({
        labelCode: lookup.container.labelCode,
        accessionNumber: lookup.accessionNumber,
      });
    }
  }
  return {
    ...matches,
    patients: patients.slice(0, PATIENT_SHOWN),
    morePatients: patients.length > PATIENT_SHOWN,
  };
}

/**
 * The one record to open when exactly one accession, order or container matched the text
 * exactly. Patients that match only part of it do not make a scan ambiguous.
 */
export function onlyHit(matches: ScanMatches): string | null {
  const { accessions, orders, containers } = matches;
  if (accessions.length + orders.length + containers.length !== 1) return null;
  if (accessions[0]) return `/accessions/${accessions[0].accessionId}`;
  if (orders[0]) return `/orders/${orders[0].orderId}`;
  return containerLookupPath(containers[0]?.labelCode ?? "");
}

export function hasMatches(matches: ScanMatches): boolean {
  const { accessions, orders, containers, patients } = matches;
  return accessions.length + orders.length + containers.length + patients.length > 0;
}
