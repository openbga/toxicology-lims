//! Bench records as audit records: the readable name the audit trail shows beside a record
//! ID, and finding them by it (REQ-OPS-001, REQ-ANA-001). Lots, runs, run positions,
//! preparation batches, executions, deviations, QC observations, assessments and conflicts
//! and source registrations carry no patient data. Labels are resolved from the owner tables
//! at read time and never copied into audit storage.

use lis_audit::{RecordRef, RecordSearch};
use lis_store::StoreError;
use rusqlite::{Connection, OptionalExtension};

/// `YYYY-MM-DD HH:MM` (UTC) of a stored timestamp column.
fn minute(column: &str) -> String {
    format!("substr(replace({column}, 'T', ' '), 1, 16)")
}

/// A run's name: its method and version on its instrument, and when it was created.
fn run_label(run: &str) -> String {
    format!(
        "(SELECT m.code || ' v' || mv.version || ' on ' || i.name || ' · ' || {} \
         FROM ana_runs r JOIN cat_method_versions mv ON mv.id = r.method_version_id \
         JOIN cat_methods m ON m.id = mv.method_id \
         JOIN ifc_instruments i ON i.id = r.instrument_id WHERE r.id = {run})",
        minute("r.created_at")
    )
}

/// A preparation batch's name: its method and version, and when it was prepared.
fn prep_batch_label(batch: &str) -> String {
    format!(
        "(SELECT m.code || ' v' || mv.version || ' · prepared ' || {} \
         FROM ana_prep_batches b JOIN cat_method_versions mv ON mv.id = b.method_version_id \
         JOIN cat_methods m ON m.id = mv.method_id WHERE b.id = {batch})",
        minute("b.created_at")
    )
}

/// The SQL text selecting the label of record `record_type` with ID `?1`.
fn label_sql(record_type: &str) -> Option<String> {
    Some(match record_type {
        "lot" => "SELECT lot_number || ' · ' || product_name || ' (' || CASE material_kind \
                  WHEN 'internal_standard' THEN 'Internal standard' \
                  ELSE upper(substr(material_kind, 1, 1)) || substr(material_kind, 2) END \
                  || ')' FROM ana_lots WHERE id = ?1"
            .to_owned(),
        "run" => format!("SELECT {}", run_label("?1")),
        "run_position" => format!(
            "SELECT {} || ' · position ' || position_label || ' · ' || sample_label \
             FROM ana_run_positions WHERE id = ?1",
            run_label("run_id")
        ),
        "prep_batch" => format!("SELECT {}", prep_batch_label("?1")),
        "execution" => "SELECT c.label_code || ' · ' || e.attempt_kind || ' · ' || m.code \
                        || ' v' || mv.version FROM ana_executions e \
                        JOIN spc_containers c ON c.id = e.container_id \
                        JOIN cat_method_versions mv ON mv.id = e.method_version_id \
                        JOIN cat_methods m ON m.id = mv.method_id WHERE e.id = ?1"
            .to_owned(),
        "deviation" => format!(
            "SELECT upper(substr(replace(scope, '_', ' '), 1, 1)) \
             || substr(replace(scope, '_', ' '), 2) || ' deviation opened ' || {} \
             FROM ana_deviations WHERE id = ?1",
            minute("opened_at")
        ),
        "qc_observation" => format!(
            "SELECT {} || ' · ' || coalesce(a.code, o.source_test_code) \
             FROM ana_qc_observations o JOIN ana_run_positions p ON p.id = o.position_id \
             LEFT JOIN cat_analytes a ON a.id = o.analyte_id WHERE o.id = ?1",
            run_label("p.run_id")
        ),
        "qc_conflict" => format!(
            "SELECT {} || ' · ' || coalesce(a.code, c.source_test_code) \
             FROM ana_qc_conflicts c JOIN ana_run_positions p ON p.id = c.position_id \
             LEFT JOIN cat_analytes a ON a.id = c.analyte_id WHERE c.id = ?1",
            run_label("p.run_id")
        ),
        "qc_assessment" => format!(
            "SELECT CASE WHEN s.scope = 'prep_batch' THEN {} ELSE {} END \
             || coalesce(' · ' || a.code, '') \
             FROM ana_qc_assessments s LEFT JOIN cat_analytes a ON a.id = s.analyte_id \
             WHERE s.id = ?1",
            prep_batch_label("s.prep_batch_id"),
            run_label("s.run_id")
        ),
        "source_registration" => "SELECT r.sender_name || ' ' || r.sender_version || ' · ' \
                                  || i.code FROM ana_source_registrations r \
                                  JOIN ifc_instruments i ON i.id = r.instrument_id \
                                  WHERE r.id = ?1"
            .to_owned(),
        _ => return None,
    })
}

/// The readable name of a Bench audit record, such as `1234 · DEMO3 (Control)` for a lot or
/// `LCMS v2 on LCMS · 2026-11-27 11:42` for a run; none for another record type.
pub fn audit_record_label(
    conn: &Connection,
    record_type: &str,
    record_id: &str,
) -> Result<Option<String>, StoreError> {
    let Some(sql) = label_sql(record_type) else {
        return Ok(None);
    };
    Ok(conn
        .prepare_cached(&sql)?
        .query_row([record_id], |row| row.get::<_, Option<String>>(0))
        .optional()?
        .flatten())
}

/// Bench records by the start of a readable value: lots by lot number, product or sample
/// label; runs by method or instrument; positions by position or sample label; batches by
/// method; executions by container label; QC records by analyte or source test code; source
/// registrations by sender or instrument.
pub fn audit_record_search(
    conn: &Connection,
    search: &RecordSearch<'_>,
) -> Result<Vec<RecordRef>, StoreError> {
    let mut records = Vec::new();
    for (record_type, sql) in SEARCHES {
        records.extend(search.records(conn, record_type, sql)?);
    }
    Ok(records)
}

const SEARCHES: [(&str, &str); 9] = [
    (
        "lot",
        "SELECT id FROM ana_lots WHERE lot_number LIKE ?1 ESCAPE '\\' \
         OR product_name LIKE ?1 ESCAPE '\\' OR sample_label LIKE ?1 ESCAPE '\\' \
         ORDER BY recorded_at DESC LIMIT ?2",
    ),
    (
        "run",
        "SELECT r.id FROM ana_runs r JOIN cat_method_versions mv ON mv.id = r.method_version_id \
         JOIN cat_methods m ON m.id = mv.method_id JOIN ifc_instruments i ON i.id = r.instrument_id \
         WHERE m.code LIKE ?1 ESCAPE '\\' OR m.name LIKE ?1 ESCAPE '\\' \
         OR i.name LIKE ?1 ESCAPE '\\' OR i.code LIKE ?1 ESCAPE '\\' \
         ORDER BY r.created_at DESC LIMIT ?2",
    ),
    (
        "run_position",
        "SELECT id FROM ana_run_positions WHERE position_label LIKE ?1 ESCAPE '\\' \
         OR sample_label LIKE ?1 ESCAPE '\\' ORDER BY created_at DESC LIMIT ?2",
    ),
    (
        "prep_batch",
        "SELECT b.id FROM ana_prep_batches b \
         JOIN cat_method_versions mv ON mv.id = b.method_version_id \
         JOIN cat_methods m ON m.id = mv.method_id WHERE m.code LIKE ?1 ESCAPE '\\' \
         OR m.name LIKE ?1 ESCAPE '\\' ORDER BY b.created_at DESC LIMIT ?2",
    ),
    (
        "execution",
        "SELECT e.id FROM ana_executions e JOIN spc_containers c ON c.id = e.container_id \
         WHERE c.label_code LIKE ?1 ESCAPE '\\' ORDER BY e.created_at DESC LIMIT ?2",
    ),
    (
        "qc_observation",
        "SELECT o.id FROM ana_qc_observations o LEFT JOIN cat_analytes a ON a.id = o.analyte_id \
         WHERE a.code LIKE ?1 ESCAPE '\\' OR o.source_test_code LIKE ?1 ESCAPE '\\' \
         ORDER BY o.recorded_at DESC LIMIT ?2",
    ),
    (
        "qc_assessment",
        "SELECT s.id FROM ana_qc_assessments s JOIN cat_analytes a ON a.id = s.analyte_id \
         WHERE a.code LIKE ?1 ESCAPE '\\' ORDER BY s.assessed_at DESC LIMIT ?2",
    ),
    (
        "qc_conflict",
        "SELECT c.id FROM ana_qc_conflicts c LEFT JOIN cat_analytes a ON a.id = c.analyte_id \
         WHERE a.code LIKE ?1 ESCAPE '\\' OR c.source_test_code LIKE ?1 ESCAPE '\\' \
         ORDER BY c.recorded_at DESC LIMIT ?2",
    ),
    (
        "source_registration",
        "SELECT r.id FROM ana_source_registrations r \
         JOIN ifc_instruments i ON i.id = r.instrument_id \
         WHERE r.sender_name LIKE ?1 ESCAPE '\\' OR i.code LIKE ?1 ESCAPE '\\' \
         OR i.name LIKE ?1 ESCAPE '\\' ORDER BY r.authored_at DESC LIMIT ?2",
    ),
];
