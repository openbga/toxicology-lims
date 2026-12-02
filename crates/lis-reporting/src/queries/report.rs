//! Reports, revisions and their history (REQ-RPT-001, REQ-RPT-002, NFR-07).
//! Report detail and revision content are audited reads; the list holds
//! identifiers and states only.

use crate::queries::obligation::obligation_view;
use lis_core::{Capability, Principal};
use rusqlite::Connection;

use crate::delivery::labels::export_label;
use crate::error::ReportingError;
use crate::impact;
use crate::model::{ReportId, ReportRevisionId, RevisionAvailability};
use crate::queries::candidate::{provenance, user_view};
use crate::queries::delivery::DeliveryContext;
use crate::queries::incidents::report_incidents;
use crate::queries::overview::overview;
use crate::repo::candidates;
use crate::repo::delivery;
use crate::repo::exports;
use crate::repo::reports::{self, RevisionRow};
use crate::stored::stored_content;
use crate::views::{
    ExportView, ImpactAssessmentView, ImpactReasonView, ImpactView, ObligationView, ReportDetail,
    RevisionDetail, RevisionSummary, WithdrawalView,
};

/// A revision as listed.
pub(crate) fn revision_summary(
    conn: &Connection,
    revision: &RevisionRow,
) -> Result<RevisionSummary, ReportingError> {
    Ok(RevisionSummary {
        revision_id: revision.id,
        revision_no: revision.revision_no,
        relationship: revision.relationship,
        completeness: revision.completeness,
        availability: revision.availability,
        released_at: revision.released_at,
        released_by: user_view(conn, revision.released_by)?,
        amendment_reason: revision.amendment_reason.clone(),
        artifact_sha256: revision.artifact_sha256.clone(),
    })
}

/// A report with its revisions, obligations, exports, impact, withdrawal
/// and preservation incidents, with what `caller` may do now. PHI: an
/// audited read.
pub fn get_report(
    conn: &Connection,
    report_id: ReportId,
    caller: &Principal,
) -> Result<ReportDetail, ReportingError> {
    let report = reports::report(conn, report_id)?.ok_or(ReportingError::NotFound("report"))?;
    let accession_id = lis_specimens::specimen_accession(conn, report.specimen_id)?;
    let accession = lis_specimens::get_accession(conn, accession_id)?;
    let revisions = reports::revisions(conn, report_id)?;
    let latest = revisions.last();
    let withdrawal = reports::withdrawal(conn, report_id)?;
    let delivers = caller.require(Capability::DeliverReports).is_ok();
    let mut obligations = obligation_views(conn, report_id)?;
    if !delivers {
        obligations
            .iter_mut()
            .for_each(|o| o.allowed_actions.clear());
    }
    let impact = match latest.filter(|r| r.availability == RevisionAvailability::Current) {
        Some(revision) => current_impact(conn, revision)?,
        None => None,
    };
    let allowed_actions = report_actions(
        caller,
        latest.map(|r| r.availability),
        impact.as_ref(),
        withdrawal.is_some(),
    );
    Ok(ReportDetail {
        report_id,
        report_number: report.report_number,
        specimen_id: report.specimen_id,
        client_id: lis_orders::get_order(conn, accession.order_id)?.client_id,
        subject: lis_identity::subject_summary(conn, accession.subject_id)?,
        accession_id,
        accession_number: accession.accession_number,
        order_id: accession.order_id,
        availability: latest.map(|r| r.availability),
        overview: latest.map(|r| overview(conn, r)).transpose()?.flatten(),
        impact,
        withdrawal: withdrawal
            .map(|w| -> Result<_, ReportingError> {
                let revision_no = revisions
                    .iter()
                    .find(|r| r.id == w.revision_id)
                    .map(|r| r.revision_no)
                    .ok_or(ReportingError::Inconsistent("withdrawn revision"))?;
                Ok(WithdrawalView {
                    revision_no,
                    reason: w.reason,
                    withdrawn_by: user_view(conn, w.withdrawn_by)?,
                    withdrawn_at: w.withdrawn_at,
                    notice_artifact_sha256: w.notice_artifact_sha256,
                })
            })
            .transpose()?,
        exports: export_views(conn, report_id, &revisions)?,
        revisions: revisions
            .iter()
            .map(|r| revision_summary(conn, r))
            .collect::<Result<_, _>>()?,
        obligations,
        incidents: report_incidents(conn, report_id, caller)?,
        allowed_actions,
    })
}

/// The impact on the current revision, or `None` while its stored content
/// fails its digest: the report stays readable, with its incidents, and
/// the content is never shown (NFR-07).
pub(crate) fn current_impact(
    conn: &Connection,
    revision: &RevisionRow,
) -> Result<Option<ImpactView>, ReportingError> {
    match impact_view(conn, revision) {
        Ok(view) => Ok(Some(view)),
        Err(ReportingError::ContentMismatch(_)) => Ok(None),
        Err(error) => Err(error),
    }
}

pub(crate) fn obligation_views(
    conn: &Connection,
    report_id: ReportId,
) -> Result<Vec<ObligationView>, ReportingError> {
    let obligations = delivery::report_obligations(conn, report_id)?;
    if obligations.is_empty() {
        return Ok(Vec::new());
    }
    let mut context = DeliveryContext::new(conn)?;
    obligations
        .iter()
        .map(|o| obligation_view(conn, &mut context, o))
        .collect()
}

/// The report-level actions open to `caller`: prepare and withdraw while
/// not withdrawn (`release_reports`), add an obligation to a current
/// revision (`deliver_reports`), assess open impact (`manage_quality`).
fn report_actions(
    caller: &Principal,
    latest: Option<RevisionAvailability>,
    impact: Option<&ImpactView>,
    withdrawn: bool,
) -> Vec<String> {
    let holds = |capability| caller.require(capability).is_ok();
    let mut actions = Vec::new();
    if !withdrawn && holds(Capability::ReleaseReports) {
        actions.push("prepare_report_candidate");
        if latest.is_some() {
            actions.push("withdraw_report");
        }
    }
    if latest == Some(RevisionAvailability::Current) && holds(Capability::DeliverReports) {
        actions.push("add_delivery_obligation");
    }
    if impact.is_some_and(|i| !i.open.is_empty()) && holds(Capability::ManageQuality) {
        actions.push("record_impact_assessment");
    }
    actions.into_iter().map(str::to_owned).collect()
}

fn export_views(
    conn: &Connection,
    report_id: ReportId,
    revisions: &[RevisionRow],
) -> Result<Vec<ExportView>, ReportingError> {
    exports::report_exports(conn, report_id)?
        .into_iter()
        .map(|e| {
            let exported_by = user_view(conn, e.exported_by)?;
            Ok(ExportView {
                export_id: e.id,
                revision_no: e
                    .revision_id
                    .and_then(|id| revisions.iter().find(|r| r.id == id))
                    .map(|r| r.revision_no),
                withdrawal_notice: e.withdrawal_report_id.is_some(),
                purpose: e.purpose,
                file_name: e.file_name,
                label: export_label(&exported_by.display_name),
                exported_by,
                exported_at: e.exported_at,
            })
        })
        .collect()
}

/// The impact on a current revision (REQ-RPT-002).
pub(crate) fn impact_view(
    conn: &Connection,
    revision: &RevisionRow,
) -> Result<ImpactView, ReportingError> {
    let impact = impact::impact(conn, revision)?;
    Ok(ImpactView {
        revision_id: revision.id,
        open: impact
            .open
            .into_iter()
            .map(|r| ImpactReasonView {
                key: r.key,
                code: r.code.to_owned(),
                message: r.message,
            })
            .collect(),
        correction_due: impact.correction_due,
        assessments: impact
            .assessments
            .into_iter()
            .map(|a| {
                Ok(ImpactAssessmentView {
                    assessment_id: a.id,
                    decision: a.decision,
                    reason: a.reason,
                    keys: a.keys,
                    assessed_by: user_view(conn, a.assessed_by)?,
                    assessed_at: a.assessed_at,
                })
            })
            .collect::<Result<_, ReportingError>>()?,
    })
}

/// One revision with its exact printed content and provenance; the bytes
/// are never regenerated (NFR-07). PHI: an audited read.
pub fn get_revision(
    conn: &Connection,
    revision_id: ReportRevisionId,
) -> Result<RevisionDetail, ReportingError> {
    let revision =
        reports::revision(conn, revision_id)?.ok_or(ReportingError::NotFound("report revision"))?;
    let report = reports::report(conn, revision.report_id)?
        .ok_or(ReportingError::Inconsistent("revision report"))?;
    let candidate = candidates::candidate(conn, revision.candidate_id)?
        .ok_or(ReportingError::Inconsistent("released candidate"))?;
    let content = stored_content(conn, &candidate)?.data;
    Ok(RevisionDetail {
        report_id: report.id,
        report_number: report.report_number,
        summary: revision_summary(conn, &revision)?,
        content,
        provenance: provenance(&candidate)?,
    })
}
