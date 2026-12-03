//! Current account display names for the people specimen records name. The records retain
//! only immutable user IDs and never cache mutable names; the engine resolves them on every
//! read.

use lis_specimens::{
    AccessionDetail, ContainerLookup, ExcursionView, LabelJobView, MaterialHistoryPage,
    SpecimenError,
};

use crate::commands::people::{display_names, name_of};

/// Who decided each receipt decision on the accession's specimens, and who requested each
/// label job of their containers.
pub(super) fn decisions(
    conn: &rusqlite::Connection,
    detail: &mut AccessionDetail,
) -> Result<(), SpecimenError> {
    let decisions = detail.specimens.iter().flat_map(|s| &s.decisions);
    let names = display_names(conn, decisions.map(|d| d.decided_by.as_str()))?;
    for decision in detail.specimens.iter_mut().flat_map(|s| &mut s.decisions) {
        decision.decided_by_display = name_of(&names, &decision.decided_by);
    }
    let jobs = detail
        .specimens
        .iter_mut()
        .flat_map(|s| &mut s.containers)
        .flat_map(|c| &mut c.label_jobs);
    label_jobs(conn, jobs.collect())
}

/// Who requested each label job of the container found by its label.
pub(super) fn lookup(
    conn: &rusqlite::Connection,
    found: &mut ContainerLookup,
) -> Result<(), SpecimenError> {
    label_jobs(conn, found.container.label_jobs.iter_mut().collect())
}

/// Who requested each of these label jobs.
pub(super) fn label_jobs(
    conn: &rusqlite::Connection,
    mut jobs: Vec<&mut LabelJobView>,
) -> Result<(), SpecimenError> {
    let names = display_names(conn, jobs.iter().map(|job| job.requested_by.as_str()))?;
    for job in &mut jobs {
        job.requested_by_display = name_of(&names, &job.requested_by);
    }
    Ok(())
}

/// Who recorded and who assessed each storage excursion.
pub(super) fn excursions(
    conn: &rusqlite::Connection,
    excursions: &mut [ExcursionView],
) -> Result<(), SpecimenError> {
    let ids = excursions
        .iter()
        .flat_map(|e| std::iter::once(&e.recorded_by).chain(&e.assessed_by))
        .map(String::as_str);
    let names = display_names(conn, ids)?;
    for excursion in excursions {
        excursion.recorded_by_display = name_of(&names, &excursion.recorded_by);
        excursion.assessed_by_display = excursion
            .assessed_by
            .as_ref()
            .and_then(|by| name_of(&names, by));
    }
    Ok(())
}

/// Who recorded each move, hold, disposal and depletion on a material history page.
pub(super) fn material_history(
    conn: &rusqlite::Connection,
    page: &mut MaterialHistoryPage,
) -> Result<(), SpecimenError> {
    let entries = || {
        page.moves
            .iter()
            .chain(&page.holds)
            .chain(&page.disposal)
            .chain(&page.depletion)
    };
    let names = display_names(conn, entries().map(|e| e.actor.as_str()))?;
    let entries = page
        .moves
        .iter_mut()
        .chain(&mut page.holds)
        .chain(&mut page.disposal)
        .chain(&mut page.depletion);
    for entry in entries {
        entry.actor_display = name_of(&names, &entry.actor);
    }
    Ok(())
}
