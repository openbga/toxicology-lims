//! The account actions the engine offers on each listed user, for the caller (#5024), so the
//! users screen never offers what the engine would refuse. The commands still check
//! everything themselves; this repeats only the rules a person can see coming: whose account
//! it is, the capability each change needs, the last-holder guards and what a reset can do.

use lis_core::{Actor, Capability, Principal, UserId};

use crate::credentials::AuthenticationMethod;
use crate::queries::UserSummary;
use crate::repo::UserStatus;
use crate::roles::RoleCode;

/// The roles whose last active holder cannot be disabled.
const KEPT_ROLES: [RoleCode; 2] = [RoleCode::Administrator, RoleCode::QualityManager];

/// Whether `user` is the only active holder of a role that must stay held.
fn is_last_holder(user: &UserSummary, users: &[UserSummary]) -> bool {
    KEPT_ROLES.iter().any(|role| {
        user.roles.contains(role)
            && !users.iter().any(|other| {
                other.user_id != user.user_id
                    && other.status == UserStatus::Active
                    && other.roles.contains(role)
            })
    })
}

/// Fills `allowed_actions` of every user in `users`, which is the whole list.
pub fn set_allowed_actions(users: &mut [UserSummary], caller: &Principal) {
    let me: Option<UserId> = match caller.actor() {
        Actor::User { user_id, .. } => Some(*user_id),
        Actor::Instrument { .. } | Actor::System { .. } => None,
    };
    let holds = |capability: Capability| caller.require(capability).is_ok();
    let manages = holds(Capability::ManageUsers);
    let quality = holds(Capability::ManageQuality);
    let allowed: Vec<Vec<&'static str>> = users
        .iter()
        .map(|user| {
            let own = Some(user.user_id) == me;
            let clinical = user.roles.iter().any(|role| role.is_clinical());
            let mut actions = Vec::new();
            if !own && (manages || quality) {
                actions.push("set_user_roles");
            }
            if manages {
                actions.push("change_display_name");
            }
            if manages && user.status == UserStatus::Active && !is_last_holder(user, users) {
                actions.push("disable_user");
            }
            if manages && user.status == UserStatus::Disabled {
                actions.push("enable_user");
            }
            if manages
                && !own
                && user.authentication_method != AuthenticationMethod::SecurityKey
                && (!clinical || quality)
            {
                actions.push("reset_user_credentials");
            }
            if manages && user.locked_out {
                actions.push("unlock_user");
            }
            actions
        })
        .collect();
    for (user, actions) in users.iter_mut().zip(allowed) {
        user.allowed_actions = actions.into_iter().map(str::to_owned).collect();
    }
}
