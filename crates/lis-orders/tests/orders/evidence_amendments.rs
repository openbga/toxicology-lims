//! The amendments of an order's supplied evidence are listed with who, when and why.
use super::*;

#[test]
fn each_evidence_amendment_is_listed_with_version_and_reason() {
    let fixture = Fixture::open();
    let received = fixture.register(None);
    assert!(received.evidence_amendments.is_empty());

    let order_id = received.order_id;
    let amended = fixture
        .write(move |ctx| {
            amend_order_evidence(
                ctx,
                AmendOrderEvidenceInput {
                    order_id,
                    expected_revision: received.revision,
                    add: empty_evidence(),
                    remove_evidence_ids: Vec::new(),
                    reason: "Synthetic amendment reason".to_owned(),
                },
            )
        })
        .unwrap();

    assert_eq!(amended.evidence_amendments.len(), 1);
    let amendment = &amended.evidence_amendments[0];
    assert_eq!(amendment.version, amended.version);
    assert_eq!(amendment.reason, "Synthetic amendment reason");
    assert_eq!(amendment.amended_by, fixture.orderer.actor().id_text());
    let read = fixture
        .t
        .db
        .read_blocking(move |conn| lis_orders::get_order(conn, order_id))
        .unwrap();
    assert_eq!(read.evidence_amendments, amended.evidence_amendments);
}
