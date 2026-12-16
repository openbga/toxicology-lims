import { useNavigate } from "react-router";
import { Button } from "@/components/Button";
import { DetailPanel } from "@/components/DetailPanel";
import { Facts } from "@/components/Facts";
import { QueryContent } from "@/components/QueryContent";
import { Timestamp } from "@/components/Timestamp";
import type { SubjectSummary } from "@/generated/SubjectSummary";
import type { SubjectView } from "@/generated/SubjectView";
import { useHasCapability } from "@/lib/commands";
import { useFormatBirthDate } from "@/lib/format";
import type { OpenRecord } from "@/lib/openRecord";
import { useRecordQuery } from "@/lib/recordQuery";
import { GET_SUBJECT } from "../contract";
import { IdentityHoldBadge } from "../IdentityHoldBadge";
import { identifierText, newOrderPath, orNotRecorded, patientPath, subjectName } from "../subjects";
import { PatientOrders } from "./PatientOrders";
import { NO_PORTAL_EMAIL } from "./portalEmail";

interface PatientPanelProps {
  subject: SubjectSummary;
  record: OpenRecord;
}

/**
 * One patient beside the directory: identity hold, identifiers, portal email, when the record
 * was made and the latest orders. Opening it reads the patient, an audited access, like the
 * patient's page; people with `enter_orders` can order from here. Corrections and the rest of the
 * record stay on the page.
 */
export function PatientPanel({ subject, record }: PatientPanelProps) {
  const navigate = useNavigate();
  const canEnterOrders = useHasCapability("enter_orders");
  const formatBirthDate = useFormatBirthDate();
  const detail = useRecordQuery<SubjectView>(GET_SUBJECT, {
    input: { subjectId: subject.subjectId },
  });
  return (
    <DetailPanel
      identifier={subjectName(subject)}
      status={<IdentityHoldBadge count={subject.openIdentityHolds} />}
      subtitle={`${formatBirthDate(subject.birthDate)} · ${orNotRecorded(subject.administrativeSex)}`}
      pageHref={patientPath(subject.subjectId)}
      actions={
        canEnterOrders && (
          <Button variant="primary" onPress={() => navigate(newOrderPath(subject.subjectId))}>
            New order
          </Button>
        )
      }
      onClose={record.close}
      onPrevious={record.previous}
      onNext={record.next}
    >
      <QueryContent query={detail} what="patient">
        {(data) => (
          <Facts
            items={[
              { label: "Identifiers", value: identifierText(subject.identifiers) },
              { label: "Patient portal", value: data.email?.address ?? NO_PORTAL_EMAIL },
              {
                label: "Recorded",
                value: data.assertions[0] ? (
                  <Timestamp short value={data.assertions[0].assertedAt} />
                ) : (
                  "Not recorded"
                ),
              },
            ]}
          />
        )}
      </QueryContent>
      {canEnterOrders && <PatientOrders subjectId={subject.subjectId} />}
    </DetailPanel>
  );
}
