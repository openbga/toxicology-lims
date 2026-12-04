import { useState } from "react";
import { Link } from "react-router";
import { Button } from "@/components/Button";
import { Facts } from "@/components/Facts";
import { TextInput } from "@/components/FormFields";
import { Section } from "@/components/Section";
import { Timestamp } from "@/components/Timestamp";
import type { SetSubjectEmail } from "@/generated/SetSubjectEmail";
import type { SubjectEmailSet } from "@/generated/SubjectEmailSet";
import type { SubjectView } from "@/generated/SubjectView";
import { CommandDialog } from "@/lib/CommandDialog";
import { optionalText } from "@/lib/choices";
import { useHasCapability } from "@/lib/commands";
import { subjectName } from "../subjects";
import { NO_PORTAL_EMAIL, PORTAL_EMAIL_CONSENT, validatePortalEmail } from "./portalEmail";
import { RemovePortalEmailDialog } from "./RemovePortalEmailDialog";

/**
 * The patient's email for the LIMSiq Patient Portal: the patient's consent to portal delivery.
 * Changing it keeps the earlier value in the patient's history; removing it asks first, and the
 * section says who recorded the email and when.
 */
export function PatientEmailSection({ subject }: { subject: SubjectView }) {
  const canEdit = useHasCapability("enter_orders");
  const canAudit = useHasCapability("view_audit");
  const [editing, setEditing] = useState<SubjectView | null>(null);
  const [removing, setRemoving] = useState(false);
  const email = subject.email;
  const current = subject.assertions.at(-1);
  return (
    <Section
      title="Patient portal"
      actions={
        canEdit && (
          <>
            <Button onPress={() => setEditing(subject)}>
              {email ? "Change email" : "Add email"}
            </Button>
            {email && <Button onPress={() => setRemoving(true)}>Remove email</Button>}
          </>
        )
      }
    >
      <Facts
        items={[
          { label: "Email", value: email ? email.address : NO_PORTAL_EMAIL },
          ...(email
            ? [
                {
                  label: "Recorded",
                  value: (
                    <>
                      <Timestamp short value={email.recordedAt} />
                      {email.recordedByDisplay ? ` by ${email.recordedByDisplay}` : ""}
                    </>
                  ),
                },
              ]
            : []),
        ]}
      />
      {canAudit && (
        <Link
          to={`/audit?${new URLSearchParams({ recordType: "subject", recordId: subject.id, action: "identity.set_email" })}`}
        >
          View in audit trail
        </Link>
      )}
      {removing && current && (
        <RemovePortalEmailDialog
          subjectId={subject.id}
          expectedRevision={subject.revision}
          patientName={subjectName(current)}
          onClose={() => setRemoving(false)}
        />
      )}
      {editing && (
        <CommandDialog<{ email: string }, SetSubjectEmail, SubjectEmailSet>
          title={email ? "Change patient email" : "Add patient email"}
          submitLabel="Save email"
          command={{ name: "set_subject_email", invalidates: ["get_subject"] }}
          defaultValues={{ email: email?.address ?? "" }}
          toInput={(values) => ({
            subjectId: editing.id,
            expectedRevision: editing.revision,
            email: optionalText(values.email),
          })}
          successTitle={(_, result) => (result.hasEmail ? "Email saved" : "Email removed")}
          onClose={() => setEditing(null)}
        >
          <TextInput
            name="email"
            label="Email"
            info={PORTAL_EMAIL_CONSENT}
            description={
              email ? "To stop sending results to the portal, use Remove email." : undefined
            }
            isRequired
            requiredMessage={email ? "Enter an email, or use Remove email." : "Enter an email."}
            validate={validatePortalEmail}
            autoFocus
          />
        </CommandDialog>
      )}
    </Section>
  );
}
