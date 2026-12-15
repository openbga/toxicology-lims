//! What each ordering practitioner has sent: the latest order and the orders of the last
//! 30 days (the Practitioners list and panel). Counts and one order number from the
//! clinic; no patient data.

use lis_core::UtcTimestamp;
use lis_identity::PractitionerId;
use rusqlite::{Connection, params};
use serde::Serialize;
use ts_rs::TS;

use crate::error::ReportingError;

/// Seconds in the window of "orders in the last 30 days".
const WINDOW_SECONDS: i64 = 30 * 24 * 60 * 60;

/// One practitioner's activity.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct PractitionerActivityView {
    pub practitioner_id: PractitionerId,
    /// When the practitioner's latest order was received; absent when there is none.
    #[ts(optional)]
    pub last_order_at: Option<UtcTimestamp>,
    /// The clinic's own number of that order, when it supplied one.
    #[ts(optional)]
    pub last_order_ref: Option<String>,
    /// Orders received in the 30 days before now, in any state.
    #[ts(type = "number")]
    pub orders_last_30_days: i64,
}

/// The activity of every practitioner, including retired ones. `now` is the engine's clock.
pub fn practitioner_activity(
    conn: &Connection,
    now: UtcTimestamp,
) -> Result<Vec<PractitionerActivityView>, ReportingError> {
    let since = now.unix_seconds() - WINDOW_SECONDS;
    let mut statement = conn.prepare_cached(
        "SELECT p.id, \
            (SELECT o.received_at FROM ord_orders o WHERE o.practitioner_id = p.id \
             ORDER BY o.received_at DESC, o.id DESC LIMIT 1), \
            (SELECT o.placer_order_id FROM ord_orders o WHERE o.practitioner_id = p.id \
             ORDER BY o.received_at DESC, o.id DESC LIMIT 1), \
            (SELECT count(*) FROM ord_orders o \
             WHERE o.practitioner_id = p.id AND unixepoch(o.received_at) >= ?1) \
         FROM idn_practitioners p ORDER BY p.id",
    )?;
    let rows = statement
        .query_map(params![since], |row| {
            Ok(PractitionerActivityView {
                practitioner_id: row.get(0)?,
                last_order_at: row.get(1)?,
                last_order_ref: row.get(2)?,
                orders_last_30_days: row.get(3)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}
