import type { OfferedAction } from "@/lib/allowedActions";

/** The commands a user's `allowedActions` can name. */
export type UserAction =
  | "set_user_roles"
  | "change_display_name"
  | "unlock_user"
  | "reset_user_credentials"
  | "enable_user"
  | "disable_user";

/**
 * The account actions in the order every menu and panel shows them. The engine names the ones
 * it allows the signed-in person on each account (`allowedActions`), so nothing is offered
 * that it would refuse; Enable user and Disable user are never both allowed.
 */
export const USER_ACTIONS: readonly OfferedAction<UserAction>[] = [
  { id: "set_user_roles", label: "Edit roles" },
  { id: "change_display_name", label: "Change display name" },
  { id: "unlock_user", label: "Unlock sign-in" },
  { id: "reset_user_credentials", label: "Reset sign-in" },
  { id: "enable_user", label: "Enable user" },
  { id: "disable_user", label: "Disable user", variant: "danger" },
];

/** The dialog each action opens. */
export type UserDialog = "roles" | "name" | "status" | "reset" | "unlock";

export const DIALOG_OF: Record<UserAction, UserDialog> = {
  set_user_roles: "roles",
  change_display_name: "name",
  unlock_user: "unlock",
  reset_user_credentials: "reset",
  enable_user: "status",
  disable_user: "status",
};
