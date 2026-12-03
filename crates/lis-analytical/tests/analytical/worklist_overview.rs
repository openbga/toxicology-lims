//! The worklist overview (REQ-ANA-001): waiting containers by method, the oldest
//! receipt and the method of the newest run.

use lis_analytical::{WorklistMethod, WorklistOverview};

use crate::{Fixture, fixture, read};

fn full_overview(f: &Fixture) -> WorklistOverview {
    read(f, lis_analytical::worklist_overview)
}

fn overview(f: &Fixture) -> Vec<WorklistMethod> {
    full_overview(f).methods
}

fn of_version(
    methods: &[WorklistMethod],
    version: lis_catalog::MethodVersionId,
) -> &WorklistMethod {
    methods
        .iter()
        .find(|method| {
            method
                .versions
                .iter()
                .any(|v| v.method_version_id == version)
        })
        .unwrap()
}

#[test]
fn the_overview_counts_waiting_containers_for_each_method() {
    let f = fixture();
    let pending = f.urine_material();
    let methods = overview(&f);
    assert_eq!(methods.len(), 2, "a method with nothing waiting stays");
    let urine = of_version(&methods, f.urine.method);
    assert_eq!(urine.waiting, 1);
    assert!(urine.oldest_received_at.is_some());
    assert_eq!(urine.versions.len(), 1);
    assert!(urine.versions[0].current);
    assert_eq!(urine.versions[0].version, 1);
    let oral = of_version(&methods, f.oral_fluid.method);
    assert_eq!(oral.waiting, 0);
    assert_eq!(oral.oldest_received_at, None);
    assert_eq!(methods[0].method_id, urine.method_id, "most waiting first");
    assert!(
        methods.iter().all(|method| !method.last_used),
        "no run yet"
    );
    let method = f.urine.method;
    let listed = read(&f, move |conn| lis_analytical::list_worklist(conn, method));
    assert_eq!(listed[0].label_code, pending.label);
    assert_eq!(Some(listed[0].received_at), urine.oldest_received_at);
}

#[test]
fn the_overview_counts_distinct_containers_overall_and_per_version() {
    let f = fixture();
    f.urine_material();
    let full = full_overview(&f);
    assert_eq!(full.waiting, 1, "distinct containers over all methods");
    let urine = of_version(&full.methods, f.urine.method);
    assert_eq!(urine.versions[0].waiting, 1, "the version's own count");
    let oral = of_version(&full.methods, f.oral_fluid.method);
    assert_eq!(oral.versions[0].waiting, 0);
}

#[test]
fn a_placed_container_stops_waiting_and_its_method_is_last_used() {
    let f = fixture();
    let pending = f.urine_material();
    f.place(f.open_run().run_id, "S1", &pending.label).unwrap();
    let methods = overview(&f);
    let urine = of_version(&methods, f.urine.method);
    assert_eq!(urine.waiting, 0);
    assert!(urine.last_used);
    assert!(!of_version(&methods, f.oral_fluid.method).last_used);
}
