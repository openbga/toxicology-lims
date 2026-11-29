//! Bench records as audit records: a readable name beside the ID, and Find by it (#5021).

use lis_analytical::MaterialKind;
use lis_audit::RecordSearch;

use crate::{LATER, fixture, read};

fn label(f: &crate::Fixture, record_type: &'static str, id: String) -> Option<String> {
    read(f, move |conn| {
        Ok(lis_analytical::audit_record_label(conn, record_type, &id)?)
    })
}

fn search(f: &crate::Fixture, text: &'static str) -> Vec<(&'static str, String)> {
    read(f, move |conn| {
        let search = RecordSearch {
            record_type: None,
            text,
            limit: 20,
        };
        Ok(lis_analytical::audit_record_search(conn, &search)?)
    })
}

#[test]
fn a_lot_is_named_by_its_number_product_and_kind_and_found_by_them() {
    let f = fixture();
    let control = f.lot(MaterialKind::Control, "LOT-A1", LATER);
    let reagent = f.lot(MaterialKind::Reagent, "LOT-B2", LATER);
    assert_eq!(
        label(&f, "lot", control.to_string()).as_deref(),
        Some("LOT-A1 · Synthetic material (Control)")
    );
    assert_eq!(
        label(&f, "lot", reagent.to_string()).as_deref(),
        Some("LOT-B2 · Synthetic material (Reagent)")
    );
    let by_number = search(&f, "lot-a");
    assert!(by_number.contains(&("lot", control.to_string())));
    assert!(!by_number.contains(&("lot", reagent.to_string())));
    // The control's sample label is QC-<number>; the product matches both lots.
    assert!(search(&f, "QC-LOT").contains(&("lot", control.to_string())));
    let by_product = search(&f, "synthetic mat");
    assert!(by_product.contains(&("lot", control.to_string())));
    assert!(by_product.contains(&("lot", reagent.to_string())));
}

#[test]
fn a_run_and_its_positions_are_named_by_method_instrument_and_labels() {
    let f = fixture();
    let run = f.open_run();
    let (with_control, _lot) = f.control(run.run_id, "P2");
    let name = label(&f, "run", run.run_id.to_string()).unwrap();
    assert!(
        name.starts_with(&format!(
            "{} v{} on {} · 20",
            run.method_code, run.method_version, run.instrument_name
        )),
        "{name}"
    );
    let position = with_control
        .positions
        .iter()
        .find(|position| position.label == "P2")
        .unwrap();
    let position_name = label(&f, "run_position", position.position_id.to_string()).unwrap();
    assert!(position_name.starts_with(&name), "{position_name}");
    assert!(
        position_name.ends_with(&format!(" · position P2 · {}", position.sample_label)),
        "{position_name}"
    );
    let by_method = search(&f, "syn-ur");
    assert!(by_method.contains(&("run", run.run_id.to_string())));
    assert!(search(&f, "P2").contains(&("run_position", position.position_id.to_string())));
    assert_eq!(label(&f, "run", "not-a-run".to_owned()), None);
    assert_eq!(label(&f, "container", run.run_id.to_string()), None);
}

/// Every Bench record type's label query runs against the real schema: an unknown ID gives no
/// label, never an error that would fail the whole audit page.
#[test]
fn every_bench_record_type_has_a_label_query_that_runs() {
    let f = fixture();
    for record_type in [
        "lot",
        "run",
        "run_position",
        "prep_batch",
        "execution",
        "deviation",
        "qc_observation",
        "qc_conflict",
        "qc_assessment",
        "source_registration",
    ] {
        assert_eq!(
            label(&f, record_type, "no-such-record".to_owned()),
            None,
            "{record_type}"
        );
    }
}

#[test]
fn a_source_registration_is_named_by_its_sender_and_instrument_and_found_by_them() {
    let f = fixture();
    f.register_source(lis_analytical::RevisionIndicator::None, false);
    let id: String = f
        .raw()
        .query_row("SELECT id FROM ana_source_registrations", [], |row| {
            row.get(0)
        })
        .unwrap();
    let name = label(&f, "source_registration", id.clone()).unwrap();
    assert!(name.starts_with("SYNTHETIC 1.0 · "), "{name}");
    assert!(search(&f, "synth").contains(&("source_registration", id)));
}
