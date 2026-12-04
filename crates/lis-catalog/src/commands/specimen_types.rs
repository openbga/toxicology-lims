//! Specimen type corrections and retirement (REQ-ANA-002, like analytes). A correction keeps
//! the specimen type's ID and adds a revision with a reason to its immutable history, so
//! methods and tests show the current name while issued reports keep the text they froze.
//! The code is permanent once anything refers to the specimen type; specimens, methods,
//! validity policies and reports rely on it.

use lis_audit::{AuditEvent, Outcome, Stream};
use lis_core::{Capability, UtcTimestamp};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::commands::lifecycle::acting_user;
use crate::error::{CatalogError, invalid};
use crate::model::{NAME_MAX, REASON_MAX, SpecimenTypeId, VersionStatus, code, text};
use crate::repo::reference::{self as reference, CodeTable};
use crate::repo::specimen_types::{self as repo, HistoryRow, SpecimenTypeFacts};
use crate::views::SpecimenTypeView;
use lis_store::CommandContext;

// jscpd:ignore-start (the same registration and correction steps as analytes, on this aggregate)
/// Records the first revision of a new specimen type, in its creating transaction.
pub(crate) fn record_registration(
    ctx: &mut CommandContext<'_>,
    id: SpecimenTypeId,
    facts: SpecimenTypeFacts<'_>,
) -> Result<(), CatalogError> {
    let recorded_by = acting_user(ctx.principal())?;
    repo::insert_history(
        ctx.tx(),
        &HistoryRow {
            id,
            revision: 1,
            facts,
            recorded_at: ctx.now(),
            recorded_by,
            reason: None,
            origin: "registered",
        },
    )?;
    Ok(())
}
// jscpd:ignore-end

/// Input of [`update_specimen_type`]: the complete corrected facts.
#[derive(Debug, Clone, Deserialize, TS)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
#[ts(export)]
pub struct UpdateSpecimenType {
    /// The specimen type; its ID never changes.
    pub specimen_type_id: SpecimenTypeId,
    /// Revision displayed before editing.
    #[ts(type = "number")]
    pub expected_revision: i64,
    /// Local code, unique; changeable only while nothing refers to the specimen type.
    pub code: String,
    /// Display name.
    pub name: String,
    /// Offered for new use; false retires the specimen type.
    pub active: bool,
    /// Required explanation of the correction or retirement.
    pub reason: String,
}

/// Corrects or retires a specimen type as a new revision with a reason. Refuses a code
/// change once anything refers to the specimen type, and retirement while a method or a
/// test or panel version in effect or in draft uses it.
pub fn update_specimen_type(
    ctx: &mut CommandContext<'_>,
    input: UpdateSpecimenType,
) -> Result<SpecimenTypeView, CatalogError> {
    ctx.require(Capability::ManageConfiguration)?;
    let recorded_by = acting_user(ctx.principal())?;
    let old = repo::get(ctx.tx(), input.specimen_type_id)?
        .ok_or(CatalogError::NotFound("specimen type"))?;
    if old.revision != input.expected_revision {
        return Err(CatalogError::RevisionConflict);
    }
    let code = code("code", &input.code)?;
    let name = text("name", &input.name, NAME_MAX)?;
    let facts = SpecimenTypeFacts {
        code: &code,
        name: &name,
        active: input.active,
    };
    if old.code == code && old.name == name && old.active == input.active {
        return Err(invalid(
            "specimenType",
            "unchanged",
            "Change at least one value before saving.",
        ));
    }
    let reason = text("reason", &input.reason, REASON_MAX)?;
    if code != old.code {
        if repo::referenced(ctx.tx(), old.id, &old.code)? {
            return Err(invalid(
                "code",
                "in_use",
                "The code is permanent because records use this specimen type. Retire it and add a new specimen type instead.",
            ));
        }
        if reference::code_exists(ctx.tx(), CodeTable::SpecimenTypes, &code)? {
            return Err(CatalogError::Duplicate("specimen type"));
        }
    }
    if old.active && !input.active {
        check_retirable(ctx.tx(), old.id)?;
    }
    let revision = old.revision + 1;
    // jscpd:ignore-start (the history and update steps of the analyte correction)
    repo::insert_history(
        ctx.tx(),
        &HistoryRow {
            id: old.id,
            revision,
            facts,
            recorded_at: ctx.now(),
            recorded_by,
            reason: Some(&reason),
            origin: "corrected",
        },
    )?;
    repo::update(ctx.tx(), old.id, revision, &facts)?;
    // jscpd:ignore-end
    ctx.audit(
        AuditEvent::new(
            Stream::Clinical,
            "catalog.update_specimen_type",
            Outcome::Succeeded,
        )
        .record("specimen_type", old.id)
        .old_revision(old.revision)
        .new_revision(revision)
        .reason(&reason),
    )?;
    repo::get(ctx.tx(), old.id)?.ok_or(CatalogError::NotFound("specimen type"))
}

/// A method, test or panel version in effect or in draft still uses the specimen type.
fn check_retirable(conn: &Connection, id: SpecimenTypeId) -> Result<(), CatalogError> {
    let methods = repo::current_methods(conn, id)?;
    let tests = repo::current_tests(conn, id)?;
    if methods.is_empty() && tests.is_empty() {
        return Ok(());
    }
    let names: Vec<String> = methods
        .iter()
        .chain(&tests)
        .map(|used| format!("{} version {}", used.code, used.version))
        .collect();
    Err(invalid(
        "active",
        "in_use",
        &format!(
            "Remove the specimen type from these methods, tests and panels in a new version first: {}.",
            names.join(", ")
        ),
    ))
}

/// Input of [`specimen_type_history`] and [`specimen_type_usage`].
#[derive(Debug, Clone, Deserialize, TS)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
#[ts(export)]
pub struct SpecimenTypeInput {
    /// The specimen type.
    pub specimen_type_id: SpecimenTypeId,
}

/// One immutable revision of a specimen type.
#[derive(Debug, Clone, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SpecimenTypeHistoryEntry {
    /// Revision number, from 1.
    #[ts(type = "number")]
    pub revision: i64,
    /// Code at this revision.
    pub code: String,
    /// Name at this revision.
    pub name: String,
    /// Whether the specimen type was offered for new use.
    pub active: bool,
    /// Creation time for legacy baselines, command time otherwise.
    pub recorded_at: UtcTimestamp,
    /// Acting user; absent only for specimen types created before history was kept.
    pub recorded_by: Option<String>,
    /// Current display name of the acting user, resolved by the engine.
    #[ts(optional)]
    pub recorded_by_display: Option<String>,
    /// The correction or retirement reason.
    pub reason: Option<String>,
    /// `legacy_baseline`, `registered` or `corrected`.
    pub origin: String,
}

/// Every revision of the specimen type, oldest first.
pub fn specimen_type_history(
    conn: &Connection,
    input: SpecimenTypeInput,
) -> Result<Vec<SpecimenTypeHistoryEntry>, CatalogError> {
    let rows = repo::history(conn, input.specimen_type_id)?;
    if rows.is_empty() && !repo::exists(conn, input.specimen_type_id)? {
        return Err(CatalogError::NotFound("specimen type"));
    }
    Ok(rows)
}

/// A method, test or panel version in effect or in draft that uses a specimen type.
#[derive(Debug, Clone, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SpecimenTypeUse {
    /// The method's, test's or panel's ID, for a link to its page.
    pub id: String,
    /// The method's, test's or panel's code.
    pub code: String,
    /// Its name.
    pub name: String,
    /// The version number.
    #[ts(type = "number")]
    pub version: i64,
    /// Approved (in effect) or draft.
    pub status: VersionStatus,
}

/// What a correction of the specimen type would affect.
#[derive(Debug, Clone, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct SpecimenTypeUsage {
    /// Records refer to the specimen type, so its code is permanent.
    pub code_in_use: bool,
    /// Method versions in effect or in draft that use it; retirement is refused while any
    /// is listed.
    pub methods: Vec<SpecimenTypeUse>,
    /// Test and panel versions in effect or in draft whose methods use it.
    pub tests: Vec<SpecimenTypeUse>,
}

/// Whether the specimen type's code is permanent and which current methods and tests use it.
pub fn specimen_type_usage(
    conn: &Connection,
    input: SpecimenTypeInput,
) -> Result<SpecimenTypeUsage, CatalogError> {
    let found =
        repo::get(conn, input.specimen_type_id)?.ok_or(CatalogError::NotFound("specimen type"))?;
    Ok(SpecimenTypeUsage {
        code_in_use: repo::referenced(conn, found.id, &found.code)?,
        methods: repo::current_methods(conn, found.id)?,
        tests: repo::current_tests(conn, found.id)?,
    })
}
