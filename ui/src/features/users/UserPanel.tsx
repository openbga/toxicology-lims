import { useState } from "react";
import { Button } from "@/components/Button";
import { DetailPanel } from "@/components/DetailPanel";
import { Facts } from "@/components/Facts";
import { type ActionItem, RecordActions } from "@/components/RowActions";
import { StatusBadge } from "@/components/StatusBadge";
import { ChangePasswordDialog } from "@/features/auth/ChangePasswordDialog";
import { SecurityKeysDialog } from "@/features/auth/SecurityKeysDialog";
import type { SessionInfo } from "@/generated/SessionInfo";
import type { UserSummary } from "@/generated/UserSummary";
import { useFormatTime } from "@/lib/format";
import type { OpenRecord } from "@/lib/openRecord";
import { Authenticator, authenticationLabel, LastSignIn, Lockout, StatusTag } from "./userColumns";
import styles from "./users.module.css";

interface UserPanelProps {
  user: UserSummary;
  roleNames: (user: UserSummary) => string;
  /** The actions the engine allows on this account; the first is the main one, unless destructive. */
  actions: readonly ActionItem[];
  /** The signed-in person's session when this is their own account, else `null`. */
  own: SessionInfo | null;
  record: OpenRecord;
}

/**
 * A person's name with the time, as `Test Administrator · 2026-11-20 10:00 UTC`. `unnamed` says
 * who did it when no account name is known, and "Not recorded" stands when nothing is known.
 */
function WhoAndWhen({
  name,
  at,
  unnamed,
}: {
  name: string | null;
  at: string | null;
  unnamed: string;
}) {
  const formatTime = useFormatTime();
  if (at === null) return "Not recorded";
  return `${name ?? unnamed} · ${formatTime(at)}`;
}

/**
 * One account in view mode: roles, status, sign-in state and the facts a periodic account
 * review needs (last sign-in, who created the account, who last changed its roles), and the
 * changes the engine allows. On one's own account it says that roles and reset need another
 * administrator and offers what a person may do for themselves: Change password (password
 * accounts) and Security keys, as in the user menu.
 */
export function UserPanel({ user, roleNames, actions, own, record }: UserPanelProps) {
  return (
    <DetailPanel
      identifier={user.displayName}
      status={
        <>
          <StatusTag user={user} />
          {own && <StatusBadge tone="info">You</StatusBadge>}
        </>
      }
      actions={actions.length > 0 && <RecordActions items={actions} />}
      onClose={record.close}
      onPrevious={record.previous}
      onNext={record.next}
    >
      {own && <OwnAccount user={user} session={own} />}
      <Facts
        items={[
          { label: "Username", value: user.username },
          { label: "Display name", value: user.displayName },
          { label: "Roles", value: roleNames(user) },
          { label: "Sign-in method", value: authenticationLabel(user) },
          { label: "Authenticator", value: <Authenticator user={user} /> },
          { label: "Sign-in lockout", value: <Lockout user={user} /> },
          { label: "Last sign-in", value: <LastSignIn user={user} /> },
          {
            label: "Created by",
            value: (
              <WhoAndWhen name={user.createdByDisplay} at={user.createdAt} unnamed="Not recorded" />
            ),
          },
          {
            label: "Roles last changed by",
            value: (
              <WhoAndWhen
                name={user.rolesChangedByDisplay}
                at={user.rolesChangedAt}
                unnamed="First-run setup"
              />
            ),
          },
        ]}
      />
    </DetailPanel>
  );
}

/** What the signed-in person may do for themselves, and what needs another administrator. */
function OwnAccount({ user, session }: { user: UserSummary; session: SessionInfo }) {
  const [dialog, setDialog] = useState<"password" | "keys" | null>(null);
  return (
    <>
      <p className={styles.panelNote}>
        Changing your own roles or resetting your sign-in needs another administrator.
      </p>
      <div className={styles.panelActions}>
        {user.authenticationMethod === "password_totp" && (
          <Button onPress={() => setDialog("password")}>Change password</Button>
        )}
        <Button onPress={() => setDialog("keys")}>Security keys</Button>
      </div>
      <ChangePasswordDialog isOpen={dialog === "password"} onClose={() => setDialog(null)} />
      {dialog === "keys" && (
        <SecurityKeysDialog session={session} onClose={() => setDialog(null)} />
      )}
    </>
  );
}
