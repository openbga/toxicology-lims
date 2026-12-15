//! The clients and locations each practitioner orders for. This is configuration only: it
//! never fills in, limits or infers the scope of an order (AGENTS.md domain invariants).
use crate::error::{IdentityError, invalid};
use crate::model::{ClientId, ClientLocationId, PractitionerId};
use crate::repo::organizations::client_exists;
use lis_core::UtcTimestamp;
use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use ts_rs::TS;

/// Most clients and locations one practitioner can order for.
const LINKS_MAX: usize = 50;

/// A client a practitioner orders for, or one of its locations when `client_location_id`
/// is set.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Deserialize, Serialize, TS)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
#[ts(export)]
pub struct OrdersFor {
    /// The client; for a location link, the location's own client.
    pub client_id: ClientId,
    /// The location, when the practitioner orders for one location of the client only.
    #[serde(default)]
    #[ts(optional = nullable)]
    pub client_location_id: Option<ClientLocationId>,
}

/// Checks the submitted links and returns them sorted without duplicates: every client and
/// location exists and each location belongs to its client.
pub(crate) fn normalize(
    conn: &Connection,
    links: &[OrdersFor],
) -> Result<Vec<OrdersFor>, IdentityError> {
    if links.len() > LINKS_MAX {
        return Err(invalid(
            "ordersFor",
            "too_many",
            "Choose at most 50 clients or locations.",
        ));
    }
    let mut set = links.to_vec();
    set.sort();
    set.dedup();
    for link in &set {
        if !client_exists(conn, link.client_id)? {
            return Err(invalid(
                "ordersFor",
                "unknown_client",
                "Choose clients and locations from the list.",
            ));
        }
        if let Some(location) = link.client_location_id {
            let owner: Option<ClientId> = conn
                .query_row(
                    "SELECT client_id FROM idn_client_locations WHERE id = ?1",
                    [location],
                    |row| row.get(0),
                )
                .optional()?;
            if owner != Some(link.client_id) {
                return Err(invalid(
                    "ordersFor",
                    "wrong_client",
                    "Choose a location that belongs to its client.",
                ));
            }
        }
    }
    Ok(set)
}

/// The links as the JSON the directory history stores with each revision.
pub(crate) fn to_json(links: &[OrdersFor]) -> String {
    serde_json::to_string(links).unwrap_or_else(|_| "[]".to_owned())
}

/// The links as names, such as `Clinic, Clinic › Annex`, or `None` for no links.
pub(crate) fn names(conn: &Connection, links: &[OrdersFor]) -> rusqlite::Result<String> {
    let mut names = links
        .iter()
        .map(|link| match link.client_location_id {
            Some(location) => conn.query_row(
                "SELECT c.name || ' › ' || l.name FROM idn_client_locations l \
                 JOIN idn_client_organizations c ON c.id = l.client_id WHERE l.id = ?1",
                [location],
                |row| row.get::<_, String>(0),
            ),
            None => conn.query_row(
                "SELECT name FROM idn_client_organizations WHERE id = ?1",
                [link.client_id],
                |row| row.get(0),
            ),
        })
        .collect::<rusqlite::Result<Vec<_>>>()?;
    names.sort();
    Ok(if names.is_empty() {
        "None".to_owned()
    } else {
        names.join(", ")
    })
}

/// The links of a stored revision; none when it predates them or the text is not a link list.
pub(crate) fn from_json(text: Option<String>) -> Option<Vec<OrdersFor>> {
    serde_json::from_str(&text?).ok()
}

/// When a practitioner started ordering for a client or location; read-only, shown beside
/// each link.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct LinkedSince {
    /// The client; for a location link, the location's own client.
    pub client_id: ClientId,
    /// The location, when the link is to one location of the client only.
    #[ts(optional = nullable)]
    pub client_location_id: Option<ClientLocationId>,
    /// When the link was made; kept when a later correction leaves it in place.
    pub linked_at: UtcTimestamp,
}

/// A link and when it was made.
type Link = (OrdersFor, UtcTimestamp);

fn link_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<(PractitionerId, Link)> {
    Ok((
        row.get(0)?,
        (
            OrdersFor {
                client_id: row.get(1)?,
                client_location_id: row.get(2)?,
            },
            row.get(3)?,
        ),
    ))
}

/// The links as a view shows them: who the practitioner orders for, and since when.
pub(crate) fn split(links: Vec<Link>) -> (Vec<OrdersFor>, Vec<LinkedSince>) {
    links
        .into_iter()
        .map(|(link, linked_at)| {
            let since = LinkedSince {
                client_id: link.client_id,
                client_location_id: link.client_location_id,
                linked_at,
            };
            (link, since)
        })
        .unzip()
}

/// Every practitioner's links, sorted.
pub(crate) fn all(conn: &Connection) -> rusqlite::Result<BTreeMap<PractitionerId, Vec<Link>>> {
    let mut links: BTreeMap<PractitionerId, Vec<Link>> = BTreeMap::new();
    let mut statement = conn.prepare_cached(
        "SELECT practitioner_id, client_id, client_location_id, linked_at \
         FROM idn_practitioner_clients",
    )?;
    for row in statement.query_map([], link_from_row)? {
        let (practitioner, link) = row?;
        links.entry(practitioner).or_default().push(link);
    }
    for each in links.values_mut() {
        each.sort();
    }
    Ok(links)
}

/// One practitioner's links, sorted.
pub(crate) fn of(conn: &Connection, id: PractitionerId) -> rusqlite::Result<Vec<Link>> {
    let mut links = conn
        .prepare_cached(
            "SELECT practitioner_id, client_id, client_location_id, linked_at \
             FROM idn_practitioner_clients WHERE practitioner_id = ?1",
        )?
        .query_map([id], link_from_row)?
        .map(|row| row.map(|(_, link)| link))
        .collect::<rusqlite::Result<Vec<_>>>()?;
    links.sort();
    Ok(links)
}

/// Replaces the practitioner's links with `links`, already checked by [`normalize`]. A link
/// that stays keeps the date it was made; only the removed and the new ones change.
pub(crate) fn replace(
    conn: &Connection,
    id: PractitionerId,
    links: &[OrdersFor],
    now: UtcTimestamp,
) -> rusqlite::Result<()> {
    for (old, _) in of(conn, id)? {
        if !links.contains(&old) {
            conn.execute(
                "DELETE FROM idn_practitioner_clients \
                 WHERE practitioner_id = ?1 AND client_id = ?2 AND client_location_id IS ?3",
                params![id, old.client_id, old.client_location_id],
            )?;
        }
    }
    let mut insert = conn.prepare_cached(
        "INSERT OR IGNORE INTO idn_practitioner_clients \
         (practitioner_id, client_id, client_location_id, linked_at) VALUES (?1, ?2, ?3, ?4)",
    )?;
    for link in links {
        insert.execute(params![id, link.client_id, link.client_location_id, now])?;
    }
    Ok(())
}
