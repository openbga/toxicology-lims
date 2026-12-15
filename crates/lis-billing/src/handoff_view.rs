//! The handoff read model: items with their reconciliation status from
//! `bil_v_handoff_status` and any recorded outcome (REQ-BIL-002).

use std::collections::HashMap;

use lis_audit::{RecordRef, RecordSearch};
use lis_core::{Phi, UserId, UtcTimestamp};
use lis_identity::SubjectId;
use rusqlite::{Connection, OptionalExtension};
use serde::Serialize;
use ts_rs::TS;

use crate::error::BillingError;
use crate::handoff_list::derivation_accessions;
use crate::model::{
    BillingDerivationId, BillingHandoffId, BillingHandoffItemId, HandoffItemKind, HandoffOutcome,
    HandoffStatus,
};

/// One handoff with its items.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct HandoffView {
    pub handoff_id: BillingHandoffId,
    /// Sequential number used to recognize this handoff outside the LIS.
    #[ts(type = "number")]
    pub handoff_no: i64,
    pub format: String,
    pub artifact_sha256: String,
    #[ts(type = "number")]
    pub item_count: i64,
    pub created_by: UserId,
    /// Current display name resolved by the engine from the account owner.
    #[ts(optional)]
    pub created_by_display: Option<String>,
    pub created_at: UtcTimestamp,
    pub items: Vec<HandoffItemView>,
    pub allowed_actions: Vec<String>,
}

/// One item and where its reconciliation stands.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct HandoffItemView {
    pub item_id: BillingHandoffItemId,
    pub derivation_id: BillingDerivationId,
    #[ts(type = "number")]
    pub derivation_no: i64,
    /// Accession numbers of the specimens the item's derivation covers, so the item can be
    /// recognized without opening the derivation.
    pub accession_numbers: Vec<String>,
    /// The patient as `Family, Given`; this read is audited like the derivation's.
    #[ts(optional)]
    pub patient: Option<Phi<String>>,
    pub kind: HandoffItemKind,
    pub adjusts_item_id: Option<BillingHandoffItemId>,
    pub status: HandoffStatus,
    pub outcome: Option<HandoffOutcomeView>,
    #[ts(optional)]
    #[ts(type = "number")]
    pub outcome_revision: Option<i64>,
    #[ts(optional)]
    pub outcome_history: Option<Vec<HandoffOutcomeView>>,
    pub allowed_actions: Vec<String>,
}

/// The billing owner's recorded outcome.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct HandoffOutcomeView {
    pub outcome: HandoffOutcome,
    pub external_reference: Option<String>,
    pub reason: Option<String>,
    pub recorded_by: UserId,
    /// Current display name resolved by the engine from the account owner.
    #[ts(optional)]
    pub recorded_by_display: Option<String>,
    pub recorded_at: UtcTimestamp,
}

/// The handoff `id` and its items, oldest derivation first.
pub fn get_billing_handoff(
    conn: &Connection,
    id: BillingHandoffId,
) -> Result<HandoffView, BillingError> {
    let (handoff_no, format, artifact_sha256, item_count, created_by, created_at) = conn
        .prepare_cached(
            "SELECT handoff_no, format, artifact_sha256, item_count, created_by, created_at \
             FROM bil_handoffs WHERE id = ?1",
        )?
        .query_row([id], |row| {
            Ok((
                row.get(0)?,
                row.get(1)?,
                row.get(2)?,
                row.get(3)?,
                row.get(4)?,
                row.get(5)?,
            ))
        })
        .optional()?
        .ok_or(BillingError::NotFound("billing handoff"))?;
    let rows: Vec<(HandoffItemView, SubjectId)> = conn
        .prepare_cached(
            "SELECT item.id, item.derivation_id, d.derivation_no, item.kind, item.adjusts_item_id, \
                    status.status, outcome.outcome, outcome.external_reference, outcome.reason, \
                    outcome.recorded_by, outcome.recorded_at, d.subject_id \
             FROM bil_handoff_items item \
             JOIN bil_derivations d ON d.id = item.derivation_id \
             JOIN bil_v_handoff_status status ON status.item_id = item.id \
             LEFT JOIN bil_v_latest_handoff_outcomes outcome ON outcome.item_id = item.id \
             WHERE item.handoff_id = ?1 ORDER BY d.derived_at, item.id",
        )?
        .query_map([id], item_row)?
        .collect::<Result<_, _>>()?;
    // Items often share a derivation or a patient: each is read once per call.
    let mut accessions: HashMap<BillingDerivationId, Vec<String>> = HashMap::new();
    let mut patients: HashMap<SubjectId, Phi<String>> = HashMap::new();
    let mut items = Vec::with_capacity(rows.len());
    for (mut item, subject_id) in rows {
        let history = outcome_history(conn, item.item_id)?;
        item.outcome_revision = Some(
            i64::try_from(history.len())
                .map_err(|_| BillingError::Inconsistent("outcome history"))?,
        );
        item.outcome_history = Some(history);
        item.accession_numbers = match accessions.get(&item.derivation_id) {
            Some(numbers) => numbers.clone(),
            None => {
                let numbers = derivation_accessions(conn, item.derivation_id)?;
                accessions.insert(item.derivation_id, numbers.clone());
                numbers
            }
        };
        item.patient = Some(match patients.get(&subject_id) {
            Some(name) => name.clone(),
            None => {
                let name = patient_name(conn, subject_id)?;
                patients.insert(subject_id, name.clone());
                name
            }
        });
        items.push(item);
    }
    Ok(HandoffView {
        handoff_id: id,
        handoff_no,
        format,
        artifact_sha256,
        item_count,
        created_by,
        created_by_display: None,
        created_at,
        items,
        allowed_actions: vec!["export_billing_handoff".to_owned()],
    })
}

/// Current human label for a billing audit record. The number is resolved
/// from the owner table and never copied into the audit trail (REQ-OPS-001).
pub fn audit_record_label(
    conn: &Connection,
    record_type: &str,
    record_id: &str,
) -> Result<Option<String>, BillingError> {
    match record_type {
        "billing_derivation" => number_label(
            conn,
            "SELECT derivation_no FROM bil_derivations WHERE id = ?1",
            record_id,
            "Derivation",
        ),
        "billing_handoff" => number_label(
            conn,
            "SELECT handoff_no FROM bil_handoffs WHERE id = ?1",
            record_id,
            "Handoff",
        ),
        "billing_handoff_item" => Ok(conn
            .prepare_cached(
                "SELECT handoff.handoff_no FROM bil_handoff_items item \
                 JOIN bil_handoffs handoff ON handoff.id = item.handoff_id WHERE item.id = ?1",
            )?
            .query_row([record_id], |row| row.get::<_, i64>(0))
            .optional()?
            .map(|number| format!("Handoff {number}"))),
        // The record type reads "Billing class mapping version", so the label is the number.
        "billing_class_mapping_version" => Ok(conn
            .prepare_cached("SELECT version FROM bil_class_mapping_versions WHERE id = ?1")?
            .query_row([record_id], |row| row.get::<_, i64>(0))
            .optional()?
            .map(|version| version.to_string())),
        _ => Ok(None),
    }
}

/// Billing handoffs by the start of their number, or holding work for an accession whose
/// number starts with the searched text; class mapping versions by the start of their
/// version number (REQ-OPS-001).
pub fn audit_record_search(
    conn: &Connection,
    search: &RecordSearch<'_>,
) -> Result<Vec<RecordRef>, BillingError> {
    let mut records = audit_mapping_search(conn, search)?;
    records.extend(search.records(
        conn,
        "billing_handoff",
        "SELECT handoff.id FROM bil_handoffs handoff \
         WHERE CAST(handoff.handoff_no AS TEXT) LIKE ?1 ESCAPE '\\' OR EXISTS ( \
         SELECT 1 FROM bil_handoff_items item \
         JOIN bil_derivation_specimens derived ON derived.derivation_id = item.derivation_id \
         JOIN spc_specimens specimen ON specimen.id = derived.specimen_id \
         JOIN spc_collections collection ON collection.id = specimen.collection_id \
         JOIN spc_accessions accession ON accession.id = collection.accession_id \
         WHERE item.handoff_id = handoff.id \
         AND accession.accession_number LIKE ?1 ESCAPE '\\') \
         ORDER BY handoff.handoff_no DESC LIMIT ?2",
    )?);
    Ok(records)
}

/// Class mapping versions by the start of their version number.
pub fn audit_mapping_search(
    conn: &Connection,
    search: &RecordSearch<'_>,
) -> Result<Vec<RecordRef>, BillingError> {
    Ok(search.records(
        conn,
        "billing_class_mapping_version",
        "SELECT id FROM bil_class_mapping_versions \
         WHERE CAST(version AS TEXT) LIKE ?1 ESCAPE '\\' ORDER BY version DESC LIMIT ?2",
    )?)
}

fn number_label(
    conn: &Connection,
    sql: &str,
    record_id: &str,
    kind: &str,
) -> Result<Option<String>, BillingError> {
    Ok(conn
        .prepare_cached(sql)?
        .query_row([record_id], |row| row.get::<_, i64>(0))
        .optional()?
        .map(|number| format!("{kind} {number}")))
}

/// An item as listed, and the subject of its derivation.
fn item_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<(HandoffItemView, SubjectId)> {
    let status: HandoffStatus = row.get(5)?;
    let outcome = match row.get::<_, Option<HandoffOutcome>>(6)? {
        Some(outcome) => Some(HandoffOutcomeView {
            outcome,
            external_reference: row.get(7)?,
            reason: row.get(8)?,
            recorded_by: row.get(9)?,
            recorded_by_display: None,
            recorded_at: row.get(10)?,
        }),
        None => None,
    };
    let allowed_actions = match status {
        HandoffStatus::Outstanding => vec!["record_handoff_outcome".to_owned()],
        HandoffStatus::Rejected => vec!["record_handoff_followup".to_owned()],
        HandoffStatus::Acknowledged => Vec::new(),
    };
    let view = HandoffItemView {
        item_id: row.get(0)?,
        derivation_id: row.get(1)?,
        derivation_no: row.get(2)?,
        accession_numbers: Vec::new(),
        patient: None,
        kind: row.get(3)?,
        adjusts_item_id: row.get(4)?,
        status,
        outcome,
        outcome_revision: None,
        outcome_history: None,
        allowed_actions,
    };
    Ok((view, row.get(11)?))
}

/// The subject's name as `Family, Given`.
fn patient_name(conn: &Connection, subject_id: SubjectId) -> Result<Phi<String>, BillingError> {
    let subject = lis_identity::subject_summary(conn, subject_id)?;
    let family = subject.family_name.expose();
    Ok(Phi::new(match &subject.given_names {
        Some(given) if !given.expose().is_empty() => format!("{family}, {}", given.expose()),
        _ => family.clone(),
    }))
}

fn outcome_history(
    conn: &Connection,
    item: BillingHandoffItemId,
) -> Result<Vec<HandoffOutcomeView>, BillingError> {
    Ok(conn.prepare_cached("SELECT outcome, external_reference, reason, recorded_by, recorded_at FROM bil_v_handoff_outcome_history WHERE item_id = ?1 ORDER BY revision")?
        .query_map([item], |row| Ok(HandoffOutcomeView {
            outcome: row.get(0)?, external_reference: row.get(1)?, reason: row.get(2)?,
            recorded_by: row.get(3)?, recorded_at: row.get(4)?, recorded_by_display: None,
        }))?.collect::<Result<_, _>>()?)
}
