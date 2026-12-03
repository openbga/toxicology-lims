//! The worklist overview (REQ-ANA-001): for each method the laboratory can run, the
//! versions open for work, how many accepted containers wait and the oldest receipt.
//! Counts and times come from the worklist itself and the stored runs; nothing is
//! interpreted. No result carries labels, accession numbers or demographics.

use std::collections::BTreeSet;

use lis_catalog::{MethodId, MethodVersionId, VersionStatus};
use lis_core::UtcTimestamp;
use rusqlite::Connection;
use serde::Serialize;
use ts_rs::TS;

use super::waiting_containers;
use super::runs::{ListRunsPageInput, list_runs_page};
use crate::error::AnalyticalError;

/// One approved version of a method that can start a run.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct WorklistVersion {
    /// The method version.
    pub method_version_id: MethodVersionId,
    /// Version number within the method.
    #[ts(type = "number")]
    pub version: i64,
    /// Its effective period is still open: the version new orders use. An older approved
    /// version stays open for orders placed under it.
    pub current: bool,
    /// Containers waiting for a run of this version, the ones its own worklist lists.
    #[ts(type = "number")]
    pub waiting: usize,
}

/// A method with the accepted containers waiting for any of its approved versions.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct WorklistMethod {
    /// The method.
    pub method_id: MethodId,
    /// Lab-defined code.
    pub code: String,
    /// Display name.
    pub name: String,
    /// Approved versions, oldest first. The current one is the version in effect.
    pub versions: Vec<WorklistVersion>,
    /// Distinct containers waiting for a run of the method, over all its approved versions.
    #[ts(type = "number")]
    pub waiting: usize,
    /// When the oldest of those containers was received; none when nothing waits.
    pub oldest_received_at: Option<UtcTimestamp>,
    /// The method of the most recently created run, whoever created it.
    pub last_used: bool,
}

/// The methods with their waiting containers, and how many distinct containers wait in all.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct WorklistOverview {
    /// Every method with an approved version: most waiting first, then by code. Methods with
    /// nothing waiting stay in the list.
    pub methods: Vec<WorklistMethod>,
    /// Distinct containers waiting for any method; a container waiting for two methods counts
    /// once, so this is not the sum of the methods' counts.
    #[ts(type = "number")]
    pub waiting: usize,
}

/// Every method with an approved version, with its waiting containers, and the number of
/// distinct containers waiting in all.
pub fn worklist_overview(conn: &Connection) -> Result<WorklistOverview, AnalyticalError> {
    let last_used = last_used_method(conn)?;
    let mut methods = Vec::new();
    let mut everywhere = BTreeSet::new();
    for method in lis_catalog::list_methods(conn)? {
        let approved: Vec<_> = lis_catalog::list_method_versions(conn, method.id)?
            .into_iter()
            .filter(|version| version.lifecycle.status == VersionStatus::Approved)
            .collect();
        if approved.is_empty() {
            continue;
        }
        let mut containers = BTreeSet::new();
        let mut oldest: Option<UtcTimestamp> = None;
        let mut versions = Vec::with_capacity(approved.len());
        for version in approved {
            let waiting = waiting_containers(conn, version.id, |container, specimen, _, _| {
                (container.container_id, specimen.received_at)
            })?;
            for (container_id, received_at) in &waiting {
                containers.insert(*container_id);
                oldest = Some(oldest.map_or(*received_at, |at| at.min(*received_at)));
            }
            versions.push(WorklistVersion {
                method_version_id: version.id,
                version: version.version,
                current: version.lifecycle.is_current(),
                waiting: waiting.len(),
            });
        }
        everywhere.extend(containers.iter().copied());
        methods.push(WorklistMethod {
            method_id: method.id,
            code: method.code,
            name: method.name,
            versions,
            waiting: containers.len(),
            oldest_received_at: oldest,
            last_used: last_used == Some(method.id),
        });
    }
    methods.sort_by(|a, b| b.waiting.cmp(&a.waiting).then_with(|| a.code.cmp(&b.code)));
    Ok(WorklistOverview {
        methods,
        waiting: everywhere.len(),
    })
}

/// The method of the newest run, or none before the first run.
fn last_used_method(conn: &Connection) -> Result<Option<MethodId>, AnalyticalError> {
    let newest = list_runs_page(
        conn,
        ListRunsPageInput {
            state: None,
            instrument_id: None,
            method_version_id: None,
            method_code: None,
            search: None,
            after_run_id: None,
            limit: 1,
        },
    )?;
    newest
        .first()
        .map(|run| lis_catalog::get_method_version(conn, run.method_version_id))
        .transpose()
        .map(|version| version.map(|version| version.method_id))
        .map_err(AnalyticalError::from)
}
