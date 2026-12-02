import { ReasonConfirmDialog } from "@/components/ReasonConfirmDialog";
import type { ChangeUserStatusInput } from "@/generated/ChangeUserStatusInput";
import type { UserSummary } from "@/generated/UserSummary";
import { useCommandMutation } from "@/lib/commands";
import { LIST_USERS } from "./contract";

/**
 * Lets a person whose sign-in was locked after failed attempts try again at once, with a
 * reason for the audit trail (REQ-IDN-004, NFR-19). It changes no password and no role.
 */
export function UnlockUserDialog({ user, onClose }: { user: UserSummary; onClose: () => void }) {
  const unlock = useCommandMutation<UserSummary, { input: ChangeUserStatusInput }>("unlock_user", {
    invalidates: [LIST_USERS],
  });
  return (
    <ReasonConfirmDialog<ChangeUserStatusInput>
      title={`Unlock the sign-in of ${user.displayName}?`}
      confirmLabel="Unlock sign-in"
      variant="primary"
      command={unlock}
      input={(reason) => ({ userId: user.userId, expectedRevision: user.revision, reason })}
      successTitle={`Sign-in unlocked for ${user.displayName}`}
      onClose={onClose}
    >
      <p>
        {user.displayName} was locked out after failed sign-in attempts. Unlocking lets them try
        again now; their password, authenticator and roles stay as they are.
      </p>
    </ReasonConfirmDialog>
  );
}
