//! How long reports took from receipt of the specimen to their first release (the Today page's
//! turnaround chart). Times only: no report, accession or patient identifier.

use lis_core::UtcTimestamp;
use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::error::{ReportingError, invalid};

/// The longest window a caller may ask for, in days.
const MAX_DAYS: u32 = 180;
/// Most releases returned, so one answer stays small however busy the laboratory.
const MAX_ROWS: i64 = 20_000;
const SECONDS_PER_DAY: i64 = 24 * 60 * 60;

/// Input of `list_report_turnarounds`.
#[derive(Debug, Clone, Deserialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[ts(export)]
pub struct ListReportTurnaroundsInput {
    /// How many days back to look, from 1 to 180.
    pub days: u32,
}

/// One report's first release and how long it took after the specimen was received.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ReportTurnaroundView {
    /// When the report's first revision was released.
    pub released_at: UtcTimestamp,
    /// Seconds from the specimen's receipt to that release; never negative.
    #[ts(type = "number")]
    pub seconds: i64,
}

/// The first release of every report released in the last `days` days, oldest first. `now` is
/// the engine's clock. A report's later revisions (supplements, corrections) are not counted.
pub fn report_turnarounds(
    conn: &Connection,
    now: UtcTimestamp,
    input: &ListReportTurnaroundsInput,
) -> Result<Vec<ReportTurnaroundView>, ReportingError> {
    if input.days == 0 || input.days > MAX_DAYS {
        return Err(invalid(
            "days",
            "out_of_range",
            "Choose from 1 to 180 days.",
        ));
    }
    let since = now.unix_seconds() - i64::from(input.days) * SECONDS_PER_DAY;
    let mut statement = conn.prepare_cached(
        "SELECT r.released_at, \
                max(0, unixepoch(r.released_at) - unixepoch(s.received_at)) \
         FROM rpt_revisions r \
         JOIN rpt_reports p ON p.id = r.report_id \
         JOIN spc_specimens s ON s.id = p.specimen_id \
         WHERE r.revision_no = 1 AND unixepoch(r.released_at) >= ?1 \
         ORDER BY r.released_at, r.id LIMIT ?2",
    )?;
    let rows = statement
        .query_map(params![since, MAX_ROWS], |row| {
            Ok(ReportTurnaroundView {
                released_at: row.get(0)?,
                seconds: row.get(1)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}
