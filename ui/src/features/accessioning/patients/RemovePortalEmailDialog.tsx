import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ErrorState } from "@/components/ErrorState";
import { useToast } from "@/components/Toast";
import type { SetSubjectEmail } from "@/generated/SetSubjectEmail";
import type { SubjectEmailSet } from "@/generated/SubjectEmailSet";
import { useCommandMutation } from "@/lib/commands";

/**
 * Asks before the patient's portal email is removed: without it nothing more goes to the
 * portal, so removing it is never done by clearing a field by mistake. Results already sent
 * stay in the portal.
 */
export function RemovePortalEmailDialog({
  subjectId,
  expectedRevision,
  patientName,
  onClose,
}: {
  subjectId: string;
  expectedRevision: number;
  patientName: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const remove = useCommandMutation<SubjectEmailSet, { input: SetSubjectEmail }>(
    "set_subject_email",
    { invalidates: ["get_subject"] },
  );
  return (
    <ConfirmDialog
      title="Remove the portal email?"
      isOpen
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      confirmLabel="Remove email"
      isPending={remove.isPending}
      onConfirm={() =>
        remove.mutate(
          { input: { subjectId, expectedRevision, email: null } },
          {
            onSuccess: () => {
              toast.show({ tone: "success", title: "Email removed" });
              onClose();
            },
          },
        )
      }
    >
      <p>
        {`Remove the portal email of ${patientName}? New results will not be sent to the patient portal. Results already sent stay in the portal.`}
      </p>
      {remove.error && <ErrorState title="Not removed" error={remove.error} />}
    </ConfirmDialog>
  );
}
