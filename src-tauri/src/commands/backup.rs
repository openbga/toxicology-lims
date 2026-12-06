//! Thin backup, restore, recovery-kit and exit-export adapters (REQ-OPS-002/003/007/010).
//! Native dialogs resolve every path in Rust: the UI never supplies a path. It receives the
//! stored folder path of past exit exports, to show them, and names an export (never a
//! path) to have its folder opened. A dialog opens only after the engine's preflight of its
//! command (M8).

use std::path::{Path, PathBuf};

use lis_core::{CommandError, CorrelationId, ErrorCode};
use lis_engine::{
    AddBackupTargetInput, AnchorSummary, BackupRunView, BackupSetView, BackupStatus,
    BeginRestoreInput, CloseRecoveryInput, ConfirmRecoveryKitStorageInput, ConfirmRestoreInput,
    ConfirmRestoreView, DialogCommand, Engine, ExitExportOverview, ExitExportRefInput,
    ExitExportView, ExportRecoveryKitInput, ExportedKit, LimitInput, ListBackupRunsInput,
    NumberFloors, RaiseNumberFloorsInput, RecoveryKitStatus, RecoveryReconciliation,
    RequestBackupInput, RequestExitExportInput, RequestRestoreTestInput, RestoreAvailability,
    RestoreSessionInput, RestoreSessionView, RestoreSourceView, RestoreTestView,
    RetireBackupTargetInput, StageRestoreInput, StagedRestoreView, TargetInput, TargetView,
};
use tauri::{AppHandle, Runtime, State};
use tauri_plugin_dialog::DialogExt;

#[tauri::command]
pub(crate) async fn list_backup_targets(
    engine: State<'_, Engine>,
) -> Result<Vec<TargetView>, CommandError> {
    engine.list_backup_targets().await
}

#[tauri::command]
pub(crate) async fn add_backup_target<R: Runtime>(
    app: AppHandle<R>,
    engine: State<'_, Engine>,
    input: AddBackupTargetInput,
) -> Result<Option<TargetView>, CommandError> {
    engine
        .preflight_dialog(DialogCommand::AddBackupTarget)
        .await?;
    engine
        .add_backup_target(input, pick_folder(app).await)
        .await
}

#[tauri::command]
pub(crate) async fn retire_backup_target(
    engine: State<'_, Engine>,
    input: RetireBackupTargetInput,
) -> Result<TargetView, CommandError> {
    engine.retire_backup_target(input).await
}

#[tauri::command]
pub(crate) async fn get_backup_status(
    engine: State<'_, Engine>,
) -> Result<BackupStatus, CommandError> {
    engine.get_backup_status().await
}

#[tauri::command]
pub(crate) async fn request_backup(
    engine: State<'_, Engine>,
    input: RequestBackupInput,
) -> Result<BackupRunView, CommandError> {
    engine.request_backup(input).await
}

#[tauri::command]
pub(crate) async fn list_backup_runs(
    engine: State<'_, Engine>,
    input: ListBackupRunsInput,
) -> Result<Vec<BackupRunView>, CommandError> {
    engine.list_backup_runs(input).await
}

#[tauri::command]
pub(crate) async fn list_backup_sets(
    engine: State<'_, Engine>,
    input: TargetInput,
) -> Result<Vec<BackupSetView>, CommandError> {
    engine.list_backup_sets(input).await
}

#[tauri::command]
pub(crate) async fn request_restore_test(
    engine: State<'_, Engine>,
    input: RequestRestoreTestInput,
) -> Result<RestoreTestView, CommandError> {
    engine.request_restore_test(input).await
}

#[tauri::command]
pub(crate) async fn list_restore_tests(
    engine: State<'_, Engine>,
    input: lis_engine::ListRestoreTestsInput,
) -> Result<Vec<RestoreTestView>, CommandError> {
    engine.list_restore_tests(input).await
}

#[tauri::command]
pub(crate) async fn get_recovery_kit_status(
    engine: State<'_, Engine>,
) -> Result<RecoveryKitStatus, CommandError> {
    engine.get_recovery_kit_status().await
}

#[tauri::command]
pub(crate) async fn export_recovery_kit<R: Runtime>(
    app: AppHandle<R>,
    engine: State<'_, Engine>,
    input: ExportRecoveryKitInput,
) -> Result<Option<ExportedKit>, CommandError> {
    engine
        .preflight_dialog(DialogCommand::ExportRecoveryKit)
        .await?;
    let file_name = engine.recovery_kit_file_name().await;
    let destination = save_file(app, file_name).await;
    engine.export_recovery_kit(input, destination).await
}

#[tauri::command]
pub(crate) async fn confirm_recovery_kit_storage(
    engine: State<'_, Engine>,
    input: ConfirmRecoveryKitStorageInput,
) -> Result<RecoveryKitStatus, CommandError> {
    engine.confirm_recovery_kit_storage(input).await
}

#[tauri::command]
pub(crate) async fn get_restore_availability(
    engine: State<'_, Engine>,
) -> Result<RestoreAvailability, CommandError> {
    engine.get_restore_availability().await
}

#[tauri::command]
pub(crate) async fn begin_restore(
    engine: State<'_, Engine>,
    input: BeginRestoreInput,
) -> Result<RestoreSessionView, CommandError> {
    engine.begin_restore(input).await
}

#[tauri::command]
pub(crate) async fn choose_restore_source<R: Runtime>(
    app: AppHandle<R>,
    engine: State<'_, Engine>,
    input: RestoreSessionInput,
) -> Result<Option<RestoreSourceView>, CommandError> {
    engine
        .preflight_dialog(DialogCommand::ChooseRestoreSource(input.restore_session_id))
        .await?;
    engine
        .choose_restore_source(input, pick_folder(app).await)
        .await
}

#[tauri::command]
pub(crate) async fn stage_restore(
    engine: State<'_, Engine>,
    input: StageRestoreInput,
) -> Result<StagedRestoreView, CommandError> {
    engine.stage_restore(input).await
}

#[tauri::command]
pub(crate) async fn check_restore_anchors<R: Runtime>(
    app: AppHandle<R>,
    engine: State<'_, Engine>,
    input: RestoreSessionInput,
) -> Result<Option<AnchorSummary>, CommandError> {
    engine
        .preflight_dialog(DialogCommand::CheckRestoreAnchors(input.restore_session_id))
        .await?;
    engine
        .check_restore_anchors(input, pick_folder(app).await)
        .await
}

#[tauri::command]
pub(crate) async fn confirm_restore<R: Runtime>(
    app: AppHandle<R>,
    engine: State<'_, Engine>,
    input: ConfirmRestoreInput,
) -> Result<ConfirmRestoreView, CommandError> {
    let result = engine.confirm_restore(input).await?;
    tauri::async_runtime::spawn_blocking(move || {
        std::thread::sleep(std::time::Duration::from_millis(50));
        app.exit(0);
    });
    Ok(result)
}

#[tauri::command]
pub(crate) async fn cancel_restore(
    engine: State<'_, Engine>,
    input: RestoreSessionInput,
) -> Result<(), CommandError> {
    engine.cancel_restore(input).await
}

#[tauri::command]
pub(crate) async fn get_recovery_reconciliation(
    engine: State<'_, Engine>,
) -> Result<Option<RecoveryReconciliation>, CommandError> {
    engine.get_recovery_reconciliation().await
}

#[tauri::command]
pub(crate) async fn close_recovery_reconciliation(
    engine: State<'_, Engine>,
    input: CloseRecoveryInput,
) -> Result<(), CommandError> {
    engine.close_recovery_reconciliation(input).await
}

#[tauri::command]
pub(crate) async fn raise_number_floors(
    engine: State<'_, Engine>,
    input: RaiseNumberFloorsInput,
) -> Result<NumberFloors, CommandError> {
    engine.raise_number_floors(input).await
}

#[tauri::command]
pub(crate) async fn request_exit_export<R: Runtime>(
    app: AppHandle<R>,
    engine: State<'_, Engine>,
    input: RequestExitExportInput,
) -> Result<Option<ExitExportView>, CommandError> {
    engine
        .preflight_dialog(DialogCommand::RequestExitExport)
        .await?;
    let folder = exit_export_folder(app, &engine, input.confirm_unencrypted).await;
    engine.request_exit_export(input, folder).await
}

/// The folder for an exit export: the one the engine held back for the confirming retry
/// (see `confirm_unencrypted`), else the one the person chooses in the folder dialog.
pub(super) async fn exit_export_folder<R: Runtime>(
    app: AppHandle<R>,
    engine: &Engine,
    confirmed: bool,
) -> Option<PathBuf> {
    held_or_chosen(
        confirmed,
        || engine.take_pending_exit_folder(),
        || pick_folder(app),
    )
    .await
}

/// The held folder for a retry that confirms; otherwise, and when none is held, the folder
/// the person chooses. A held folder is only asked for when confirmed.
async fn held_or_chosen<H, C>(
    confirmed: bool,
    held: impl FnOnce() -> H,
    choose: impl FnOnce() -> C,
) -> Option<PathBuf>
where
    H: Future<Output = Option<PathBuf>>,
    C: Future<Output = Option<PathBuf>>,
{
    if confirmed && let Some(folder) = held().await {
        return Some(folder);
    }
    choose().await
}

#[tauri::command]
pub(crate) async fn get_exit_export_overview(
    engine: State<'_, Engine>,
) -> Result<ExitExportOverview, CommandError> {
    engine.get_exit_export_overview().await
}

/// Opens the folder an exit export was written to in the system's file manager. The path is
/// the one the engine stored with the request; the renderer names the export, never a path.
#[tauri::command]
pub(crate) async fn open_exit_export_folder(
    engine: State<'_, Engine>,
    input: ExitExportRefInput,
) -> Result<(), CommandError> {
    let folder = engine.exit_export_folder(input).await?;
    open_in_file_manager(&folder)
}

fn open_in_file_manager(folder: &Path) -> Result<(), CommandError> {
    let program = if cfg!(target_os = "windows") {
        "explorer"
    } else if cfg!(target_os = "macos") {
        "open"
    } else {
        "xdg-open"
    };
    match std::process::Command::new(program).arg(folder).spawn() {
        Ok(mut child) => {
            // Waits for it off this thread, so it does not stay a zombie.
            std::thread::spawn(move || drop(child.wait()));
            Ok(())
        }
        Err(error) => {
            tracing::warn!(error_kind = ?error.kind(), "file manager did not start");
            Err(CommandError::new(
                ErrorCode::Unavailable,
                "The file manager could not be opened. Open the folder yourself.",
                CorrelationId::generate(),
            ))
        }
    }
}

#[tauri::command]
pub(crate) async fn list_exit_exports(
    engine: State<'_, Engine>,
    input: LimitInput,
) -> Result<Vec<ExitExportView>, CommandError> {
    engine.list_exit_exports(input).await
}

pub(super) async fn pick_folder<R: Runtime>(app: AppHandle<R>) -> Option<PathBuf> {
    let picked =
        tauri::async_runtime::spawn_blocking(move || app.dialog().file().blocking_pick_folder())
            .await;
    match picked {
        Ok(path) => path.and_then(|path| path.into_path().ok()),
        Err(error) => {
            tracing::warn!(%error, dialog = "folder", "native dialog stopped");
            None
        }
    }
}

pub(super) async fn save_file<R: Runtime>(app: AppHandle<R>, file_name: String) -> Option<PathBuf> {
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .set_file_name(file_name)
            .blocking_save_file()
    })
    .await;
    match picked {
        Ok(path) => path.and_then(|path| path.into_path().ok()),
        Err(error) => {
            tracing::warn!(%error, dialog = "save", "native dialog stopped");
            None
        }
    }
}

#[cfg(test)]
mod tests {
    use std::cell::Cell;
    use std::path::PathBuf;

    use super::held_or_chosen;

    /// Runs the choice; answers it and whether the held folder was asked for.
    fn run(confirmed: bool, held: Option<&str>) -> (Option<PathBuf>, bool) {
        let asked = Cell::new(false);
        let folder = tauri::async_runtime::block_on(held_or_chosen(
            confirmed,
            || {
                asked.set(true);
                std::future::ready(held.map(PathBuf::from))
            },
            || std::future::ready(Some(PathBuf::from("chosen"))),
        ));
        (folder, asked.get())
    }

    #[test]
    fn an_unconfirmed_request_asks_for_a_folder_and_never_takes_the_held_one() {
        assert_eq!(
            run(false, Some("held")),
            (Some(PathBuf::from("chosen")), false)
        );
    }

    #[test]
    fn a_confirming_retry_uses_the_held_folder() {
        assert_eq!(run(true, Some("held")), (Some(PathBuf::from("held")), true));
    }

    #[test]
    fn a_confirming_retry_with_nothing_held_asks_for_a_folder() {
        assert_eq!(run(true, None), (Some(PathBuf::from("chosen")), true));
    }
}
