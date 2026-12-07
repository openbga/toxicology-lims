//! Accessions, specimens, containers, orders, storage locations, excursions and holds as audit
//! records: the accession number, container label or location the audit trail shows, and
//! finding them by it (REQ-OPS-001). Labels are resolved from the owner tables at read time
//! and never copied into audit storage.

use std::collections::HashMap;

use lis_audit::{RecordRef, RecordSearch};
use rusqlite::{Connection, OptionalExtension};

use crate::error::SpecimenError;
use crate::model::{LabelJobKind, LabelOutcome};

/// Current accession number of an accession or specimen audit record, label of a
/// container, accession numbers of an order, code and name of a storage location, the place,
/// start and description of an excursion, or the container and kind of a hold.
pub fn audit_record_label(
    conn: &Connection,
    record_type: &str,
    record_id: &str,
) -> Result<Option<String>, SpecimenError> {
    let sql = match record_type {
        "accession" => "SELECT accession_number FROM spc_accessions WHERE id = ?1",
        "specimen" => {
            "SELECT accession.accession_number FROM spc_specimens specimen \
             JOIN spc_collections collection ON collection.id = specimen.collection_id \
             JOIN spc_accessions accession ON accession.id = collection.accession_id \
             WHERE specimen.id = ?1"
        }
        "container" => "SELECT label_code FROM spc_containers WHERE id = ?1",
        // The container, what kind of request and when: three jobs of one container differ.
        "label_job" => {
            "SELECT 'for ' || c.label_code || ' · ' || j.kind || ' ' \
             || substr(replace(j.requested_at, 'T', ' '), 1, 16) || ' UTC' \
             FROM spc_label_jobs j JOIN spc_containers c ON c.id = j.container_id \
             WHERE j.id = ?1"
        }
        // The location's code and name, with its storage condition when it has one.
        "location" => {
            "SELECT code || ' — ' || name || coalesce(' (' || storage_condition || ')', '') \
             FROM spc_locations WHERE id = ?1"
        }
        // Where, when it started (the stored UTC instant, which the viewer shows in the laboratory's
        // zone) and what was observed; the viewer words the type.
        "excursion" => {
            "SELECT l.name || coalesce(' (' || l.storage_condition || ')', '') || ' · ' \
             || x.observed_from || ' · ' \
             || CASE WHEN length(x.description) > 80 \
                     THEN substr(x.description, 1, 79) || '…' ELSE x.description END \
             FROM spc_excursions x JOIN spc_locations l ON l.id = x.location_id \
             WHERE x.id = ?1"
        }
        // The held container's barcode and why it is held.
        "hold" => {
            "SELECT c.label_code || ' · ' || upper(substr(h.kind, 1, 1)) || substr(h.kind, 2) \
             || ' hold' FROM spc_holds h JOIN spc_containers c ON c.id = h.container_id \
             WHERE h.id = ?1"
        }
        // NULL, not a row, when the order has no accession yet.
        "order" => {
            "SELECT group_concat(accession_number, ', ') FROM \
             (SELECT accession_number FROM spc_accessions WHERE order_id = ?1 \
             ORDER BY accession_number)"
        }
        _ => return Ok(None),
    };
    Ok(conn
        .prepare_cached(sql)?
        .query_row([record_id], |row| row.get::<_, Option<String>>(0))
        .optional()?
        .flatten())
}

/// The container or printer an audit event's detail names, by its ID: the container's label
/// code, or the printer's code and name.
pub fn audit_detail_label(
    conn: &Connection,
    key: &str,
    id: &str,
) -> Result<Option<String>, SpecimenError> {
    let sql = match key {
        "container" => "SELECT label_code FROM spc_containers WHERE id = ?1",
        "printer" => "SELECT code || ' — ' || name FROM spc_printers WHERE id = ?1",
        _ => return Ok(None),
    };
    Ok(conn
        .prepare_cached(sql)?
        .query_row([id], |row| row.get(0))
        .optional()?)
}

/// What the audit trail needs of a label job to word its events.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LabelJobAuditFacts {
    /// A first print or a reprint.
    pub kind: LabelJobKind,
    /// What the worker recorded; none while queued.
    pub outcome: Option<LabelOutcome>,
    /// The PHI-free code of a failed job.
    pub error_code: Option<String>,
}

/// The kind and outcome of each of these label jobs, by job ID; an ID that is not a label
/// job is absent.
pub fn label_job_audit_facts(
    conn: &Connection,
    job_ids: &[&str],
) -> Result<HashMap<String, LabelJobAuditFacts>, SpecimenError> {
    if job_ids.is_empty() {
        return Ok(HashMap::new());
    }
    let ids = serde_json::to_string(job_ids)
        .map_err(|error| rusqlite::Error::ToSqlConversionFailure(Box::new(error)))?;
    let facts = conn
        .prepare_cached(
            "SELECT j.id, j.kind, o.outcome, o.error_code FROM spc_label_jobs j \
             LEFT JOIN spc_label_job_outcomes o ON o.job_id = j.id \
             WHERE j.id IN (SELECT value FROM json_each(?1))",
        )?
        .query_map([ids], |row| {
            Ok((
                row.get::<_, String>(0)?,
                LabelJobAuditFacts {
                    kind: row.get(1)?,
                    outcome: row.get(2)?,
                    error_code: row.get(3)?,
                },
            ))
        })?
        .collect::<rusqlite::Result<_>>()?;
    Ok(facts)
}

/// Accessions, their specimens and orders by the start of the accession number, and
/// containers by the start of their label or of their accession number.
pub fn audit_record_search(
    conn: &Connection,
    search: &RecordSearch<'_>,
) -> Result<Vec<RecordRef>, SpecimenError> {
    let mut records = search.records(
        conn,
        "accession",
        "SELECT id FROM spc_accessions WHERE accession_number LIKE ?1 ESCAPE '\\' \
         ORDER BY accession_number LIMIT ?2",
    )?;
    records.extend(search.records(
        conn,
        "order",
        "SELECT DISTINCT order_id FROM spc_accessions WHERE accession_number LIKE ?1 \
         ESCAPE '\\' ORDER BY order_id LIMIT ?2",
    )?);
    records.extend(search.records(
        conn,
        "specimen",
        "SELECT specimen.id FROM spc_specimens specimen \
         JOIN spc_collections collection ON collection.id = specimen.collection_id \
         JOIN spc_accessions accession ON accession.id = collection.accession_id \
         WHERE accession.accession_number LIKE ?1 ESCAPE '\\' \
         ORDER BY accession.accession_number, specimen.id LIMIT ?2",
    )?);
    records.extend(search.records(
        conn,
        "container",
        "SELECT container.id FROM spc_containers container \
         JOIN spc_specimens specimen ON specimen.id = container.specimen_id \
         JOIN spc_collections collection ON collection.id = specimen.collection_id \
         JOIN spc_accessions accession ON accession.id = collection.accession_id \
         WHERE container.label_code LIKE ?1 ESCAPE '\\' \
         OR accession.accession_number LIKE ?1 ESCAPE '\\' \
         ORDER BY container.label_code LIMIT ?2",
    )?);
    records.extend(search.records(
        conn,
        "label_job",
        "SELECT job.id FROM spc_label_jobs job \
         JOIN spc_containers container ON container.id = job.container_id \
         JOIN spc_specimens specimen ON specimen.id = container.specimen_id \
         JOIN spc_collections collection ON collection.id = specimen.collection_id \
         JOIN spc_accessions accession ON accession.id = collection.accession_id \
         WHERE container.label_code LIKE ?1 ESCAPE '\\' \
         OR accession.accession_number LIKE ?1 ESCAPE '\\' \
         ORDER BY job.requested_at DESC LIMIT ?2",
    )?);
    Ok(records)
}
