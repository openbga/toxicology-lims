//! What the Exit export page and its dialog show before an export (#5086, #5087): the size
//! and space of the package an export would write now, and what changed since the last
//! export that ended verified. Read-only; the numbers are facts of the database and the
//! data folder, never patient information.

use lis_core::{CommandError, UtcTimestamp};
use lis_ops::backup::BackupError;
use lis_ops::exit_export::{EXIT_EXPORT, REQUEST_EXIT_EXPORT};
use rusqlite::{Connection, params};
use serde::Serialize;
use ts_rs::TS;

use super::GET_EXIT_EXPORT_OVERVIEW;
use crate::engine::Engine;
use crate::pipeline::Failure;

/// The package an export would write now.
#[derive(Debug, Clone, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ExitExportOverview {
    /// The database copy, an upper bound.
    #[ts(type = "number")]
    pub database_bytes: u64,
    /// Stored files the package would copy.
    #[ts(type = "number")]
    pub artifact_count: u64,
    /// Their total length.
    #[ts(type = "number")]
    pub artifact_bytes: u64,
    /// Free space the chosen drive needs.
    #[ts(type = "number")]
    pub needed_bytes: u64,
    /// What happened since the last verified export; none when there is none.
    pub changes_since: Option<ExitExportChanges>,
}

/// What is not in the newest verified package.
#[derive(Debug, Clone, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ExitExportChanges {
    /// When that export was requested; the audit streams were sealed just after.
    pub since: UtcTimestamp,
    /// Audit events recorded since, not counting exit exports' own.
    #[ts(type = "number")]
    pub audit_events: u64,
    /// Report revisions released since.
    #[ts(type = "number")]
    pub reports: u64,
}

impl Engine {
    pub async fn get_exit_export_overview(&self) -> Result<ExitExportOverview, CommandError> {
        self.run(&GET_EXIT_EXPORT_OVERVIEW, |call| async move {
            self.authorize(&call).await?;
            let data_dir = self.ops.data_dir.clone();
            let estimate =
                tokio::task::spawn_blocking(move || lis_ops::exit_export::estimate(&data_dir))
                    .await
                    .map_err(|_| Failure::Internal("exit export estimate stopped".to_owned()))?
                    .map_err(BackupError::from)?;
            let changes_since = self.read(&call, changes_since).await?;
            Ok(ExitExportOverview {
                database_bytes: estimate.database_bytes,
                artifact_count: estimate.artifact_count,
                artifact_bytes: estimate.artifact_bytes,
                needed_bytes: estimate.needed_bytes,
                changes_since,
            })
        })
        .await
    }
}

fn changes_since(conn: &Connection) -> Result<Option<ExitExportChanges>, BackupError> {
    let Some(since) = lis_ops::exit_export::last_succeeded_at(conn)? else {
        return Ok(None);
    };
    let audit_events: i64 = conn.query_row(
        "SELECT count(*) FROM audit_events WHERE recorded_at > ?1 AND action NOT IN (?2, ?3)",
        params![since, REQUEST_EXIT_EXPORT, EXIT_EXPORT],
        |row| row.get(0),
    )?;
    let reports: i64 = conn.query_row(
        "SELECT count(*) FROM rpt_revisions WHERE released_at > ?1",
        [since],
        |row| row.get(0),
    )?;
    Ok(Some(ExitExportChanges {
        since,
        audit_events: u64::try_from(audit_events).unwrap_or(0),
        reports: u64::try_from(reports).unwrap_or(0),
    }))
}
