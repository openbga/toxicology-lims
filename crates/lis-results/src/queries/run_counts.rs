//! What a run's imports gave the run list: when results arrived and how far their technical
//! review has come. Counts only; no result value leaves this query.

use lis_analytical::RunId;
use lis_core::UtcTimestamp;
use rusqlite::Connection;

use crate::ResultError;

/// The results taken from one run's imports.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct RunResultCounts {
    /// When results were last imported for the run, if any were.
    pub imported_at: Option<UtcTimestamp>,
    /// Current results with measurements from the run.
    pub total: i64,
    /// Of those, results whose current revision a technical review approved.
    pub approved: i64,
    /// Of those, results whose current revision no technical review has decided.
    pub waiting: i64,
}

/// The counts for one run. A result counts once, however many measurements of the run support
/// it; a rejected result is in `total` only.
pub fn run_result_counts(
    conn: &Connection,
    run_id: RunId,
) -> Result<RunResultCounts, ResultError> {
    let (imported_at, total, approved, waiting) = conn
        .prepare_cached(
            "SELECT (SELECT max(created_at) FROM res_processing_revisions WHERE run_id = ?1), \
             count(*), coalesce(sum(approved), 0), coalesce(sum(waiting), 0) FROM ( \
             SELECT DISTINCT res.id AS id, \
             EXISTS (SELECT 1 FROM res_review_items i \
                     JOIN res_technical_reviews t ON t.id = i.review_id \
                     WHERE i.result_revision_id = res.current_revision_id \
                     AND t.decision = 'approved') AS approved, \
             NOT EXISTS (SELECT 1 FROM res_review_items i \
                         WHERE i.result_revision_id = res.current_revision_id) AS waiting \
             FROM res_results res \
             JOIN res_revision_evidence e ON e.revision_id = res.current_revision_id \
             JOIN res_measurements m ON m.id = e.measurement_id \
             JOIN ana_v_positions p ON p.position_id = m.position_id \
             WHERE p.run_id = ?1)",
        )?
        .query_row([run_id], |row| {
            Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?))
        })?;
    Ok(RunResultCounts {
        imported_at,
        total,
        approved,
        waiting,
    })
}
