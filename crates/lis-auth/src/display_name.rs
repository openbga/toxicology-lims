//! Changing a person's display name (#5128), by an administrator or by the person.

use lis_audit::{AuditEvent, Outcome, Stream};
use lis_core::{Capability, UserId};
use lis_store::CommandContext;
use serde::Deserialize;
use ts_rs::TS;

use crate::account::{parse_display_name, parse_reason};
use crate::actions;
use crate::duties::acting_user;
use crate::error::{AuthError, Fields, Problem};
use crate::queries::{UserSummary, user_summary};
use crate::repo;

/// Input of `change_display_name`.
#[derive(Debug, Deserialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[ts(export)]
pub struct ChangeDisplayNameInput {
    /// The account.
    pub user_id: UserId,
    /// The revision the person saw, when they saw the account; `None` for one's own name
    /// from the user menu, which has no revision to show.
    #[ts(type = "number | null")]
    pub expected_revision: Option<i64>,
    /// The new name.
    pub display_name: String,
    /// Why.
    pub reason: String,
}

/// Replaces the display name of an account after a reason. A person may change their own;
/// another account needs `manage_users`. The username and the sign-in are unchanged. A name
/// the account already has is refused, as is a change from a stale view. Audited on the
/// security stream with the reason; names are not copied into the audit details.
pub fn change_display_name(
    ctx: &mut CommandContext<'_>,
    input: ChangeDisplayNameInput,
) -> Result<UserSummary, AuthError> {
    if acting_user(ctx) != Some(input.user_id) {
        ctx.require(Capability::ManageUsers)?;
    }
    let mut fields = Fields::default();
    let name = fields.check("displayName", parse_display_name(&input.display_name));
    let reason = fields.check("reason", parse_reason(&input.reason));
    let (Some(name), Some(reason)) = (name, reason) else {
        return Err(fields.into_error());
    };
    let user = repo::load(ctx.tx(), input.user_id)?;
    if let Some(expected) = input.expected_revision {
        user.ensure_revision(expected)?;
    }
    if repo::display_name(ctx.tx(), user.id)? == name {
        return Err(Problem {
            code: "unchanged",
            message: "This is already the display name.",
        }
        .invalid("displayName"));
    }
    repo::set_display_name(ctx.tx(), user.id, &name)?;
    let revision = repo::bump_revision(ctx.tx(), user.id, ctx.now())?;
    ctx.audit(
        AuditEvent::new(
            Stream::Security,
            actions::DISPLAY_NAME_CHANGE,
            Outcome::Succeeded,
        )
        .record("user", user.id)
        .old_revision(user.revision)
        .new_revision(revision)
        .reason(reason),
    )?;
    user_summary(ctx.tx(), user.id, ctx.now())
}
