//! Unlocking a username locked after failed sign-in attempts (#5024).

use lis_core::Capability;
use lis_store::CommandContext;

use crate::actions;
use crate::admin::{ChangeUserStatusInput, change_event, load_for_change};
use crate::error::AuthError;
use crate::queries::{UserSummary, user_summary};
use crate::repo;
use crate::throttle;

/// Clears the lock of an account's username so the person may try again at once, after the
/// reason and the revision the administrator saw. An account that is not locked is refused,
/// as is a change from a stale view. Audited on the security stream with the reason.
pub fn unlock_user(
    ctx: &mut CommandContext<'_>,
    input: ChangeUserStatusInput,
) -> Result<UserSummary, AuthError> {
    ctx.require(Capability::ManageUsers)?;
    let (user, reason) =
        load_for_change(ctx, input.user_id, input.expected_revision, &input.reason)?;
    if !throttle::is_locked(ctx.tx(), user.username.as_str(), ctx.now())? {
        return Err(AuthError::StatusUnchanged);
    }
    throttle::clear(ctx.tx(), user.username.as_str())?;
    let revision = repo::bump_revision(ctx.tx(), user.id, ctx.now())?;
    ctx.audit(change_event(actions::USER_UNLOCK, &user, revision, reason))?;
    user_summary(ctx.tx(), user.id, ctx.now())
}
