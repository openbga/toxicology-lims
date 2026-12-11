//! The SQL conditions of the reports list: the latest revision, the find text and the
//! "Not yet delivered" filter.

use crate::repo::delivery::destination_unusable;

/// The latest revision of each report.
pub(super) const LATEST: &str = "FROM rpt_v_revisions v WHERE v.revision_no = \
     (SELECT max(o.revision_no) FROM rpt_v_revisions o WHERE o.report_id = v.report_id)";

/// The find text (`?1` pattern, `?2` patient IDs, `?3` client IDs as JSON arrays): the report
/// number, or the report's accession by number, patient or client, or by an ordered test.
pub(super) const FOUND: &str = "(?1 IS NULL OR v.report_number LIKE ?1 ESCAPE '\\' \
     OR EXISTS (SELECT 1 FROM spc_specimens s \
                JOIN spc_collections c ON c.id = s.collection_id \
                JOIN spc_accessions a ON a.id = c.accession_id \
                WHERE s.id = v.specimen_id \
                AND (a.accession_number LIKE ?1 ESCAPE '\\' \
                     OR a.subject_id IN (SELECT value FROM json_each(?2)) \
                     OR EXISTS (SELECT 1 FROM ord_orders o WHERE o.id = a.order_id \
                                AND o.client_id IN (SELECT value FROM json_each(?3))) \
                     OR EXISTS (SELECT 1 FROM ord_order_items i \
                                JOIN cat_orderable_versions ov ON ov.id = i.orderable_version_id \
                                JOIN cat_orderables co ON co.id = ov.orderable_id \
                                WHERE i.order_id = a.order_id \
                                AND (co.name LIKE ?1 ESCAPE '\\' OR co.code LIKE ?1 ESCAPE '\\')))))";

/// A current report with an obligation that is not closed and has no hand-off that still
/// counts: one to a destination since retired, reported wrong or unverified is not delivered,
/// as on the report page ("Handed off X of Y").
pub(super) fn not_delivered() -> String {
    let unusable = destination_unusable("d", "dv");
    format!(
        "(v.availability = 'current' AND EXISTS ( \
         SELECT 1 FROM rpt_delivery_obligations o \
         JOIN rpt_destinations d ON d.id = o.destination_id \
         LEFT JOIN rpt_destination_verifications dv ON dv.destination_id = d.id \
         WHERE o.revision_id = v.revision_id \
         AND NOT EXISTS (SELECT 1 FROM rpt_obligation_closures c WHERE c.obligation_id = o.id) \
         AND ({unusable} OR NOT EXISTS (SELECT 1 FROM rpt_delivery_attempts a \
                         WHERE a.obligation_id = o.id AND a.evidence = 'handed_off'))))"
    )
}
