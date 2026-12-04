//! What each ordering client has sent and received: its latest order, its orders of the last
//! 30 days and its released reports (the Clients list and page). Counts and one order number
//! from the clinic; no patient data.

use lis_core::UtcTimestamp;
use lis_identity::ClientId;
use rusqlite::{Connection, params};
use serde::Serialize;
use ts_rs::TS;

use crate::error::ReportingError;

/// Seconds in the window of "orders in the last 30 days".
const WINDOW_SECONDS: i64 = 30 * 24 * 60 * 60;

/// One client's activity.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ClientActivityView {
    pub client_id: ClientId,
    /// When the client's latest order was received; absent when it has sent none.
    #[ts(optional)]
    pub last_order_at: Option<UtcTimestamp>,
    /// The clinic's own number of that order, when it supplied one.
    #[ts(optional)]
    pub last_order_ref: Option<String>,
    /// Orders received in the 30 days before now, in any state.
    #[ts(type = "number")]
    pub orders_last_30_days: i64,
    /// Reports with a released revision, for the client's orders.
    #[ts(type = "number")]
    pub reports_released: i64,
}

/// The activity of every client, including retired ones, by client. `now` is the engine's clock.
pub fn client_activity(
    conn: &Connection,
    now: UtcTimestamp,
) -> Result<Vec<ClientActivityView>, ReportingError> {
    let since = now.unix_seconds() - WINDOW_SECONDS;
    let mut statement = conn.prepare_cached(
        "SELECT c.id, \
            (SELECT o.received_at FROM ord_orders o WHERE o.client_id = c.id \
             ORDER BY o.received_at DESC, o.id DESC LIMIT 1), \
            (SELECT o.placer_order_id FROM ord_orders o WHERE o.client_id = c.id \
             ORDER BY o.received_at DESC, o.id DESC LIMIT 1), \
            (SELECT count(*) FROM ord_orders o \
             WHERE o.client_id = c.id AND unixepoch(o.received_at) >= ?1), \
            (SELECT count(DISTINCT v.report_id) FROM rpt_v_revisions v \
             JOIN spc_specimens s ON s.id = v.specimen_id \
             JOIN spc_collections sc ON sc.id = s.collection_id \
             JOIN spc_accessions a ON a.id = sc.accession_id \
             JOIN ord_orders o ON o.id = a.order_id \
             WHERE o.client_id = c.id) \
         FROM idn_client_organizations c ORDER BY c.id",
    )?;
    let rows = statement
        .query_map(params![since], |row| {
            Ok(ClientActivityView {
                client_id: row.get(0)?,
                last_order_at: row.get(1)?,
                last_order_ref: row.get(2)?,
                orders_last_30_days: row.get(3)?,
                reports_released: row.get(4)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}
