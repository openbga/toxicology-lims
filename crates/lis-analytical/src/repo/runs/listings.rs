//! Run directory queries, including stable bounded continuation.
use crate::model::RunState;
use crate::views::{RunCounts, RunSummary};
use lis_core::InstrumentId;
use rusqlite::{Connection, Row, params};

pub(crate) fn runs(
    conn: &Connection,
    state: Option<RunState>,
    instrument_id: Option<InstrumentId>,
) -> rusqlite::Result<Vec<RunSummary>> {
    runs_page(
        conn,
        &crate::ListRunsPageInput {
            state,
            instrument_id,
            method_version_id: None,
            method_code: None,
            search: None,
            after_run_id: None,
            limit: 500,
        },
    )
}

/// The runs the instrument, method and find filters keep (`?1` to `?4`), shared by the page
/// and the counts. The find text matches a method code, an instrument name, or a position's
/// container label or the accession number of that container.
const KEPT: &str = "FROM ana_runs r \
     JOIN cat_method_versions mv ON mv.id = r.method_version_id \
     JOIN cat_methods m ON m.id = mv.method_id \
     JOIN ifc_instruments i ON i.id = r.instrument_id \
     WHERE (?1 IS NULL OR r.method_version_id = ?1) \
     AND (?2 IS NULL OR r.instrument_id = ?2) \
     AND (?3 IS NULL OR m.code = ?3) \
     AND (?4 IS NULL OR m.code LIKE ?4 ESCAPE '\\' OR i.name LIKE ?4 ESCAPE '\\' \
          OR EXISTS (SELECT 1 FROM ana_run_positions p \
                     LEFT JOIN spc_v_containers c ON c.label_code = p.sample_label \
                     WHERE p.run_id = r.id \
                     AND (p.sample_label LIKE ?4 ESCAPE '\\' \
                          OR c.accession_number LIKE ?4 ESCAPE '\\')))";

/// The find text as a `LIKE` pattern that matches it anywhere, or none when it is blank.
fn find_pattern(search: Option<&str>) -> Option<String> {
    search
        .map(str::trim)
        .filter(|text| !text.is_empty())
        .map(|text| format!("%{}", lis_core::like_prefix(text)))
}

/// How many positions of the run have this role.
fn role_count(role: &str) -> String {
    format!(
        "(SELECT count(*) FROM ana_run_positions p WHERE p.run_id = r.id AND p.role = '{role}')"
    )
}

/// How many analytes' current assessments on the run have this outcome.
fn qc_count(outcome: &str) -> String {
    format!(
        "(SELECT count(*) FROM ana_qc_assessments a WHERE a.scope = 'run_analyte' \
         AND a.run_id = r.id AND a.outcome = '{outcome}' \
         AND NOT EXISTS (SELECT 1 FROM ana_qc_assessments s WHERE s.supersedes_id = a.id))"
    )
}

pub(crate) fn runs_page(
    conn: &Connection,
    input: &crate::ListRunsPageInput,
) -> rusqlite::Result<Vec<RunSummary>> {
    let sql = format!(
        "SELECT r.id, r.instrument_id, r.method_version_id, r.state, r.created_at, \
         (SELECT count(*) FROM ana_run_positions p WHERE p.run_id = r.id), \
         m.id, m.code, mv.version, r.created_by, r.closed_at, r.revision, \
         {patient}, {control}, {calibrator}, {blank}, \
         (SELECT count(*) FROM cat_method_version_analytes a \
          WHERE a.method_version_id = r.method_version_id), {accepted}, {rejected}, i.name \
         {KEPT} \
         AND (?5 IS NULL OR r.state = ?5) \
         AND (?6 IS NULL OR (r.created_at, r.id) < \
              (SELECT created_at, id FROM ana_runs WHERE id = ?6)) \
         ORDER BY r.created_at DESC, r.id DESC LIMIT ?7",
        patient = role_count("patient"),
        control = role_count("control"),
        calibrator = role_count("calibrator"),
        blank = role_count("blank"),
        accepted = qc_count("accepted"),
        rejected = qc_count("rejected"),
    );
    conn.prepare_cached(&sql)?
        .query_map(
            params![
                input.method_version_id,
                input.instrument_id,
                input.method_code,
                find_pattern(input.search.as_deref()),
                input.state,
                input.after_run_id,
                input.limit
            ],
            summary,
        )?
        .collect()
}

fn summary(row: &Row<'_>) -> rusqlite::Result<RunSummary> {
    let state: RunState = row.get(3)?;
    Ok(RunSummary {
        run_id: row.get(0)?,
        instrument_id: row.get(1)?,
        instrument_name: row.get(19)?,
        method_version_id: row.get(2)?,
        state,
        created_at: row.get(4)?,
        position_count: row.get(5)?,
        method_id: row.get(6)?,
        method_code: row.get(7)?,
        method_version: row.get(8)?,
        created_by: row.get(9)?,
        created_by_display: None,
        closed_at: row.get(10)?,
        revision: row.get(11)?,
        patient_count: row.get(12)?,
        control_count: row.get(13)?,
        calibrator_count: row.get(14)?,
        blank_count: row.get(15)?,
        qc_analyte_count: row.get(16)?,
        qc_accepted_count: row.get(17)?,
        qc_rejected_count: row.get(18)?,
        results_imported_at: None,
        result_count: 0,
        results_approved_count: 0,
        results_waiting_count: 0,
        allowed_actions: match state {
            RunState::Open => vec!["close_run".to_owned()],
            RunState::Closed => Vec::new(),
        },
    })
}

pub(crate) fn run_counts(
    conn: &Connection,
    input: &crate::RunCountFilter,
) -> rusqlite::Result<RunCounts> {
    let sql = format!(
        "SELECT coalesce(sum(r.state = 'open'), 0), coalesce(sum(r.state = 'closed'), 0) {KEPT}"
    );
    conn.prepare_cached(&sql)?.query_row(
        params![
            None::<lis_catalog::MethodVersionId>,
            input.instrument_id,
            input.method_code,
            find_pattern(input.search.as_deref()),
        ],
        |row| {
            Ok(RunCounts {
                open: row.get(0)?,
                closed: row.get(1)?,
            })
        },
    )
}
