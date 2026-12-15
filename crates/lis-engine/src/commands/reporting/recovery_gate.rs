//! The open recovery reconciliation shown on the report workspace and the candidate.

use lis_core::{UserId, UtcTimestamp};
use lis_reporting::{CandidateId, CandidateView, ReportWorkspace, ReportingError};
use lis_specimens::SpecimenId;

/// What a candidate prepared now would contain. Release waits while the recovery reconciliation
/// is open, so a workspace that could prepare a candidate shows that reason too. Preparing stays
/// allowed; release is refused.
pub(super) fn workspace(
    conn: &rusqlite::Connection,
    specimen_id: SpecimenId,
    viewer: UserId,
    now: UtcTimestamp,
) -> Result<ReportWorkspace, ReportingError> {
    let mut workspace = lis_reporting::report_workspace(conn, specimen_id, viewer, now)?;
    if !workspace.allowed_actions.is_empty() {
        workspace
            .preview
            .gates
            .extend(crate::report_rendering::recovery_gate(conn)?);
    }
    Ok(workspace)
}

/// A candidate that could be released shows the open recovery reconciliation as a gate and
/// offers no release, so nobody enters a password for a release that cannot succeed.
pub(super) fn candidate(
    conn: &rusqlite::Connection,
    candidate_id: CandidateId,
    now: UtcTimestamp,
) -> Result<CandidateView, ReportingError> {
    let mut candidate = lis_reporting::get_candidate(conn, candidate_id, now)?;
    if candidate.allowed_actions.is_empty() {
        return Ok(candidate);
    }
    if let Some(gate) = crate::report_rendering::recovery_gate(conn)? {
        candidate.gates.push(gate);
        candidate.allowed_actions.clear();
    }
    Ok(candidate)
}
