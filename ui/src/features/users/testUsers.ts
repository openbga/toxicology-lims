import type { RoleInfo } from "@/generated/RoleInfo";
import type { SessionInfo } from "@/generated/SessionInfo";
import type { UserSummary } from "@/generated/UserSummary";

/** Synthetic roles and users for the user administration tests. */
export const TEST_ROLES: RoleInfo[] = [
  {
    code: "administrator",
    label: "Administrator",
    description: "Manages users and configuration.",
    capabilities: ["manage_users", "manage_configuration"],
    assignable: true,
  },
  {
    code: "analyst",
    label: "Analyst",
    description: "Runs analyses on the instruments.",
    capabilities: ["perform_analysis"],
    assignable: true,
  },
  {
    code: "auditor",
    label: "Auditor",
    description: "Reviews the audit trail.",
    capabilities: ["view_audit"],
    assignable: true,
  },
  {
    code: "releaser",
    label: "Authorized releaser",
    description: "Releases and corrects reports.",
    capabilities: ["release_reports"],
    assignable: false,
  },
];

export const ADMIN: UserSummary = {
  userId: "00000000-0000-7000-8000-000000000101",
  username: "admin",
  displayName: "Test Administrator",
  status: "active",
  roles: ["administrator"],
  authenticationMethod: "password_totp",
  mfaEnrolled: true,
  lockedOut: false,
  lockedUntil: null,
  revision: 3,
  createdAt: "2026-10-01T09:00:00Z",
  createdBy: null,
  createdByDisplay: null,
  lastSignInAt: "2026-11-29T08:15:00Z",
  rolesChangedBy: null,
  rolesChangedByDisplay: null,
  rolesChangedAt: "2026-10-01T09:00:00Z",
  // The signed-in administrator's own account: no roles or reset, and the only active
  // administrator cannot be disabled.
  allowedActions: [],
};

export const ANALYST: UserSummary = {
  userId: "00000000-0000-7000-8000-000000000102",
  username: "analyst",
  displayName: "Test Analyst",
  status: "active",
  roles: ["analyst"],
  authenticationMethod: "password_totp",
  mfaEnrolled: false,
  lockedOut: true,
  lockedUntil: "2026-11-30T14:15:00Z",
  revision: 1,
  createdAt: "2026-10-02T09:00:00Z",
  createdBy: ADMIN.userId,
  createdByDisplay: "Test Administrator",
  lastSignInAt: null,
  rolesChangedBy: ADMIN.userId,
  rolesChangedByDisplay: "Test Administrator",
  rolesChangedAt: "2026-10-02T09:00:00Z",
  allowedActions: ["set_user_roles", "unlock_user", "reset_user_credentials", "disable_user"],
};

export const FORMER: UserSummary = {
  userId: "00000000-0000-7000-8000-000000000103",
  username: "former",
  displayName: "Test Former Analyst",
  status: "disabled",
  roles: [],
  authenticationMethod: "password_totp",
  mfaEnrolled: true,
  lockedOut: false,
  lockedUntil: null,
  revision: 5,
  createdAt: "2026-10-03T09:00:00Z",
  createdBy: ADMIN.userId,
  createdByDisplay: "Test Administrator",
  lastSignInAt: "2026-11-01T10:00:00Z",
  rolesChangedBy: ADMIN.userId,
  rolesChangedByDisplay: "Test Administrator",
  rolesChangedAt: "2026-11-02T10:00:00Z",
  allowedActions: ["set_user_roles", "enable_user", "reset_user_credentials"],
};

/** The signed-in administrator, as `current_session` answers. */
export const ADMIN_SESSION: SessionInfo = {
  userId: ADMIN.userId,
  username: ADMIN.username,
  displayName: ADMIN.displayName,
  roles: ["administrator"],
  roleLabels: ["Administrator"],
  capabilities: ["manage_users", "manage_configuration"],
  idleTimeoutSeconds: 900,
  locked: false,
};
