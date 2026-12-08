---
date: 2026-12-08
type: changed
impact: medium
title: Users: change a display name, clearer one-person status, readable permissions
area: System
link: /users
---
In System → Users, an administrator can change a person's display name with Change display name and a reason recorded in the audit trail; everyone can change their own from the user menu (Account → Change display name). The account panel now shows the display name next to the username, and when the two are the same text the name is shown once (the Users list, the lock screen, the security keys dialog).

The "One-person laboratory" badge is replaced by a status line under the page title that says what it means (you are the only active account and the laboratory lets one person approve and release their own work) and links to Operations settings, instead of looking like a button among the page actions.

Create user lists the permission Deliver reports in words instead of the code `deliver_reports`; a test now fails if a new permission is added without a readable name.

## Technical notes

New engine command `change_display_name` (own account without a capability; another account needs `manage_users`; reason required; audit action `auth.display_name_change` on the security stream, in the same transaction; the name itself is not copied into the audit details). `list_users` offers `change_display_name` in `allowedActions` to people with `manage_users`.
