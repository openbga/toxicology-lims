//! The read model of one label job (REQ-SPC-001).

use lis_core::UtcTimestamp;
use serde::Serialize;
use ts_rs::TS;

use crate::model::{ContainerId, LabelJobId, LabelJobKind, LabelOutcome, PrinterId};

/// One label job. `handedOff` means the bytes reached the printer, not that
/// a label printed; no outcome yet means queued.
#[derive(Debug, Clone, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct LabelJobView {
    /// The job.
    pub job_id: LabelJobId,
    /// The container.
    pub container_id: ContainerId,
    /// The printer.
    pub printer_id: PrinterId,
    /// Print or reprint.
    pub kind: LabelJobKind,
    /// When it was requested.
    pub requested_at: UtcTimestamp,
    /// The outcome, once the worker has recorded one.
    pub outcome: Option<LabelOutcome>,
    /// A PHI-free error code for a failed job.
    pub error_code: Option<String>,
    /// The printer's code.
    pub printer_code: String,
    /// The printer's name.
    pub printer_name: String,
    /// Why a reprint was requested, as entered; none for a first print.
    pub reason: Option<String>,
    /// Who requested the job (user ID).
    pub requested_by: String,
    /// Current display name resolved by the engine from the account owner.
    #[ts(optional)]
    pub requested_by_display: Option<String>,
}
