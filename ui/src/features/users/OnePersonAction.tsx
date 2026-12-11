import { useState } from "react";
import { Dialog, DialogTrigger, Popover, Button as RacButton } from "react-aria-components";
import { Link } from "react-router";
import { Button } from "@/components/Button";
import { ReasonField } from "@/components/ReasonField";
import { StatusBadge } from "@/components/StatusBadge";
import { GET_SEPARATION_POLICY } from "@/features/operations/contract";
import type { DesignateOnePersonLaboratoryInput } from "@/generated/DesignateOnePersonLaboratoryInput";
import type { RoleInfo } from "@/generated/RoleInfo";
import type { SeparationPolicyView } from "@/generated/SeparationPolicyView";
import type { SessionInfo } from "@/generated/SessionInfo";
import type { UserSummary } from "@/generated/UserSummary";
import { CommandDialog } from "@/lib/CommandDialog";
import { CURRENT_SESSION, useCommandQuery } from "@/lib/commands";
import { AuthenticationField } from "@/lib/securityKeyAuthenticationField";
import { DESIGNATE_ONE_PERSON_LABORATORY, LIST_USERS } from "./contract";
import styles from "./users.module.css";

/** What the Users page says about the one-person setup (ADR 0015), for whoever may change it. */
export type OnePersonStatus = "offer" | "in-place" | null;

/**
 * Whether the signed-in account administrator is the laboratory's only active account:
 * `"offer"` while the account lacks a role or a rule is still strict (Set up for one person
 * has something to change), `"in-place"` when it has every role and every separation-of-duties
 * rule is allowed, and `null` otherwise. Presentation only: the engine refuses the action
 * while another account is active.
 */
export function useOnePersonStatus(users: readonly UserSummary[] | undefined): OnePersonStatus {
  const session = useCommandQuery<SessionInfo | null>(CURRENT_SESSION).data;
  const roles = useCommandQuery<RoleInfo[]>("list_roles").data;
  const policy = useCommandQuery<SeparationPolicyView>(GET_SEPARATION_POLICY).data;
  const active = users?.filter((user) => user.status === "active") ?? [];
  const onlyActive = active.length === 1 && active[0]?.userId === session?.userId;
  if (!onlyActive || !session?.capabilities.includes("manage_users")) return null;
  const hasAllRoles = Boolean(
    roles?.length && roles.every((role) => active[0]?.roles.includes(role.code)),
  );
  const policyAllows = policy && Object.values(policy.values).every(Boolean);
  // Nothing left for the action to change: say so instead of offering it.
  return hasAllRoles && policyAllows ? "in-place" : "offer";
}

/**
 * The "One-person laboratory" status under the page title once the laboratory is set up for one
 * person (#5129). Press it to read what it means and to reach the rules in Operations settings.
 */
export function OnePersonBadge() {
  return (
    <DialogTrigger>
      <RacButton className={styles.badgeButton}>
        <StatusBadge tone="info">One-person laboratory</StatusBadge>
      </RacButton>
      <Popover placement="bottom start" className={styles.notice}>
        <Dialog aria-label="About the one-person laboratory" className={styles.noticeBody}>
          <p>
            You are the only active account, and this laboratory lets one person approve and release
            their own work. The audit trail marks each case. The separation-of-duties rules can be
            changed in <Link to="/operations/settings">Operations settings</Link>.
          </p>
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

/** "Set up for one person", a page action while there is something for it to change. */
export function OnePersonAction() {
  const [isOpen, setOpen] = useState(false);
  return (
    <>
      <Button onPress={() => setOpen(true)}>Set up for one person</Button>
      {isOpen && <OnePersonDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function OnePersonDialog({ onClose }: { onClose: () => void }) {
  return (
    <CommandDialog<{ reason: string; password: string }, DesignateOnePersonLaboratoryInput>
      title="Set up for one person"
      submitLabel="Set up for one person"
      command={{
        name: DESIGNATE_ONE_PERSON_LABORATORY,
        invalidates: [CURRENT_SESSION, LIST_USERS, "get_separation_policy"],
      }}
      defaultValues={{ reason: "", password: "" }}
      toInput={({ reason, password }) => ({ reason: reason.trim(), password })}
      successTitle="Your account now has every role"
      onClose={onClose}
    >
      <p>
        For a laboratory you run alone. Your account gets every role, and the laboratory allows one
        person to approve configuration they wrote, release reports whose results they reviewed and
        verify destinations they created. The app asks you to confirm each time, and the audit trail
        marks each one. A quality manager can change this later in Operations settings.
      </p>
      <ReasonField />
      <AuthenticationField />
    </CommandDialog>
  );
}
