//! Which specimens of a set of orders have been tested (REQ-ORD-001): the order list
//! combines this with the reports to say how far an order has gone. Only ids come out, no
//! labels, results or demographics.

use std::collections::BTreeMap;

use lis_orders::OrderId;
use lis_specimens::SpecimenId;
use lis_store::StoreError;
use rusqlite::Connection;

/// The specimens of each listed order that have at least one execution, active or failed,
/// in one query. An order with none is absent from the map.
pub fn tested_specimens(
    conn: &Connection,
    order_ids: &[OrderId],
) -> Result<BTreeMap<OrderId, Vec<SpecimenId>>, StoreError> {
    // Hyphenated UUIDs need no JSON escaping.
    let ids = order_ids
        .iter()
        .map(|id| format!("\"{id}\""))
        .collect::<Vec<_>>()
        .join(",");
    let mut statement = conn.prepare_cached(
        "SELECT DISTINCT a.order_id, s.id FROM ana_executions e \
         JOIN spc_containers c ON c.id = e.container_id \
         JOIN spc_specimens s ON s.id = c.specimen_id \
         JOIN spc_collections col ON col.id = s.collection_id \
         JOIN spc_accessions a ON a.id = col.accession_id \
         WHERE a.order_id IN (SELECT value FROM json_each(?1)) \
         ORDER BY a.order_id, s.id",
    )?;
    let rows = statement.query_map([format!("[{ids}]")], |row| {
        Ok((row.get::<_, OrderId>(0)?, row.get::<_, SpecimenId>(1)?))
    })?;
    let mut tested: BTreeMap<OrderId, Vec<SpecimenId>> = BTreeMap::new();
    for row in rows {
        let (order_id, specimen_id) = row?;
        tested.entry(order_id).or_default().push(specimen_id);
    }
    Ok(tested)
}
