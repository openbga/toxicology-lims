//! The clients and locations a practitioner orders for: set at registration and correction,
//! read with the practitioner, checked against the directory, audited without names.

use lis_core::{Capability, ErrorCode};
use lis_identity::{
    AddClientLocation, ClientId, ClientLocationId, CreateClient, DirectoryHistoryInput,
    DirectoryRecord, DirectorySnapshot, IdentityError, OrdersFor, PractitionerId, PractitionerView,
    RegisterPractitioner, UpdatePractitioner, add_client_location, create_client,
    directory_history, get_practitioner, list_practitioners, register_practitioner,
    update_practitioner,
};
use lis_store::testing::TestDatabase;

use crate::{assert_code, audit_actions, counts, open, read, run};

const CONFIGURE: &[Capability] = &[Capability::ManageConfiguration];
const NPI: &str = "1234567893";

fn client(t: &TestDatabase, code: &str) -> ClientId {
    let code = code.to_owned();
    run(t, CONFIGURE, move |ctx| {
        create_client(
            ctx,
            CreateClient {
                name: format!("Synthetic Clinic {code}"),
                code,
            },
        )
    })
    .unwrap()
}

fn location(t: &TestDatabase, client_id: ClientId, code: &str) -> ClientLocationId {
    let code = code.to_owned();
    run(t, CONFIGURE, move |ctx| {
        add_client_location(
            ctx,
            AddClientLocation {
                client_id,
                name: format!("Site {code}"),
                code,
            },
        )
    })
    .unwrap()
}

fn whole(client_id: ClientId) -> OrdersFor {
    OrdersFor {
        client_id,
        client_location_id: None,
    }
}

fn register(t: &TestDatabase, orders_for: Vec<OrdersFor>) -> Result<PractitionerId, IdentityError> {
    run(t, CONFIGURE, move |ctx| {
        register_practitioner(
            ctx,
            RegisterPractitioner {
                npi: NPI.to_owned(),
                family_name: "Doctorperson".to_owned(),
                given_names: Some("Delta".to_owned()),
                phone: "(555) 555-0100".to_owned(),
                orders_for,
            },
        )
    })
}

fn correct(
    t: &TestDatabase,
    id: PractitionerId,
    revision: i64,
    orders_for: Vec<OrdersFor>,
) -> Result<PractitionerView, IdentityError> {
    run(t, CONFIGURE, move |ctx| {
        update_practitioner(
            ctx,
            UpdatePractitioner {
                practitioner_id: id,
                expected_revision: revision,
                npi: NPI.to_owned(),
                family_name: "Doctorperson".to_owned(),
                given_names: Some("Delta".to_owned()),
                active: true,
                phone: "(555) 555-0100".to_owned(),
                orders_for,
                reason: "Moved to another clinic".to_owned(),
            },
        )
    })
}

#[test]
fn registration_links_the_practitioner_to_clients_and_locations() {
    let t = open();
    let north = client(&t, "NORTH");
    let south = client(&t, "SOUTH");
    let annex = location(&t, south, "ANNEX");
    let id = register(
        &t,
        vec![
            whole(north),
            OrdersFor {
                client_id: south,
                client_location_id: Some(annex),
            },
            whole(north),
        ],
    )
    .unwrap();
    let view = read(&t, move |conn| get_practitioner(conn, id));
    let mut expected = vec![
        whole(north),
        OrdersFor {
            client_id: south,
            client_location_id: Some(annex),
        },
    ];
    expected.sort();
    assert_eq!(view.orders_for, expected);
    let listed = read(&t, list_practitioners);
    assert_eq!(listed[0].orders_for, expected);
}

#[test]
fn a_practitioner_may_order_for_no_client() {
    let t = open();
    let id = register(&t, Vec::new()).unwrap();
    assert!(
        read(&t, move |conn| get_practitioner(conn, id))
            .orders_for
            .is_empty()
    );
}

#[test]
fn unknown_clients_and_foreign_locations_are_refused_and_nothing_written() {
    let t = open();
    let north = client(&t, "NORTH");
    let south = client(&t, "SOUTH");
    let annex = location(&t, south, "ANNEX");
    let before = counts(&t);
    assert_code(
        register(&t, vec![whole(ClientId::generate())]),
        ErrorCode::Validation,
    );
    assert_code(
        register(
            &t,
            vec![OrdersFor {
                client_id: north,
                client_location_id: Some(annex),
            }],
        ),
        ErrorCode::Validation,
    );
    assert_code(register(&t, vec![whole(north); 51]), ErrorCode::Validation);
    assert_eq!(counts(&t), before);
}

#[test]
fn a_correction_replaces_the_links_and_counts_as_a_change() {
    let t = open();
    let north = client(&t, "NORTH");
    let south = client(&t, "SOUTH");
    let id = register(&t, vec![whole(north)]).unwrap();
    // Same facts and same links: nothing to correct.
    assert_code(
        correct(&t, id, 1, vec![whole(north)]),
        ErrorCode::Validation,
    );
    // Same facts, other links: a correction with its own revision.
    let corrected = correct(&t, id, 1, vec![whole(south)]).unwrap();
    assert_eq!(corrected.revision, 2);
    assert_eq!(corrected.orders_for, vec![whole(south)]);
    let cleared = correct(&t, id, 2, Vec::new()).unwrap();
    assert!(cleared.orders_for.is_empty());
    assert_eq!(
        audit_actions(&t)
            .iter()
            .filter(|action| *action == "identity.update_practitioner")
            .count(),
        2
    );
}

#[test]
fn a_refused_correction_keeps_the_earlier_links() {
    let t = open();
    let north = client(&t, "NORTH");
    let id = register(&t, vec![whole(north)]).unwrap();
    assert!(correct(&t, id, 5, vec![]).is_err());
    assert_code(
        correct(&t, id, 1, vec![whole(ClientId::generate())]),
        ErrorCode::Validation,
    );
    assert_eq!(
        read(&t, move |conn| get_practitioner(conn, id)).orders_for,
        vec![whole(north)]
    );
}

#[test]
fn each_link_is_shown_with_when_it_was_made_and_keeps_it_through_a_correction() {
    let t = open();
    let north = client(&t, "NORTH");
    let south = client(&t, "SOUTH");
    let id = register(&t, vec![whole(north)]).unwrap();
    let first = read(&t, move |conn| get_practitioner(conn, id)).linked_since;
    assert_eq!(first.len(), 1);
    assert_eq!(first[0].client_id, north);
    let corrected = correct(&t, id, 1, vec![whole(north), whole(south)]).unwrap();
    assert_eq!(corrected.linked_since.len(), 2);
    let kept = corrected
        .linked_since
        .iter()
        .find(|since| since.client_id == north)
        .unwrap();
    assert_eq!(kept.linked_at, first[0].linked_at);
}

#[test]
fn the_history_keeps_who_they_ordered_for_at_each_revision() {
    let t = open();
    let north = client(&t, "NORTH");
    let south = client(&t, "SOUTH");
    let id = register(&t, vec![whole(north)]).unwrap();
    correct(&t, id, 1, vec![whole(south)]).unwrap();
    let history = read(&t, move |conn| {
        directory_history(
            conn,
            DirectoryHistoryInput {
                record: DirectoryRecord::Practitioner(id),
            },
        )
    });
    let links: Vec<_> = history
        .iter()
        .map(|entry| match &entry.snapshot {
            DirectorySnapshot::Practitioner { orders_for, .. } => orders_for.clone(),
            _ => None,
        })
        .collect();
    assert_eq!(
        links,
        vec![Some(vec![whole(north)]), Some(vec![whole(south)])]
    );
}
