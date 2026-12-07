//! The Exit export page's engine side (#5086, #5087; REQ-OPS-010, NFR-12): what the package
//! would hold and need before a folder is chosen, the folder's path and the reason kept with
//! each export, the confirmation asked for a drive not known to be encrypted, and the folder
//! the shell opens. Synthetic data only.

use lis_core::ErrorCode;
use lis_engine::{ExitExportRefInput, ExitExportView, LimitInput, RequestExitExportInput};

use crate::fixture::{PASSWORD, TestEngine};

fn request(confirm_unencrypted: bool) -> RequestExitExportInput {
    RequestExitExportInput {
        reason: "Independent copy before the annual audit".to_owned(),
        password: secrecy::SecretString::from(PASSWORD).into(),
        confirm_unencrypted,
    }
}

async fn exports(test: &TestEngine) -> Vec<ExitExportView> {
    test.engine
        .list_exit_exports(LimitInput { limit: 10 })
        .await
        .unwrap()
}

#[tokio::test]
async fn the_overview_measures_the_package_and_counts_changes_after_a_verified_export() {
    let test = TestEngine::start().await;
    test.admin_session().await;
    let before = test.engine.get_exit_export_overview().await.unwrap();
    assert!(before.database_bytes > 0);
    assert!(before.needed_bytes > before.database_bytes + before.artifact_bytes);
    assert!(before.changes_since.is_none(), "no export has verified yet");

    let folder = tempfile::tempdir().unwrap();
    let chosen = folder.path().to_owned();
    test.engine
        .request_exit_export(request(true), Some(chosen))
        .await
        .unwrap()
        .unwrap();
    test.engine.run_operations_pass().await;
    assert_eq!(exports(&test).await[0].state, "succeeded");

    let after = test.engine.get_exit_export_overview().await.unwrap();
    let changes = after
        .changes_since
        .expect("the verified export is the baseline");
    assert_eq!(changes.reports, 0);
    let count = |sql: &str| -> i64 {
        test.conn()
            .query_row(sql, [changes.since], |row| row.get(0))
            .unwrap()
    };
    // The completion event is recorded at the baseline itself (the test clock is fixed) or after
    // it; either way the export's own events are not counted as changes.
    let own = count(
        "SELECT count(*) FROM audit_events WHERE recorded_at >= ?1 \
         AND action IN ('ops.request_exit_export', 'ops.exit_export')",
    );
    assert!(own >= 1, "the completion event is not before the baseline");
    let others = count(
        "SELECT count(*) FROM audit_events WHERE recorded_at > ?1 \
         AND action NOT IN ('ops.request_exit_export', 'ops.exit_export')",
    );
    assert_eq!(
        i64::try_from(changes.audit_events).unwrap(),
        others,
        "the export's own events are not changes"
    );
}

#[tokio::test]
async fn an_export_keeps_its_folder_path_and_reason_for_the_page() {
    let test = TestEngine::start().await;
    test.admin_session().await;
    let folder = tempfile::tempdir().unwrap();
    test.engine
        .request_exit_export(request(true), Some(folder.path().to_owned()))
        .await
        .unwrap()
        .unwrap();

    let row = exports(&test).await.remove(0);
    let path = row.folder_path.expect("the path is kept");
    assert!(
        std::path::Path::new(&path).ends_with(folder.path().file_name().unwrap()),
        "{path}"
    );
    assert_eq!(
        row.reason.as_deref(),
        Some("Independent copy before the annual audit")
    );
    // The page opens the folder by naming the export, never a path.
    let opened = test
        .engine
        .exit_export_folder(ExitExportRefInput {
            export_id: row.export_id,
        })
        .await
        .unwrap();
    assert!(opened.is_dir());
    // Opening it is an access event that names the export, not the path.
    let (events, with_path): (i64, i64) = test
        .conn()
        .query_row(
            "SELECT count(*), count(*) FILTER (WHERE instr(coalesce(details, ''), ?2) > 0) \
             FROM audit_events WHERE action = 'ops.open_exit_export_folder' AND record_id = ?1",
            rusqlite::params![row.export_id.to_string(), path],
            |found| Ok((found.get(0)?, found.get(1)?)),
        )
        .unwrap();
    assert_eq!((events, with_path), (1, 0));
}

#[tokio::test]
async fn a_drive_not_known_to_be_encrypted_is_asked_about_before_anything_is_written() {
    let test = TestEngine::start().await;
    test.admin_session().await;
    let folder = tempfile::tempdir().unwrap();
    let outcome = test
        .engine
        .request_exit_export(request(false), Some(folder.path().to_owned()))
        .await;
    let Err(asked) = outcome else {
        // This machine's temporary folder is on an encrypted drive: there is nothing to ask.
        return;
    };
    assert_eq!(asked.code(), ErrorCode::Validation);
    let json = serde_json::to_value(&asked).unwrap();
    assert_eq!(json["fieldErrors"][0]["field"], "confirmUnencrypted");
    assert!(exports(&test).await.is_empty(), "nothing was requested");
    assert_eq!(
        std::fs::read_dir(folder.path()).unwrap().count(),
        0,
        "nothing was written"
    );

    // The retry that confirms writes to the folder the engine held, without a new dialog.
    let held = test
        .engine
        .take_pending_exit_folder()
        .await
        .expect("the folder is held");
    test.engine
        .request_exit_export(request(true), Some(held))
        .await
        .unwrap()
        .unwrap();
    assert_eq!(exports(&test).await.len(), 1);
    assert!(test.engine.take_pending_exit_folder().await.is_none());
}

#[tokio::test]
async fn the_folder_of_an_unknown_export_is_not_found() {
    let test = TestEngine::start().await;
    test.admin_session().await;
    let error = test
        .engine
        .exit_export_folder(ExitExportRefInput {
            export_id: lis_ops::exit_export::ExitExportId::generate(),
        })
        .await
        .unwrap_err();
    assert_eq!(error.code(), ErrorCode::NotFound);
}

#[tokio::test]
async fn a_held_folder_is_dropped_by_a_cancelled_dialog_or_a_new_request() {
    let test = TestEngine::start().await;
    test.admin_session().await;
    let folder = tempfile::tempdir().unwrap();
    let asked = test
        .engine
        .request_exit_export(request(false), Some(folder.path().to_owned()))
        .await;
    if asked.is_err() {
        // A cancelled folder dialog ends the question.
        assert!(
            test.engine
                .request_exit_export(request(false), None)
                .await
                .unwrap()
                .is_none()
        );
        assert!(test.engine.take_pending_exit_folder().await.is_none());

        // A new request holds its own folder, not the earlier one.
        let other = tempfile::tempdir().unwrap();
        let _ = test
            .engine
            .request_exit_export(request(false), Some(folder.path().to_owned()))
            .await;
        let _ = test
            .engine
            .request_exit_export(request(false), Some(other.path().to_owned()))
            .await;
        assert_eq!(
            test.engine.take_pending_exit_folder().await.as_deref(),
            Some(other.path())
        );
    }
}

#[tokio::test]
async fn no_folder_is_given_out_when_nobody_is_signed_in() {
    let test = TestEngine::start().await;
    assert!(test.engine.take_pending_exit_folder().await.is_none());
}
