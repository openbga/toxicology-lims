//! Which specimens have a report in effect (REQ-ORD-001): the order list combines this with
//! the tested specimens to say when an order is reported. Only ids come out.

use std::collections::BTreeSet;

use lis_specimens::SpecimenId;
use lis_store::StoreError;
use rusqlite::Connection;

/// The listed specimens that have a released report revision and no withdrawal, in one
/// query. A report that was only prepared, or was withdrawn, does not count.
pub fn reported_specimens(
    conn: &Connection,
    specimen_ids: &[SpecimenId],
) -> Result<BTreeSet<SpecimenId>, StoreError> {
    // Hyphenated UUIDs need no JSON escaping.
    let ids = specimen_ids
        .iter()
        .map(|id| format!("\"{id}\""))
        .collect::<Vec<_>>()
        .join(",");
    let mut statement = conn.prepare_cached(
        "SELECT r.specimen_id FROM rpt_reports r \
         WHERE r.specimen_id IN (SELECT value FROM json_each(?1)) \
           AND EXISTS (SELECT 1 FROM rpt_revisions v WHERE v.report_id = r.id) \
           AND NOT EXISTS (SELECT 1 FROM rpt_withdrawals w WHERE w.report_id = r.id)",
    )?;
    let rows = statement.query_map([format!("[{ids}]")], |row| row.get::<_, SpecimenId>(0))?;
    Ok(rows.collect::<Result<_, _>>()?)
}
