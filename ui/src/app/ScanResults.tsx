import { Children, type ReactNode } from "react";
import { Link } from "react-router";
import { patientPath, subjectName } from "@/features/accessioning/subjects";
import { containerLookupPath } from "@/features/analytics/paths";
import type { CommandError } from "@/generated/CommandError";
import styles from "./AppShell.module.css";
import { hasMatches, PATIENT_SHOWN, type ScanMatches } from "./scanSearch";

interface ScanResultsProps {
  outcome:
    | { kind: "matches"; text: string; matches: ScanMatches }
    | { kind: "error"; error: CommandError };
  onClose: () => void;
}

/** What the top-bar search found, grouped by kind, or why it shows nothing. */
export function ScanResults({ outcome, onClose }: ScanResultsProps) {
  if (outcome.kind === "error") {
    return (
      <p role="alert" className={styles.scanNote}>
        The search could not be completed. {outcome.error.message}
      </p>
    );
  }
  const { text, matches } = outcome;
  if (!hasMatches(matches)) {
    return (
      <p className={styles.scanNote}>No accession, container, patient or order matched “{text}”.</p>
    );
  }
  const { accessions, orders, containers, patients, morePatients } = matches;
  return (
    <>
      <h2 className={styles.scanTitle}>Matches for “{text}”</h2>
      <Group title="Accessions">
        {accessions.map((hit) => (
          <Item key={hit.accessionId} to={`/accessions/${hit.accessionId}`} onClose={onClose}>
            {hit.accessionNumber} <small>{hit.patient}</small>
          </Item>
        ))}
      </Group>
      <Group title="Orders">
        {orders.map((hit) => (
          <Item key={hit.orderId} to={`/orders/${hit.orderId}`} onClose={onClose}>
            {hit.placerOrderId}{" "}
            <small>
              {hit.patient} · {hit.clientName}
            </small>
          </Item>
        ))}
      </Group>
      <Group title="Containers">
        {containers.map((hit) => (
          <Item key={hit.labelCode} to={containerLookupPath(hit.labelCode)} onClose={onClose}>
            {hit.labelCode} {hit.accessionNumber && <small>{hit.accessionNumber}</small>}
          </Item>
        ))}
      </Group>
      <Group title="Patients">
        {patients.map((subject) => (
          <Item key={subject.subjectId} to={patientPath(subject.subjectId)} onClose={onClose}>
            {subjectName(subject)} <small>{subject.birthDate}</small>
          </Item>
        ))}
        {morePatients && (
          <li className={styles.scanMore}>
            More than {PATIENT_SHOWN} patients match. Type more of the name or identifier.
          </li>
        )}
      </Group>
    </>
  );
}

/** One kind of match; a kind with no matches is left out. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  if (Children.toArray(children).length === 0) return null;
  return (
    <section aria-label={title} className={styles.scanGroup}>
      <h3 className={styles.scanGroupTitle}>{title}</h3>
      <ul className={styles.scanList}>{children}</ul>
    </section>
  );
}

function Item({ to, onClose, children }: { to: string; onClose: () => void; children: ReactNode }) {
  return (
    <li>
      <Link to={to} onClick={onClose} className={styles.scanLink}>
        {children}
      </Link>
    </li>
  );
}
