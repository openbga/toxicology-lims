//! Specimen type corrections and retirement (REQ-ANA-002): each change is a new revision
//! with a reason, an immutable history and an audit event; the code is permanent once
//! anything refers to the type; retirement is refused while a current or draft method uses
//! it; a retired type is not offered to new methods.

use lis_catalog::{
    CatalogError, SpecimenTypeId, SpecimenTypeInput, SpecimenTypeView, UpdateSpecimenType,
    list_specimen_types, specimen_type_history, specimen_type_usage, update_specimen_type,
};

use crate::Catalog;

fn current(c: &Catalog, id: SpecimenTypeId) -> SpecimenTypeView {
    c.read(list_specimen_types)
        .into_iter()
        .find(|row| row.id == id)
        .unwrap()
}

/// The type's current facts with `change` applied, at its current revision.
fn correction(
    c: &Catalog,
    id: SpecimenTypeId,
    change: impl FnOnce(&mut UpdateSpecimenType),
) -> UpdateSpecimenType {
    let now = current(c, id);
    let mut input = UpdateSpecimenType {
        specimen_type_id: id,
        expected_revision: now.revision,
        code: now.code,
        name: now.name,
        active: now.active,
        reason: "Synthetic correction from the supplier sheet".to_owned(),
    };
    change(&mut input);
    input
}

fn correct(c: &Catalog, input: UpdateSpecimenType) -> Result<SpecimenTypeView, CatalogError> {
    c.as_author(move |ctx| update_specimen_type(ctx, input))
}

fn field_error(result: Result<SpecimenTypeView, CatalogError>) -> (String, String) {
    match result {
        Err(CatalogError::Invalid(error)) => (error.field, error.code),
        other => panic!("expected a validation error, got {other:?}"),
    }
}

#[test]
fn a_correction_adds_a_revision_with_history_and_audit() {
    let c = Catalog::open();
    let id = c.specimen_type;
    let input = correction(&c, id, |input| {
        input.code = "SYN-UR2".to_owned();
        input.name = "Synthetic urine corrected".to_owned();
    });
    let view = correct(&c, input).unwrap();
    assert_eq!((view.revision, view.code.as_str()), (2, "SYN-UR2"));
    assert!(view.active);
    assert_eq!(current(&c, id), view);

    let history = c.read(move |conn| {
        specimen_type_history(
            conn,
            SpecimenTypeInput {
                specimen_type_id: id,
            },
        )
    });
    let summary: Vec<_> = history
        .iter()
        .map(|row| (row.revision, row.code.as_str(), row.origin.as_str()))
        .collect();
    assert_eq!(
        summary,
        [(1, "SYN-UR", "registered"), (2, "SYN-UR2", "corrected")]
    );
    assert_eq!(history[0].reason, None);
    assert_eq!(
        history[1].reason.as_deref(),
        Some("Synthetic correction from the supplier sheet")
    );
    assert_eq!(
        c.audit_actions().last().unwrap(),
        "catalog.update_specimen_type"
    );
}

#[test]
fn an_unchanged_or_stale_correction_is_refused() {
    let c = Catalog::open();
    let id = c.specimen_type;
    let same = correction(&c, id, |_| {});
    assert_eq!(
        field_error(correct(&c, same)),
        ("specimenType".to_owned(), "unchanged".to_owned())
    );
    let stale = correction(&c, id, |input| {
        input.name = "Synthetic urine renamed".to_owned();
        input.expected_revision = 7;
    });
    assert!(matches!(
        correct(&c, stale),
        Err(CatalogError::RevisionConflict)
    ));
}

#[test]
fn the_code_is_permanent_once_a_method_uses_the_specimen_type() {
    let c = Catalog::open();
    c.draft_method(c.method("SYN-M1")).unwrap();
    let id = c.specimen_type;
    let usage = c.read(move |conn| {
        specimen_type_usage(
            conn,
            SpecimenTypeInput {
                specimen_type_id: id,
            },
        )
    });
    assert!(usage.code_in_use);
    assert_eq!(usage.methods.len(), 1);
    assert_eq!(usage.methods[0].code, "SYN-M1");

    let renamed = correction(&c, id, |input| input.code = "SYN-UR2".to_owned());
    assert_eq!(
        field_error(correct(&c, renamed)),
        ("code".to_owned(), "in_use".to_owned())
    );
    let name = correction(&c, id, |input| {
        input.name = "Synthetic urine renamed".to_owned()
    });
    assert_eq!(correct(&c, name).unwrap().name, "Synthetic urine renamed");
    let listed = current(&c, id);
    assert_eq!((listed.methods_using, listed.tests_using), (1, 0));
}

#[test]
fn retirement_waits_for_the_methods() {
    let c = Catalog::open();
    c.approved_method("SYN-M1");
    let id = c.specimen_type;
    let retire = correction(&c, id, |input| input.active = false);
    let (field, code) = field_error(correct(&c, retire));
    assert_eq!((field.as_str(), code.as_str()), ("active", "in_use"));
    assert!(current(&c, id).active);
}

#[test]
fn the_list_counts_agree_with_the_usage_the_page_lists() {
    let c = Catalog::open();
    c.draft_method(c.method("SYN-M1")).unwrap();
    let id = c.specimen_type;
    let usage = c.read(move |conn| {
        specimen_type_usage(
            conn,
            SpecimenTypeInput {
                specimen_type_id: id,
            },
        )
    });
    let listed = current(&c, id);
    assert_eq!(listed.methods_using as usize, usage.methods.len());
    assert_eq!(listed.tests_using as usize, usage.tests.len());
}
