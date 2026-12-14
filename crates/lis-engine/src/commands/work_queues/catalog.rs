//! Static work-queue catalog. Workflow selection remains with each owner.

use lis_core::Capability;
use serde::Serialize;
use ts_rs::TS;

/// The work area a queue belongs to, as the navigation groups the laboratory's screens.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "snake_case")]
#[ts(export)]
pub enum WorkQueueArea {
    FrontDesk,
    Bench,
    Review,
    Reports,
    Billing,
    System,
}

#[derive(Clone, Copy)]
pub(super) struct QueueDefinition {
    pub(super) area: WorkQueueArea,
    pub(super) code: &'static str,
    pub(super) label: &'static str,
    pub(super) capability: Capability,
    pub(super) next_action: &'static str,
}

macro_rules! queue {
    ($area:ident, $code:literal, $label:literal, $capability:ident, $next:literal) => {
        QueueDefinition {
            area: WorkQueueArea::$area,
            code: $code,
            label: $label,
            capability: Capability::$capability,
            next_action: $next,
        }
    };
}

pub(super) const QUEUES: &[QueueDefinition] = &[
    queue!(
        FrontDesk,
        "orders_needing_decision",
        "Orders needing a decision",
        EnterOrders,
        "Accept, hold or reject"
    ),
    queue!(
        FrontDesk,
        "orders_on_hold",
        "Orders on hold",
        EnterOrders,
        "Resolve the hold"
    ),
    queue!(
        FrontDesk,
        "identity_holds",
        "Identity holds",
        ManageQuality,
        "Resolve"
    ),
    // Recording and resolving incomplete intake both need enter_orders (#4773).
    queue!(
        FrontDesk,
        "incomplete_intake",
        "Incomplete identity intake",
        EnterOrders,
        "Get the complete birth date, then resolve"
    ),
    queue!(
        FrontDesk,
        "specimen_decisions",
        "Specimens awaiting a decision",
        Accession,
        "Record a receipt decision"
    ),
    queue!(
        FrontDesk,
        "label_failures",
        "Label print failures",
        Accession,
        "Reprint"
    ),
    queue!(
        FrontDesk,
        "collection_time_review",
        "Collection timing review",
        ManageQuality,
        "Assess corrected collection timing"
    ),
    queue!(
        Bench,
        "qc_review",
        "QC requiring review",
        ManageQuality,
        "Assess"
    ),
    queue!(
        Bench,
        "open_deviations",
        "Open deviations",
        ManageQuality,
        "Close"
    ),
    queue!(
        Bench,
        "lots_expiring_soon",
        "Lots expiring soon",
        ManageQuality,
        "Register a new lot"
    ),
    queue!(
        Review,
        "review_ready",
        "Results ready for review",
        ReviewResults,
        "Review"
    ),
    queue!(
        Review,
        "review_stale",
        "Stale result reviews",
        ReviewResults,
        "Review again"
    ),
    queue!(
        Review,
        "review_blocked",
        "Result review blocked",
        ReviewResults,
        "Resolve gates"
    ),
    queue!(
        Review,
        "import_quarantine",
        "Open import quarantine",
        ReviewResults,
        "Resolve"
    ),
    queue!(
        Review,
        "performed_not_ordered",
        "Performed but not ordered",
        ReviewResults,
        "Resolve"
    ),
    queue!(
        Reports,
        "release_ready",
        "Reports ready for release",
        ReleaseReports,
        "Prepare and release"
    ),
    queue!(
        Reports,
        "release_blocked",
        "Report release blocked",
        ReleaseReports,
        "Resolve gates"
    ),
    queue!(
        Reports,
        "partial_reports",
        "Partial reports outstanding",
        ReleaseReports,
        "Complete"
    ),
    queue!(
        Reports,
        "impact_review",
        "Report impact review",
        ManageQuality,
        "Assess"
    ),
    queue!(
        Reports,
        "correction_due",
        "Report corrections due",
        ReleaseReports,
        "Issue a correction"
    ),
    queue!(
        Reports,
        "delivery_work",
        "Report delivery work",
        DeliverReports,
        "Reconcile delivery"
    ),
    queue!(
        Reports,
        "reports_without_destination",
        "Reports without a destination",
        DeliverReports,
        "Add a destination"
    ),
    queue!(
        Reports,
        "unverified_destinations",
        "Delivery destinations to verify or replace",
        ManageConfiguration,
        "Verify"
    ),
    queue!(
        Reports,
        "preservation_incidents",
        "Report preservation incidents",
        ManageQuality,
        "Investigate"
    ),
    queue!(
        Billing,
        "billing_work",
        "Billing work",
        Billing,
        "Derive, review or reconcile"
    ),
    queue!(
        System,
        "outbox_dead_letters",
        "Outbox dead letters",
        ManageConfiguration,
        "Investigate"
    ),
    queue!(
        System,
        "unrouted_messages",
        "Unrouted interface messages",
        ManageConfiguration,
        "Send, route or dismiss"
    ),
    queue!(
        System,
        "interface_failures",
        "Interface messages not written",
        ManageConfiguration,
        "Fix the connection and send again"
    ),
    queue!(
        System,
        "ops_alerts",
        "Health checks needing attention",
        ManageConfiguration,
        "Open the health page"
    ),
    queue!(
        Bench,
        "listening_gaps",
        "Listening gaps to acknowledge",
        PerformAnalysis,
        "Check for missing results and acknowledge"
    ),
    queue!(
        System,
        "recovery_reconciliation",
        "Recovery reconciliation after a restore",
        ManageQuality,
        "Reconcile and close"
    ),
    queue!(
        System,
        "version_acceptance",
        "Version awaiting acceptance",
        ApproveConfiguration,
        "Accept for clinical use"
    ),
    queue!(
        Bench,
        "results_expected",
        "Results expected from analyzers",
        PerformAnalysis,
        "Check the analyzer and resend"
    ),
];

pub(super) fn queue_definition(code: &str) -> Option<QueueDefinition> {
    QUEUES.iter().find(|queue| queue.code == code).copied()
}

/// Plain laboratory wording for every work-queue state. Unknown gate codes
/// still become readable words instead of leaking a machine token to the UI.
pub(crate) fn state_label(code: &str) -> String {
    let known = match code {
        "received" => "Received, awaiting a decision",
        "held" => "Held",
        "awaiting_identity" => "Awaiting verified identity",
        "possible_duplicate" => "Possible duplicate",
        "requestor_missing" => "Requestor missing",
        "test_selection_missing" => "Test selection missing",
        "signature_or_intent_required" => "Signature or intent to order required",
        "standing_order_expired" => "Standing order expired",
        "standing_order_exhausted" => "Standing order used up",
        "standing_order_out_of_scope" => "Test outside the standing order",
        "reflex_authority_missing" => "Reflex authority missing",
        "other_authority" => "Other authority question",
        "printer_inactive" => "Printer not in service",
        "printer_misconfigured" => "Printer set up incorrectly",
        "printer_unavailable" => "Printer unavailable",
        "render_failed" => "Label could not be drawn",
        "invalid_queue" => "Print queue not found",
        "connection_refused" => "Printer refused the connection",
        "connect_timeout" => "Printer did not answer",
        "write_timeout" => "Printer stopped answering",
        "destination_refused" => "Printer refused the label",
        "network_error" => "Network error",
        "spooler_unavailable" => "Print service unavailable",
        "spooler_rejected" => "Print service refused the label",
        "spooler_timeout" => "Print service did not answer",
        "pending" => "Not yet assessed",
        "stale" => "Out of date",
        "rejected" => "Rejected",
        "open" => "Open",
        "ready" => "Ready",
        "blocked" => "Blocked",
        "recovery_reconciliation_open" => "Waiting for the recovery reconciliation",
        "awaiting_result" => "Awaiting result",
        "unknown_sample" => "Unknown sample",
        "ambiguous_sample" => "More than one sample matches",
        "run_closed" => "Run closed before the result arrived",
        "execution_failed" => "Analysis attempt failed",
        "unknown_analyte" => "Test code not mapped",
        "incompatible_unit" => "Units differ from the method",
        "malformed_value" => "Value could not be read",
        "scale_mismatch" => "Value form does not match the method",
        "conflicting_duplicate" => "A different value arrived for the same row",
        "dilution_not_supported" => "Dilution not supported by the source",
        "malformed_row" => "Row does not match the file's columns",
        "role_mismatch" => "Sample type differs from the run position",
        "dilution_mismatch" => "Dilution differs from the analysis attempt",
        "zero_or_negative_value" => "Zero or negative value",
        "unmapped_value_word" => "Unmapped value word",
        "empty_value" => "Empty value",
        "not_in_ordered_scope" => "Not ordered",
        "partial_reports" => "Partial report",
        "impact_review" => "Impact review open",
        "correction_due" => "Correction due",
        "reports_without_destination" => "No delivery destination",
        "awaiting" => "Awaiting delivery",
        "attention" => "Failed or outcome unknown",
        "paused" => "Paused for impact review",
        "handed_off" => "Handed off",
        "unverified" => "Not verified",
        "reported_wrong" => "Reported wrong",
        "missing" => "File missing",
        "corrupt" => "File damaged",
        "needs_derivation" => "Needs derivation",
        "candidate" => "Ready for approval",
        "approved" => "Approved",
        "outstanding" => "Awaiting the billing owner's outcome",
        "dead" => "Stopped after retries",
        "unrouted" => "No connection rule matched",
        "not_written" => "Not written after every attempt",
        "warning" => "Warning",
        "alert" => "Alert",
        "unacknowledged" => "Not acknowledged",
        "unapproved" => "Not approved",
        "awaiting_acceptance" => "Awaiting acceptance",
        _ => return machine_code_label(code),
    };
    known.to_owned()
}

fn machine_code_label(code: &str) -> String {
    let mut label = code.replace('_', " ");
    if let Some(first) = label.get_mut(0..1) {
        first.make_ascii_uppercase();
    }
    label
}

#[cfg(test)]
mod tests {
    use super::state_label;

    #[test]
    fn states_and_gate_codes_have_plain_labels() {
        assert_eq!(state_label("awaiting_result"), "Awaiting result");
        assert_eq!(state_label("identity_hold_open"), "Identity hold open");
        assert!(!state_label("identity_hold_open").contains('_'));
    }
}
