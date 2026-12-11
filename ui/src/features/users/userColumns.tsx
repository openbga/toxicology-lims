import { useContext } from "react";
import { VisuallyHidden } from "react-aria-components";
import type { DataGridColumn } from "@/components/DataGrid";
import { StatusBadge } from "@/components/StatusBadge";
import { Timestamp } from "@/components/Timestamp";
import type { RoleInfo } from "@/generated/RoleInfo";
import type { UserSummary } from "@/generated/UserSummary";
import { formatShortReceived, LabTimeZoneContext } from "@/lib/format";
import styles from "./users.module.css";

/** A user's roles as the engine's role labels, such as "Analyst, Auditor". */
function roleListOf(roles: readonly RoleInfo[]): (user: UserSummary) => string {
  const labels = new Map<string, string>(roles.map((role) => [role.code, role.label]));
  return (user) => user.roles.map((code) => labels.get(code) ?? code).join(", ") || "No roles";
}

/** Like `roleListOf`, but "All roles" for a user who holds every role the catalog has. */
export function roleNamesOf(roles: readonly RoleInfo[]): (user: UserSummary) => string {
  const list = roleListOf(roles);
  return (user) =>
    roles.length > 0 && roles.every((role) => user.roles.includes(role.code))
      ? "All roles"
      : list(user);
}

export function StatusTag({ user }: { user: UserSummary }) {
  return (
    <StatusBadge tone={user.status === "active" ? "success" : "neutral"}>
      {statusLabel(user)}
    </StatusBadge>
  );
}

const statusLabel = (user: UserSummary) => (user.status === "active" ? "Active" : "Disabled");

export const authenticationLabel = (user: UserSummary) =>
  user.authenticationMethod === "security_key" ? "Security key" : "Password + authenticator app";

export function Authenticator({ user }: { user: UserSummary }) {
  return user.mfaEnrolled ? (
    <StatusBadge tone="success">Set up</StatusBadge>
  ) : (
    <StatusBadge tone="warning">Not set up</StatusBadge>
  );
}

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

/** When a lock ends, as `14:15` for today and `1 Dec 14:15` for another day. */
function useLockEnd(): (lockedUntil: string) => string {
  const zone = useContext(LabTimeZoneContext);
  return (lockedUntil) => formatShortReceived(lockedUntil, zone, new Date()).replace(/^today /, "");
}

/** A dash while the username is not locked, else a red "Locked until 14:15". */
export function Lockout({ user }: { user: UserSummary }) {
  const lockEnd = useLockEnd();
  if (!user.lockedOut) return <None meaning="Not locked" />;
  return (
    <StatusBadge tone="danger">
      {user.lockedUntil ? `Locked until ${lockEnd(user.lockedUntil)}` : "Locked out"}
    </StatusBadge>
  );
}

/** The last sign-in, short; "Never" for an account nobody has signed in to yet. */
export function LastSignIn({ user }: { user: UserSummary }) {
  return user.lastSignInAt ? (
    <Timestamp short value={user.lastSignInAt} />
  ) : (
    <span className={styles.none}>Never</span>
  );
}

/** The username as the row's link, with the name under it unless it is the same text; "You" marks one's own. */
function UserCell({ user, isOwn }: { user: UserSummary; isOwn: boolean }) {
  return (
    <>
      <span className={styles.line}>
        <span className={styles.name}>{user.username}</span>
        {isOwn && <StatusBadge tone="info">You</StatusBadge>}
      </span>
      {user.displayName !== user.username && (
        <span className={styles.detail}>{user.displayName}</span>
      )}
    </>
  );
}

/**
 * The user grid's columns; role codes show as the engine's role labels. The user (username
 * with the person's name under it, and "You" on one's own account) replaces the separate
 * display name column. `zone` is named once in the Last sign-in header.
 */
export function userColumns(
  roles: readonly RoleInfo[],
  zone: string,
  ownId: string | undefined,
  /** Beside the side panel the list keeps only the columns that identify a user. */
  compact = false,
): DataGridColumn<UserSummary>[] {
  const roleNames = roleNamesOf(roles);
  const roleList = roleListOf(roles);
  const all: DataGridColumn<UserSummary>[] = [
    {
      id: "user",
      header: "User",
      cell: (user) => <UserCell user={user} isOwn={user.userId === ownId} />,
      sortValue: (user) => user.username,
      wrap: true,
    },
    {
      id: "roles",
      header: "Roles",
      cell: (user) => <span title={roleList(user)}>{roleNames(user)}</span>,
      sortValue: roleNames,
    },
    {
      id: "authentication",
      header: "Sign-in method",
      cell: authenticationLabel,
      sortValue: authenticationLabel,
    },
    {
      id: "mfa",
      header: "Authenticator",
      cell: (user) => <Authenticator user={user} />,
      sortValue: (user) => (user.mfaEnrolled ? 1 : 0),
      width: 150,
    },
    {
      id: "status",
      header: "Status",
      cell: (user) => <StatusTag user={user} />,
      sortValue: (user) => user.status,
      width: 130,
    },
    {
      id: "lockout",
      header: "Sign-in lockout",
      cell: (user) => <Lockout user={user} />,
      sortValue: (user) => (user.lockedOut ? 1 : 0),
      width: 190,
    },
    {
      id: "lastSignIn",
      header: `Last sign-in (${zone})`,
      cell: (user) => <LastSignIn user={user} />,
      sortValue: (user) => user.lastSignInAt ?? "",
    },
  ];
  if (!compact) return all;
  // Without a fixed width the columns share the list's width in equal parts.
  return all
    .filter((column) => COMPACT_COLUMNS.includes(column.id))
    .map((column) => ({ ...column, width: undefined }));
}

const COMPACT_COLUMNS = ["user", "status"];
