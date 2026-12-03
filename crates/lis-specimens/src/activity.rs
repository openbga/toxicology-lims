//! What is going on at each label printer and storage location (REQ-SPC-001, REQ-SPC-003):
//! the setup lists combine these counts with the configuration. The counts carry no
//! container; the lists of jobs and containers disclose label codes and accession numbers, so
//! the engine audits them.

use lis_core::UtcTimestamp;
use rusqlite::{Connection, params};
use serde::Serialize;
use ts_rs::TS;

use crate::error::SpecimenError;
use crate::model::{
    ContainerId, ExcursionId, LabelJobId, LabelJobKind, LabelOutcome, LocationId, PrinterId,
};

/// A printer's recent work: its last label job, the last label handed off and the failures
/// since a given time.
#[derive(Debug, Clone, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct PrinterActivity {
    /// The printer.
    pub printer_id: PrinterId,
    /// When the outcome of its latest label job was recorded; none before the first job.
    pub last_print_at: Option<UtcTimestamp>,
    /// What became of that job: handed off or failed.
    pub last_print_outcome: Option<LabelOutcome>,
    /// A PHI-free error code when that job failed.
    pub last_print_error: Option<String>,
    /// When a label was last handed off to the printer; none until the first.
    pub last_handed_off_at: Option<UtcTimestamp>,
    /// Jobs that failed since the start of the period asked for.
    #[ts(type = "number")]
    pub failed_today: i64,
}

/// Every printer's activity; `since` is the start of today in the laboratory's time zone.
pub fn printer_activity(
    conn: &Connection,
    since: UtcTimestamp,
) -> Result<Vec<PrinterActivity>, SpecimenError> {
    Ok(conn
        .prepare_cached(
            "SELECT p.id, \
             (SELECT o.recorded_at FROM spc_label_jobs j \
              JOIN spc_label_job_outcomes o ON o.job_id = j.id \
              WHERE j.printer_id = p.id ORDER BY o.recorded_at DESC, o.job_id DESC LIMIT 1), \
             (SELECT o.outcome FROM spc_label_jobs j \
              JOIN spc_label_job_outcomes o ON o.job_id = j.id \
              WHERE j.printer_id = p.id ORDER BY o.recorded_at DESC, o.job_id DESC LIMIT 1), \
             (SELECT o.error_code FROM spc_label_jobs j \
              JOIN spc_label_job_outcomes o ON o.job_id = j.id \
              WHERE j.printer_id = p.id ORDER BY o.recorded_at DESC, o.job_id DESC LIMIT 1), \
             (SELECT MAX(o.recorded_at) FROM spc_label_jobs j \
              JOIN spc_label_job_outcomes o ON o.job_id = j.id \
              WHERE j.printer_id = p.id AND o.outcome = 'handed_off'), \
             (SELECT COUNT(*) FROM spc_label_jobs j \
              JOIN spc_label_job_outcomes o ON o.job_id = j.id \
              WHERE j.printer_id = p.id AND o.outcome = 'failed' AND o.recorded_at >= ?1) \
             FROM spc_printers p ORDER BY p.code",
        )?
        .query_map(params![since], |row| {
            Ok(PrinterActivity {
                printer_id: row.get(0)?,
                last_print_at: row.get(1)?,
                last_print_outcome: row.get(2)?,
                last_print_error: row.get(3)?,
                last_handed_off_at: row.get(4)?,
                failed_today: row.get(5)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?)
}

/// One of a printer's recent label jobs, with the label code of its container.
#[derive(Debug, Clone, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct PrinterJob {
    /// The job.
    pub job_id: LabelJobId,
    /// Print or reprint.
    pub kind: LabelJobKind,
    /// When it was requested.
    pub requested_at: UtcTimestamp,
    /// The outcome, once the worker has recorded one.
    pub outcome: Option<LabelOutcome>,
    /// A PHI-free error code for a failed job.
    pub error_code: Option<String>,
    /// The label code of the container the label is for.
    pub label_code: String,
}

/// The printer's most recent label jobs, newest first, at most `limit`. The result discloses
/// label codes, so the engine audits the read.
pub fn printer_jobs(
    conn: &Connection,
    printer_id: PrinterId,
    limit: u32,
) -> Result<Vec<PrinterJob>, SpecimenError> {
    Ok(conn
        .prepare_cached(
            "SELECT j.id, j.kind, j.requested_at, o.outcome, o.error_code, c.label_code \
             FROM spc_label_jobs j \
             LEFT JOIN spc_label_job_outcomes o ON o.job_id = j.id \
             JOIN spc_containers c ON c.id = j.container_id \
             WHERE j.printer_id = ?1 ORDER BY j.requested_at DESC, j.id DESC LIMIT ?2",
        )?
        .query_map(params![printer_id, limit], |row| {
            Ok(PrinterJob {
                job_id: row.get(0)?,
                kind: row.get(1)?,
                requested_at: row.get(2)?,
                outcome: row.get(3)?,
                error_code: row.get(4)?,
                label_code: row.get(5)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?)
}

/// A storage location's current contents and open excursions, in counts.
#[derive(Debug, Clone, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct LocationActivity {
    /// The location.
    pub location_id: LocationId,
    /// Containers stored there now: those whose latest move is to it and that are not disposed.
    #[ts(type = "number")]
    pub containers_here: i64,
    /// Storage excursions at the location that are not assessed yet.
    #[ts(type = "number")]
    pub open_excursions: i64,
}

/// Every location's counts.
pub fn location_activity(conn: &Connection) -> Result<Vec<LocationActivity>, SpecimenError> {
    Ok(conn
        .prepare_cached(
            "SELECT l.id, \
             (SELECT COUNT(*) FROM spc_containers c WHERE c.state <> 'disposed' AND \
              (SELECT e.location_id FROM spc_location_events e WHERE e.container_id = c.id \
               ORDER BY e.moved_at DESC, e.id DESC LIMIT 1) = l.id), \
             (SELECT COUNT(*) FROM spc_excursions x WHERE x.location_id = l.id \
              AND x.state = 'open') \
             FROM spc_locations l ORDER BY l.code",
        )?
        .query_map([], |row| {
            Ok(LocationActivity {
                location_id: row.get(0)?,
                containers_here: row.get(1)?,
                open_excursions: row.get(2)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?)
}

/// A container stored at a location now.
#[derive(Debug, Clone, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct StoredContainer {
    /// The container.
    pub container_id: ContainerId,
    /// Its label code.
    pub label_code: String,
    /// Its accession number.
    pub accession_number: String,
    /// When it was moved here.
    pub moved_at: UtcTimestamp,
}

/// The containers stored at the location now, most recently moved first, at most `limit`.
/// The result discloses label codes and accession numbers, so the engine audits the read.
pub fn location_containers(
    conn: &Connection,
    location_id: LocationId,
    limit: u32,
) -> Result<Vec<StoredContainer>, SpecimenError> {
    Ok(conn
        .prepare_cached(
            "SELECT v.container_id, v.label_code, v.accession_number, e.moved_at \
             FROM spc_location_events e \
             JOIN spc_containers c ON c.id = e.container_id \
             JOIN spc_v_containers v ON v.container_id = e.container_id \
             WHERE e.location_id = ?1 AND c.state <> 'disposed' \
               AND e.id = (SELECT e2.id FROM spc_location_events e2 \
                           WHERE e2.container_id = e.container_id \
                           ORDER BY e2.moved_at DESC, e2.id DESC LIMIT 1) \
             ORDER BY e.moved_at DESC, e.id DESC LIMIT ?2",
        )?
        .query_map(params![location_id, limit], |row| {
            Ok(StoredContainer {
                container_id: row.get(0)?,
                label_code: row.get(1)?,
                accession_number: row.get(2)?,
                moved_at: row.get(3)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?)
}

/// An excursion at a location that is not assessed yet.
#[derive(Debug, Clone, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct OpenExcursion {
    /// The excursion.
    pub excursion_id: ExcursionId,
    /// When it began.
    pub observed_from: UtcTimestamp,
    /// When it ended, if it did.
    pub observed_to: Option<UtcTimestamp>,
    /// What was observed, as recorded.
    pub description: String,
}

/// The location's excursions that are not assessed yet, newest first, at most `limit`.
pub fn location_open_excursions(
    conn: &Connection,
    location_id: LocationId,
    limit: u32,
) -> Result<Vec<OpenExcursion>, SpecimenError> {
    Ok(conn
        .prepare_cached(
            "SELECT id, observed_from, observed_to, description FROM spc_excursions \
             WHERE location_id = ?1 AND state = 'open' \
             ORDER BY observed_from DESC, id DESC LIMIT ?2",
        )?
        .query_map(params![location_id, limit], |row| {
            Ok(OpenExcursion {
                excursion_id: row.get(0)?,
                observed_from: row.get(1)?,
                observed_to: row.get(2)?,
                description: row.get(3)?,
            })
        })?
        .collect::<rusqlite::Result<_>>()?)
}
