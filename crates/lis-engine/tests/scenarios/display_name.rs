//! Changing a display name (#5128): by an administrator with a reason, or by the person.

use lis_auth::{ChangeDisplayNameInput, CreateUserInput};
use lis_core::ErrorCode;

use crate::fixture::{ADMIN, PASSWORD, TestEngine, code_of, secret};

fn input(
    user_id: lis_core::UserId,
    revision: Option<i64>,
    name: &str,
    reason: &str,
) -> ChangeDisplayNameInput {
    ChangeDisplayNameInput {
        user_id,
        expected_revision: revision,
        display_name: name.into(),
        reason: reason.into(),
    }
}

fn display_name_events(t: &TestEngine) -> Vec<(String, Option<String>)> {
    let conn = t.conn();
    let mut statement = conn
        .prepare(
            "SELECT outcome, reason FROM audit_events \
             WHERE stream = 'security' AND action = 'auth.display_name_change' ORDER BY seq",
        )
        .unwrap();
    statement
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
        .unwrap()
        .collect::<Result<_, _>>()
        .unwrap()
}

/// A stale view, an empty reason, a bad name and an unchanged name change nothing.
async fn assert_refused_changes_change_nothing(
    t: &TestEngine,
    user_id: lis_core::UserId,
    revision: i64,
) {
    let refused = [
        (
            Some(revision + 1),
            "Test Colleague",
            "Marriage",
            ErrorCode::Conflict,
        ),
        (Some(revision), "Test Colleague", " ", ErrorCode::Validation),
        (Some(revision), "  ", "Typo", ErrorCode::Validation),
        (
            Some(revision),
            "Test colleague",
            "Typo",
            ErrorCode::Validation,
        ),
    ];
    for (expected, name, reason, code) in refused {
        let result = t
            .engine
            .change_display_name(input(user_id, expected, name, reason))
            .await;
        assert_eq!(code_of(result), code, "{name:?} / {reason:?}");
    }
    assert!(display_name_events(t).is_empty());
}

#[tokio::test]
async fn an_administrator_and_the_person_change_a_display_name_with_a_reason() {
    let t = TestEngine::start().await;
    t.admin_session().await;
    let other = t
        .engine
        .create_user(CreateUserInput {
            username: "colleague".into(),
            display_name: "Test colleague".into(),
            roles: vec![],
            temporary_password: secret(PASSWORD),
            password: secret(PASSWORD).into(),
        })
        .await
        .unwrap();
    assert_refused_changes_change_nothing(&t, other.user_id, other.revision).await;

    let changed = t
        .engine
        .change_display_name(input(
            other.user_id,
            Some(other.revision),
            "Test Colleague",
            "Typo",
        ))
        .await
        .unwrap();
    assert_eq!(changed.display_name, "Test Colleague");
    assert_eq!(changed.revision, other.revision + 1);
    assert_eq!(changed.username, "colleague");

    // One's own name needs no revision.
    let me = t
        .engine
        .list_users()
        .await
        .unwrap()
        .into_iter()
        .find(|user| user.username == ADMIN)
        .unwrap();
    let own = t
        .engine
        .change_display_name(input(
            me.user_id,
            None,
            "Test Chief Administrator",
            "Full name",
        ))
        .await
        .unwrap();
    assert_eq!(own.display_name, "Test Chief Administrator");
    assert_eq!(
        display_name_events(&t),
        vec![
            ("succeeded".to_owned(), Some("Typo".to_owned())),
            ("succeeded".to_owned(), Some("Full name".to_owned())),
        ]
    );
}

#[tokio::test]
async fn a_person_without_manage_users_changes_only_their_own_name() {
    let t = TestEngine::start().await;
    t.admin_session().await;
    let admin = t.engine.list_users().await.unwrap().remove(0).user_id;
    let noroles = t.create_user("noroles", &[]).await;
    t.first_sign_in("noroles").await;
    // Another account's name is refused, and the refusal is recorded.
    let refused = t
        .engine
        .change_display_name(input(admin, None, "Intruder", "Test"))
        .await;
    assert_eq!(code_of(refused), ErrorCode::Forbidden);
    assert_eq!(
        t.events("security").pop().unwrap(),
        ("auth.display_name_change".to_owned(), "denied".to_owned())
    );
    // Their own needs no capability.
    let me = noroles.user_id;
    let changed = t
        .engine
        .change_display_name(input(me, None, "Test No Roles", "Preferred spelling"))
        .await
        .unwrap();
    assert_eq!(changed.display_name, "Test No Roles");
}
