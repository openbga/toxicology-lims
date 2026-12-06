//! Exit-export request and history commands (REQ-OPS-010, NFR-12). The selected folder's
//! path is stored with the request, for the Exit export page, but never audited or logged.
//! Fresh authentication commits before the request transaction. Before anything is
//! written the folder is checked: room for the package (refused) and encryption (asked
//! once more, #5087).

use std::path::{Path, PathBuf};

use lis_auth::Reauthentication;
use lis_auth::{ReauthPurpose, reauthenticate};
use lis_core::{CommandError, CorrelationId, FieldError, UtcTimestamp};
use lis_ops::backup::BackupError;
use lis_ops::exit_export::{ExitExportId, ExitExportRecord};
use lis_ops::host::DiskEncryption;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use super::{
    LIST_EXIT_EXPORTS, LimitInput, OPEN_EXIT_EXPORT_FOLDER, REQUEST_EXIT_EXPORT, checked_limit,
};
use crate::engine::Engine;
use crate::pipeline::{Failure, accepted, access};
use crate::registry::Access;

#[derive(Debug, Deserialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[ts(export)]
pub struct RequestExitExportInput {
    pub reason: String,
    /// Fresh confirmation by the requester.
    pub password: Reauthentication,
    /// The person confirmed writing to a drive not known to be encrypted. The engine asks
    /// for it (a field error on `confirmUnencrypted`) once the folder is chosen; the retry
    /// then writes to that folder without opening the folder dialog again.
    pub confirm_unencrypted: bool,
}

#[derive(Debug, Clone, Copy, Deserialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[ts(export)]
pub struct ExitExportRefInput {
    pub export_id: ExitExportId,
}

#[derive(Debug, Clone, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ExitExportView {
    pub export_id: ExitExportId,
    pub state: String,
    pub requested_by: String,
    /// Current display name resolved by the engine from the account owner.
    #[ts(optional)]
    pub requested_by_display: Option<String>,
    pub requested_at: UtcTimestamp,
    pub finished_at: Option<UtcTimestamp>,
    pub folder_label: String,
    /// The chosen folder's full path; none for an export requested before it was kept.
    pub folder_path: Option<String>,
    /// The reason given; none for an export requested before it was kept.
    pub reason: Option<String>,
    pub package_name: Option<String>,
    #[ts(type = "number | null")]
    pub database_bytes: Option<u64>,
    #[ts(type = "number | null")]
    pub artifact_count: Option<u64>,
    pub manifest_sha256: Option<String>,
    pub failure_code: Option<String>,
}

impl Engine {
    pub async fn request_exit_export(
        &self,
        input: RequestExitExportInput,
        folder: Option<PathBuf>,
    ) -> Result<Option<ExitExportView>, CommandError> {
        self.run(&REQUEST_EXIT_EXPORT, |call| async move {
            // The capability is checked before a cancelled dialog is answered (NFR-31).
            self.authorize(&call).await?;
            let actor = call.principal.actor().id_text();
            let Some(folder) = folder else {
                // A cancelled folder dialog ends the question a held folder was waiting on.
                self.ops.exit_folder_pending.clear(&actor);
                return Ok(None);
            };
            if !input.confirm_unencrypted {
                self.ops.exit_folder_pending.clear(&actor);
            }
            let password = input.password;
            let attempt = self
                .write(&call, move |ctx| {
                    reauthenticate(ctx, &password, ReauthPurpose::ExitExport)
                })
                .await?;
            accepted(attempt)?;
            let encryption = self
                .check_exit_folder(&actor, &folder, input.confirm_unencrypted)
                .await?;
            let data_dir = self.ops.data_dir.clone();
            let export_id = self
                .write(&call, {
                    let folder = folder.clone();
                    move |ctx| request(ctx, &data_dir, &folder, &input.reason, encryption)
                })
                .await?;
            let view = self
                .read(&call, move |conn| requested_view(conn, export_id))
                .await?;
            self.queue_exit_export(export_id, folder);
            Ok(Some(view))
        })
        .await
    }

    /// The folder an exit export was held for until the signed-in person confirms a drive
    /// not known to be encrypted. The desktop shell takes it for the confirming retry
    /// instead of opening the folder dialog again; it is `None` when nothing is held for
    /// this person (or it was held too long ago), and it is given out once.
    pub async fn take_pending_exit_folder(&self) -> Option<PathBuf> {
        let principal = self
            .session_principal(Access::Session, CorrelationId::generate())
            .await
            .ok()?;
        self.ops
            .exit_folder_pending
            .take(&principal.actor().id_text())
    }

    /// The folder of an export, for the shell to open in the system's file manager.
    pub async fn exit_export_folder(
        &self,
        input: ExitExportRefInput,
    ) -> Result<PathBuf, CommandError> {
        self.run(&OPEN_EXIT_EXPORT_FOLDER, |call| async move {
            let export_id = input.export_id;
            // Opening the folder of a package that holds patient information is an access:
            // the event names the export, never the path (security-audit-logging).
            let path = self
                .audited_read(
                    &call,
                    move |conn| {
                        requested_view(conn, export_id)?
                            .folder_path
                            .map(PathBuf::from)
                            .ok_or(BackupError::NotFound("export folder"))
                    },
                    move |_| {
                        access(OPEN_EXIT_EXPORT_FOLDER.action).record("exit_export", export_id)
                    },
                )
                .await?;
            // A drive that is not connected can make the check slow: off the async runtime.
            let found = tokio::task::spawn_blocking({
                let path = path.clone();
                move || path.is_dir()
            })
            .await
            .map_err(|_| Failure::Internal("export folder check stopped".to_owned()))?;
            if found {
                Ok(path)
            } else {
                Err(BackupError::ExportFolderMissing.into())
            }
        })
        .await
    }

    /// Refuses a folder whose drive lacks room for the package and, unless `confirmed`,
    /// holds it back for a drive not known to be encrypted. Nothing is written here.
    async fn check_exit_folder(
        &self,
        actor: &str,
        folder: &Path,
        confirmed: bool,
    ) -> Result<Option<DiskEncryption>, Failure> {
        let (data_dir, chosen) = (self.ops.data_dir.clone(), folder.to_path_buf());
        let encryption = tokio::task::spawn_blocking(move || {
            lis_ops::exit_export::check_folder(&data_dir, &chosen)
        })
        .await
        .map_err(|_| Failure::Internal("exit export folder check stopped".to_owned()))??;
        if encryption == Some(DiskEncryption::On) || confirmed {
            return Ok(encryption);
        }
        self.ops
            .exit_folder_pending
            .hold(actor, folder.to_path_buf());
        tracing::info!("exit export folder is not known to be encrypted; confirmation asked");
        Err(BackupError::Invalid(FieldError {
            field: "confirmUnencrypted".to_owned(),
            code: "unencrypted_unconfirmed".to_owned(),
            message: "This folder is on a drive that is not encrypted, or whose encryption \
                      could not be checked. The package holds patient information in plain \
                      files. Confirm that you will keep it as you keep patient records."
                .to_owned(),
        })
        .into())
    }

    pub async fn list_exit_exports(
        &self,
        input: LimitInput,
    ) -> Result<Vec<ExitExportView>, CommandError> {
        self.run(&LIST_EXIT_EXPORTS, |call| async move {
            let limit = checked_limit(input.limit)?;
            self.read(&call, move |conn| {
                let rows = lis_ops::exit_export::list_exit_exports(conn, limit)?;
                let names = crate::commands::people::display_names(
                    conn,
                    rows.iter().map(|row| row.requested_by.as_str()),
                )?;
                Ok::<_, lis_ops::backup::BackupError>(
                    rows.into_iter()
                        .map(|row| exit_export_view(row, &names))
                        .collect(),
                )
            })
            .await
        })
        .await
    }
}

fn request(
    ctx: &mut lis_store::CommandContext<'_>,
    data_dir: &std::path::Path,
    folder: &std::path::Path,
    reason: &str,
    encryption: Option<DiskEncryption>,
) -> Result<ExitExportId, lis_ops::backup::BackupError> {
    lis_ops::exit_export::request_exit_export(ctx, data_dir, folder, reason, encryption)
}

fn requested_view(
    conn: &rusqlite::Connection,
    export_id: ExitExportId,
) -> Result<ExitExportView, lis_ops::backup::BackupError> {
    let row = lis_ops::exit_export::list_exit_exports(conn, 500)?
        .into_iter()
        .find(|row| row.export_id == export_id)
        .ok_or(lis_ops::backup::BackupError::NotFound("exit export"))?;
    let names = crate::commands::people::display_names(conn, [row.requested_by.as_str()])?;
    Ok(exit_export_view(row, &names))
}

fn exit_export_view(
    record: ExitExportRecord,
    names: &std::collections::HashMap<String, String>,
) -> ExitExportView {
    ExitExportView {
        export_id: record.export_id,
        state: record.state.as_str().to_owned(),
        requested_by_display: crate::commands::people::name_of(names, &record.requested_by),
        requested_by: record.requested_by,
        requested_at: record.requested_at,
        finished_at: record.finished_at,
        folder_label: record.folder_label,
        folder_path: record.folder_path,
        reason: record.reason,
        package_name: record.package_name,
        database_bytes: record.database_bytes,
        artifact_count: record.artifact_count,
        manifest_sha256: record.manifest_sha256,
        failure_code: record.failure.map(|failure| failure.as_str().to_owned()),
    }
}
