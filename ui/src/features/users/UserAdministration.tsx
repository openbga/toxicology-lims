import type { UseQueryResult } from "@tanstack/react-query";
import { useContext, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { DataGrid, type GridRowActions } from "@/components/DataGrid";
import { DetailLayout } from "@/components/DetailPanel";
import { FindCount, NoResults } from "@/components/FindField";
import { QueryContent } from "@/components/QueryContent";
import { Toolbar } from "@/components/Toolbar";
import { ChangeDisplayNameDialog } from "@/features/auth/ChangeDisplayNameDialog";
import type { CommandError } from "@/generated/CommandError";
import type { RoleInfo } from "@/generated/RoleInfo";
import type { SessionInfo } from "@/generated/SessionInfo";
import type { UserSummary } from "@/generated/UserSummary";
import { allowedActionItems } from "@/lib/allowedActions";
import { CURRENT_SESSION, useCommandQuery, useHasCapability } from "@/lib/commands";
import { LabTimeZoneContext, zoneName } from "@/lib/format";
import type { OpenRecord } from "@/lib/openRecord";
import { openRecordPanel } from "@/lib/openRecordPanel";
import { EditRolesDialog } from "./EditRolesDialog";
import { ResetCredentialsDialog } from "./ResetCredentialsDialog";
import { UnlockUserDialog } from "./UnlockUserDialog";
import { UserPanel } from "./UserPanel";
import { UserStatusDialog } from "./UserStatusDialog";
import { DIALOG_OF, USER_ACTIONS, type UserAction, type UserDialog } from "./userActions";
import { roleNamesOf, userColumns } from "./userColumns";
import { UserFilterControls, useUserFilters } from "./userFilters";

type Pending = { kind: UserDialog; userId: string } | null;

interface UserAdministrationProps {
  users: UseQueryResult<UserSummary[], CommandError>;
  roles: UseQueryResult<RoleInfo[], CommandError>;
  record: OpenRecord;
  /** Fetches the user list again, after a change was refused as stale. */
  onReload: () => void;
}

const getRowId = (user: UserSummary) => user.userId;
const NO_USERS: readonly UserSummary[] = [];
const NO_ROLES: readonly RoleInfo[] = [];

/**
 * The user directory, its side panel and the account actions. Each user carries the actions
 * the engine allows the signed-in person (`allowedActions`), so a menu or panel offers only
 * those; the engine still checks every command.
 */
export function UserAdministration({ users, roles, record, onReload }: UserAdministrationProps) {
  const [pending, setPending] = useState<Pending>(null);
  const session = useCommandQuery<SessionInfo | null>(CURRENT_SESSION).data ?? null;
  const userRows = users.data ?? NO_USERS;
  const roleRows = roles.data ?? NO_ROLES;
  const roleNames = useMemo(() => roleNamesOf(roleRows), [roleRows]);
  const ask = (action: UserAction, user: UserSummary) =>
    setPending({ kind: DIALOG_OF[action], userId: user.userId });
  return (
    <DetailLayout
      // Looked up in the latest list, so a dialog always sends the current revision.
      panel={
        roles.data &&
        openRecordPanel(record, userRows, getRowId, (open) => (
          <UserPanel
            user={open}
            roleNames={roleNames}
            actions={allowedActionItems(USER_ACTIONS, open.allowedActions, (id) => ask(id, open))}
            own={open.userId === session?.userId ? session : null}
            record={record}
          />
        ))
      }
    >
      <UserList users={users} roles={roles} record={record} ownId={session?.userId} ask={ask} />
      <UserDialogs
        pending={pending}
        users={userRows}
        roles={roleRows}
        onClose={() => setPending(null)}
        onReload={onReload}
      />
    </DetailLayout>
  );
}

interface UserListProps {
  users: UseQueryResult<UserSummary[], CommandError>;
  roles: UseQueryResult<RoleInfo[], CommandError>;
  record: OpenRecord;
  ownId: string | undefined;
  ask: (action: UserAction, user: UserSummary) => void;
}

/**
 * The row menu of each user: Open, the actions the engine allows on the account (Edit roles,
 * Unlock sign-in while locked, Reset sign-in, Disable or Enable user) and, for people who
 * may view the audit trail, View in audit trail.
 */
function useRowActions(record: OpenRecord, ask: UserListProps["ask"]): GridRowActions<UserSummary> {
  const navigate = useNavigate();
  const canAudit = useHasCapability("view_audit");
  return {
    label: (user) => user.username,
    hasItems: () => true,
    items: (user) => [
      { id: "open", label: "Open", onAction: () => record.open(user.userId, []) },
      ...allowedActionItems(USER_ACTIONS, user.allowedActions, (id) => ask(id, user)),
      ...(canAudit
        ? [
            {
              id: "audit",
              label: "View in audit trail",
              onAction: () =>
                navigate(
                  `/audit?${new URLSearchParams({ recordType: "user", recordId: user.userId })}`,
                ),
            },
          ]
        : []),
    ],
  };
}

/** Find, Status with counts, Role and the one grid, whose rows open the user's panel. */
function UserList({ users, roles, record, ownId, ask }: UserListProps) {
  const userRows = users.data ?? NO_USERS;
  const roleRows = roles.data ?? NO_ROLES;
  const filters = useUserFilters(userRows, roleRows);
  const timeZone = useContext(LabTimeZoneContext);
  const compact = record.openId !== null;
  const columns = useMemo(
    () => userColumns(roleRows, zoneName(new Date(), timeZone), ownId, compact),
    [roleRows, timeZone, ownId, compact],
  );
  const rowActions = useRowActions(record, ask);
  const { shown } = filters;
  return (
    <>
      <Toolbar
        variant="collection"
        count={
          users.data &&
          !users.isError && (
            <FindCount shown={shown.length} total={userRows.length} noun="users" one="user" />
          )
        }
      >
        <UserFilterControls filters={filters} roles={roleRows} />
      </Toolbar>
      <QueryContent
        query={users}
        what="users"
        loadingRows={8}
        empty={{
          when: (rows) => rows.length === 0,
          title: "No users yet",
          description: "Create the first user to give them access.",
        }}
      >
        {() => (
          <QueryContent query={roles} what="roles" loadingRows={8}>
            {() =>
              shown.length === 0 ? (
                <NoResults
                  noun="users"
                  query={filters.query}
                  onClear={() => (filters.query.trim() ? filters.setQuery("") : filters.clear())}
                />
              ) : (
                <DataGrid
                  label="Users"
                  columns={columns}
                  rows={shown}
                  getRowId={getRowId}
                  openRowId={record.openId}
                  onOrderChange={record.followOrder}
                  onRowAction={(user, order) => record.open(user.userId, order)}
                  // The panel carries the actions, so beside it the list drops the actions column.
                  rowActions={compact ? undefined : rowActions}
                  fill
                />
              )
            }
          </QueryContent>
        )}
      </QueryContent>
    </>
  );
}

interface UserDialogsProps {
  pending: Pending;
  users: readonly UserSummary[];
  roles: readonly RoleInfo[];
  onClose: () => void;
  onReload: () => void;
}

/** The one dialog asked for, looking the user up in the latest list so it sends the current revision. */
function UserDialogs({ pending, users, roles, onClose, onReload }: UserDialogsProps) {
  const target = users.find((user) => user.userId === pending?.userId);
  if (!pending || !target) return null;
  const reload = () => {
    onReload();
    onClose();
  };
  switch (pending.kind) {
    case "roles":
      return <EditRolesDialog user={target} roles={roles} onClose={onClose} onReload={reload} />;
    case "name":
      return (
        <ChangeDisplayNameDialog
          userId={target.userId}
          displayName={target.displayName}
          expectedRevision={target.revision}
          onClose={onClose}
        />
      );
    case "status":
      return <UserStatusDialog user={target} onClose={onClose} onReload={reload} />;
    case "unlock":
      return <UnlockUserDialog user={target} onClose={onClose} />;
    case "reset":
      return <ResetCredentialsDialog user={target} onClose={onClose} onReload={reload} />;
  }
}
