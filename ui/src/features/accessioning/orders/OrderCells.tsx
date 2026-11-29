import { Fragment, useContext } from "react";
import { VisuallyHidden } from "react-aria-components";
import { Link } from "react-router";
import type { OrderSummary } from "@/generated/OrderSummary";
import { formatShortReceived, LabTimeZoneContext, useFormatTime } from "@/lib/format";
import { subjectName } from "../subjects";
import styles from "./OrderCells.module.css";

export const patientName = (order: OrderSummary) =>
  subjectName({ familyName: order.patientFamilyName, givenNames: order.patientGivenNames });

/** Nothing to show: a gray dash, said as `meaning` to screen readers. */
function None({ meaning }: { meaning: string }) {
  return (
    <>
      <span aria-hidden="true" className={styles.none}>
        —
      </span>
      <VisuallyHidden>{meaning}</VisuallyHidden>
    </>
  );
}

/** When the order came in, short, with the clinic's order number under it when supplied. */
export function ReceivedCell({ order }: { order: OrderSummary }) {
  const zone = useContext(LabTimeZoneContext);
  const formatTime = useFormatTime();
  return (
    <>
      <time
        dateTime={order.receivedAt}
        title={formatTime(order.receivedAt)}
        className={styles.line}
      >
        {formatShortReceived(order.receivedAt, zone, new Date())}
      </time>
      {order.placerOrderId !== null && <span className={styles.detail}>{order.placerOrderId}</span>}
    </>
  );
}

/**
 * The patient, with the birth date and each identifier (`MR HL7-00001`) under the name. The
 * name is styled as a link, as the row it belongs to opens the order.
 */
export function PatientCell({ order }: { order: OrderSummary }) {
  const identifiers = order.patientIdentifiers.map(
    (identifier) => `${identifier.identifierType} ${identifier.value}`,
  );
  return (
    <>
      <span className={styles.name}>{patientName(order)}</span>
      <span className={styles.detail}>{[order.patientBirthDate, ...identifiers].join(" · ")}</span>
    </>
  );
}

/** Each accession linked to its page with its container under it, or a dash before receipt. */
export function AccessionCell({ order }: { order: OrderSummary }) {
  if (order.accessions.length === 0) return <None meaning="Not received yet" />;
  // The engine lists each accession's primary container in accession order.
  const paired = order.sampleBarcodes.length === order.accessions.length;
  return (
    <>
      {order.accessions.map((accession, index) => (
        <Fragment key={accession.accessionId}>
          <Link to={`/accessions/${accession.accessionId}`} className={styles.line}>
            {accession.accessionNumber}
          </Link>
          {paired && <span className={styles.detail}>{order.sampleBarcodes[index]}</span>}
        </Fragment>
      ))}
      {!paired && order.sampleBarcodes.length > 0 && (
        <span className={styles.detail}>{order.sampleBarcodes.join("; ")}</span>
      )}
    </>
  );
}
