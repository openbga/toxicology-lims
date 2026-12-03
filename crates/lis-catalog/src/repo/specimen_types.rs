//! SQL for specimen type corrections: the current row, its immutable history and what
//! refers to it.

use lis_core::{UserId, UtcTimestamp};
use rusqlite::{Connection, OptionalExtension, params};

use crate::commands::specimen_types::{SpecimenTypeHistoryEntry, SpecimenTypeUse};
use crate::model::SpecimenTypeId;
use crate::repo::lifecycle::IN_EFFECT;
use crate::views::SpecimenTypeView;

/// One revision's facts, as stored in the row and in its history.
#[derive(Clone, Copy)]
pub(crate) struct SpecimenTypeFacts<'a> {
    pub(crate) code: &'a str,
    pub(crate) name: &'a str,
    pub(crate) active: bool,
}

/// `origin` is `registered` or `corrected`; a correction carries its reason.
pub(crate) struct HistoryRow<'a> {
    pub(crate) id: SpecimenTypeId,
    pub(crate) revision: i64,
    pub(crate) facts: SpecimenTypeFacts<'a>,
    pub(crate) recorded_at: UtcTimestamp,
    pub(crate) recorded_by: UserId,
    pub(crate) reason: Option<&'a str>,
    pub(crate) origin: &'static str,
}

pub(crate) fn insert_history(conn: &Connection, row: &HistoryRow<'_>) -> rusqlite::Result<()> {
    conn.prepare_cached(
        "INSERT INTO cat_specimen_type_history (specimen_type_id, revision, code, name, active, \
         recorded_at, recorded_by, reason, origin) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
    )?
    .execute(params![
        row.id,
        row.revision,
        row.facts.code,
        row.facts.name,
        row.facts.active,
        row.recorded_at,
        row.recorded_by,
        row.reason,
        row.origin,
    ])?;
    Ok(())
}

/// Moves the row to `revision`, whose history row must already exist (trigger).
pub(crate) fn update(
    conn: &Connection,
    id: SpecimenTypeId,
    revision: i64,
    facts: &SpecimenTypeFacts<'_>,
) -> rusqlite::Result<()> {
    conn.prepare_cached(
        "UPDATE cat_specimen_types SET code = ?2, name = ?3, active = ?4, revision = ?5 \
         WHERE id = ?1",
    )?
    .execute(params![id, facts.code, facts.name, facts.active, revision])?;
    Ok(())
}

/// The columns [`view`] reads, after the shared directory columns. The use counts cover the
/// versions in effect or in draft, the same ones the usage query lists and retirement checks.

pub(crate) const VIEW_COLUMNS: &str = ", p.active, p.revision, \
     (SELECT COUNT(DISTINCT mv.method_id) FROM cat_method_versions mv \
      WHERE mv.specimen_type_id = p.id \
        AND (mv.status = 'draft' OR (mv.status = 'approved' AND mv.effective_to IS NULL))), \
     (SELECT COUNT(DISTINCT ov.orderable_id) FROM cat_orderable_components c \
      JOIN cat_orderable_versions ov ON ov.id = c.orderable_version_id \
      JOIN cat_method_versions mv ON mv.id = c.method_version_id \
      WHERE mv.specimen_type_id = p.id \
        AND (ov.status = 'draft' OR (ov.status = 'approved' AND ov.effective_to IS NULL)))";

/// One specimen type with its validity policy state, availability and use counts.
pub(crate) fn get(
    conn: &Connection,
    id: SpecimenTypeId,
) -> rusqlite::Result<Option<SpecimenTypeView>> {
    Ok(super::reference::specimen_types(conn)?
        .into_iter()
        .find(|row| row.id == id))
}

pub(crate) fn history(
    conn: &Connection,
    id: SpecimenTypeId,
) -> rusqlite::Result<Vec<SpecimenTypeHistoryEntry>> {
    conn.prepare_cached(
        "SELECT revision, code, name, active, recorded_at, recorded_by, reason, origin \
         FROM cat_specimen_type_history WHERE specimen_type_id = ?1 ORDER BY revision",
    )?
    .query_map([id], |row| {
        Ok(SpecimenTypeHistoryEntry {
            revision: row.get(0)?,
            code: row.get(1)?,
            name: row.get(2)?,
            active: row.get(3)?,
            recorded_at: row.get(4)?,
            recorded_by: row.get(5)?,
            recorded_by_display: None,
            reason: row.get(6)?,
            origin: row.get(7)?,
        })
    })?
    .collect()
}

/// Whether any record refers to the specimen type: method versions, validity policies,
/// specimens and anything added later. The referring columns are read from the schema's
/// foreign keys, so a table added later is covered without listing it here. A key to the
/// code is checked against the code, a key to the ID against the ID. Table and column
/// names come from the schema, never from input.
pub(crate) fn referenced(
    conn: &Connection,
    id: SpecimenTypeId,
    code: &str,
) -> rusqlite::Result<bool> {
    let columns: Vec<(String, String, String)> = conn
        .prepare_cached(
            "SELECT m.name, f.\"from\", f.\"to\" FROM sqlite_schema m, \
             pragma_foreign_key_list(m.name) f \
             WHERE m.type = 'table' AND f.\"table\" = 'cat_specimen_types' \
             AND m.name <> 'cat_specimen_type_history'",
        )?
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))?
        .collect::<Result<_, _>>()?;
    for (table, column, target) in columns {
        let sql = format!("SELECT EXISTS (SELECT 1 FROM \"{table}\" WHERE \"{column}\" = ?1)");
        let found = if target == "code" {
            conn.prepare(&sql)?.query_row([code], |row| row.get(0))?
        } else {
            conn.prepare(&sql)?.query_row([id], |row| row.get(0))?
        };
        if found {
            return Ok(true);
        }
    }
    Ok(false)
}

/// The method versions in effect or in draft for this specimen type.
pub(crate) fn current_methods(
    conn: &Connection,
    id: SpecimenTypeId,
) -> rusqlite::Result<Vec<SpecimenTypeUse>> {
    let sql = format!(
        "SELECT m.id, m.code, m.name, v.version, v.status FROM cat_method_versions v \
         JOIN cat_methods m ON m.id = v.method_id \
         WHERE v.specimen_type_id = ?1 AND (v.status = 'draft' OR ({IN_EFFECT})) \
         ORDER BY m.code, v.version"
    );
    uses(conn, &sql, id)
}

/// The test and panel versions in effect or in draft whose methods use this specimen type.
pub(crate) fn current_tests(
    conn: &Connection,
    id: SpecimenTypeId,
) -> rusqlite::Result<Vec<SpecimenTypeUse>> {
    uses(
        conn,
        "SELECT DISTINCT o.id, o.code, o.name, v.version, v.status FROM cat_orderable_components c \
         JOIN cat_orderable_versions v ON v.id = c.orderable_version_id \
         JOIN cat_orderables o ON o.id = v.orderable_id \
         JOIN cat_method_versions mv ON mv.id = c.method_version_id \
         WHERE mv.specimen_type_id = ?1 \
           AND (v.status = 'draft' OR (v.status = 'approved' AND v.effective_to IS NULL)) \
         ORDER BY o.code, v.version",
        id,
    )
}

fn uses(
    conn: &Connection,
    sql: &str,
    id: SpecimenTypeId,
) -> rusqlite::Result<Vec<SpecimenTypeUse>> {
    conn.prepare_cached(sql)?
        .query_map([id], |row| {
            Ok(SpecimenTypeUse {
                id: row.get(0)?,
                code: row.get(1)?,
                name: row.get(2)?,
                version: row.get(3)?,
                status: row.get(4)?,
            })
        })?
        .collect()
}

/// The one-row existence check the command uses before correcting.
pub(crate) fn exists(conn: &Connection, id: SpecimenTypeId) -> rusqlite::Result<bool> {
    Ok(conn
        .prepare_cached("SELECT 1 FROM cat_specimen_types WHERE id = ?1")?
        .query_row([id], |_| Ok(()))
        .optional()?
        .is_some())
}
