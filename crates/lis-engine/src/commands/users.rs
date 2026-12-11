//! User administration (REQ-IDN-004). Accounts, non-clinical roles and resets
//! need `manage_users`; clinical roles need `manage_quality`, so a quality
//! manager also reads the users screen. `lis-auth` checks each change, the
//! actor's password and the refusal of administering one's own account.

use std::collections::HashMap;

use lis_auth::{
    AuthError, ChangeDisplayNameInput, ChangeUserStatusInput, CreateUserInput,
    DesignateOnePersonLaboratoryInput, ResetUserCredentialsInput, RoleInfo, SetUserRolesInput,
    UserSummary,
};
use lis_core::{Capability, CommandError, UserId};

use crate::commands::people::{display_names, name_of};
use crate::engine::Engine;
use crate::pipeline::{Call, Failure, accepted};
use crate::registry::{
    CHANGE_DISPLAY_NAME, CREATE_USER, DESIGNATE_ONE_PERSON_LABORATORY, DISABLE_USER, ENABLE_USER,
    LIST_ROLES, LIST_USERS, RESET_USER_CREDENTIALS, SET_USER_ROLES, UNLOCK_USER,
};

/// Who created each account, from the security audit trail's creation events, by user ID text.
fn account_creators(conn: &rusqlite::Connection) -> Result<HashMap<String, String>, AuthError> {
    // Newest first, so the oldest event of an account is the one kept.
    let rows = conn
        .prepare_cached(
            "SELECT record_id, principal_id FROM audit_events \
             WHERE stream = 'security' AND outcome = 'succeeded' AND principal_kind = 'user' \
             AND record_type = 'user' \
             AND action IN ('auth.user_create', 'auth.first_administrator_create') \
             ORDER BY seq DESC",
        )?
        .query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    Ok(rows.into_iter().collect())
}

/// Adds what the account review needs and `lis-auth` does not hold: who created each account,
/// and the current names of the people named as creator and as last changing the roles.
fn name_account_history(
    conn: &rusqlite::Connection,
    users: &mut [UserSummary],
) -> Result<(), AuthError> {
    let creators = account_creators(conn)?;
    for user in users.iter_mut() {
        user.created_by = creators
            .get(&user.user_id.to_string())
            .and_then(|id| id.parse::<UserId>().ok());
    }
    let ids: Vec<String> = users
        .iter()
        .flat_map(|user| [user.created_by, user.roles_changed_by])
        .flatten()
        .map(|id| id.to_string())
        .collect();
    let names = display_names(conn, ids.iter().map(String::as_str))?;
    for user in users.iter_mut() {
        user.created_by_display = user
            .created_by
            .and_then(|id| name_of(&names, &id.to_string()));
        user.roles_changed_by_display = user
            .roles_changed_by
            .and_then(|id| name_of(&names, &id.to_string()));
    }
    Ok(())
}

impl Engine {
    /// The users screen's reads: `manage_users`, or `manage_quality` for the
    /// quality manager who assigns clinical roles. A denial names `manage_users`.
    async fn authorize_users_screen(&self, call: &Call) -> Result<(), Failure> {
        if call.principal.require(Capability::ManageQuality).is_ok() {
            return Ok(());
        }
        self.authorize(call).await
    }

    /// `list_roles`: the fixed role catalog, with the roles the caller may assign.
    pub async fn list_roles(&self) -> Result<Vec<RoleInfo>, CommandError> {
        self.run(&LIST_ROLES, |call| async move {
            self.authorize_users_screen(&call).await?;
            let caller = call.principal.clone();
            self.db
                .read(move |conn| lis_auth::list_roles(conn, &caller))
                .await
                .map_err(Failure::from)
        })
        .await
    }

    /// `list_users`, with what the caller may do on each account (`allowedActions`), who
    /// created it and last changed its roles, and when each person last signed in.
    pub async fn list_users(&self) -> Result<Vec<UserSummary>, CommandError> {
        self.run(&LIST_USERS, |call| async move {
            self.authorize_users_screen(&call).await?;
            let now = self.clock.now();
            let caller = call.principal.clone();
            self.db
                .read(move |conn| {
                    let mut users = lis_auth::list_users(conn, now)?;
                    lis_auth::set_allowed_actions(&mut users, &caller);
                    name_account_history(conn, &mut users)?;
                    Ok::<_, AuthError>(users)
                })
                .await
                .map_err(Failure::from)
        })
        .await
    }

    /// `create_user` (the administrator's password again).
    pub async fn create_user(&self, input: CreateUserInput) -> Result<UserSummary, CommandError> {
        self.run(&CREATE_USER, |call| async move {
            let attempt = self
                .write(&call, move |ctx| lis_auth::create_user(ctx, input))
                .await?;
            accepted(attempt)
        })
        .await
    }

    /// `set_user_roles` (the actor's password again).
    pub async fn set_user_roles(
        &self,
        input: SetUserRolesInput,
    ) -> Result<UserSummary, CommandError> {
        self.run(&SET_USER_ROLES, |call| async move {
            let attempt = self
                .write(&call, move |ctx| lis_auth::set_user_roles(ctx, input))
                .await?;
            accepted(attempt)
        })
        .await
    }

    /// `designate_one_person_laboratory` (the actor's password again; ADR 0014): the one
    /// active account gets every role, and each duty may be done alone.
    pub async fn designate_one_person_laboratory(
        &self,
        input: DesignateOnePersonLaboratoryInput,
    ) -> Result<UserSummary, CommandError> {
        self.run(&DESIGNATE_ONE_PERSON_LABORATORY, |call| async move {
            let attempt = self
                .write(&call, move |ctx| {
                    lis_auth::designate_one_person_laboratory(ctx, input)
                })
                .await?;
            accepted(attempt)
        })
        .await
    }

    /// `change_display_name`: a person's own, or another account's for `manage_users`.
    pub async fn change_display_name(
        &self,
        input: ChangeDisplayNameInput,
    ) -> Result<UserSummary, CommandError> {
        self.run(&CHANGE_DISPLAY_NAME, |call| async move {
            self.write(&call, move |ctx| lis_auth::change_display_name(ctx, input))
                .await
        })
        .await
    }

    /// `disable_user`.
    pub async fn disable_user(
        &self,
        input: ChangeUserStatusInput,
    ) -> Result<UserSummary, CommandError> {
        self.run(&DISABLE_USER, |call| async move {
            self.write(&call, move |ctx| lis_auth::disable_user(ctx, input))
                .await
        })
        .await
    }

    /// `enable_user`.
    pub async fn enable_user(
        &self,
        input: ChangeUserStatusInput,
    ) -> Result<UserSummary, CommandError> {
        self.run(&ENABLE_USER, |call| async move {
            self.write(&call, move |ctx| lis_auth::enable_user(ctx, input))
                .await
        })
        .await
    }

    /// `unlock_user`: clears the lock of a username locked after failed sign-in attempts.
    pub async fn unlock_user(
        &self,
        input: ChangeUserStatusInput,
    ) -> Result<UserSummary, CommandError> {
        self.run(&UNLOCK_USER, |call| async move {
            self.write(&call, move |ctx| lis_auth::unlock_user(ctx, input))
                .await
        })
        .await
    }

    /// `reset_user_credentials` (the administrator's password again). The
    /// reset ends the user's sessions; a sign-in in progress in this window is
    /// discarded too, so it cannot finish on the old credentials.
    pub async fn reset_user_credentials(
        &self,
        input: ResetUserCredentialsInput,
    ) -> Result<UserSummary, CommandError> {
        self.run(&RESET_USER_CREDENTIALS, |call| async move {
            let attempt = self
                .write(&call, move |ctx| {
                    lis_auth::reset_user_credentials(ctx, input)
                })
                .await?;
            let user = accepted(attempt)?;
            self.challenges.clear();
            Ok(user)
        })
        .await
    }
}
