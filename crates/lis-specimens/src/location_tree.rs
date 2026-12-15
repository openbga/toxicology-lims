//! Rules for nested storage locations: parent checks and temperature ranges (#5234).
//! Pure: no database.

use std::collections::HashMap;

use lis_core::DecimalText;

use crate::error::{SpecimenError, invalid};
use crate::model::LocationId;
use crate::views::StorageLocationView;

/// The deepest nesting allowed, counting the location itself: room, refrigerator, shelf, rack
/// and box need five levels.
pub(crate) const MAX_DEPTH: usize = 6;

type Range = (Option<DecimalText>, Option<DecimalText>);

/// Sets each location's effective range: its own, or the nearest ancestor's own when it uses
/// its parent's range.
pub(crate) fn resolve_ranges(locations: &mut [StorageLocationView]) {
    let index: HashMap<LocationId, usize> = locations
        .iter()
        .enumerate()
        .map(|(at, location)| (location.location_id, at))
        .collect();
    let resolved: Vec<Range> = (0..locations.len())
        .map(|at| effective_range(locations, &index, at))
        .collect();
    for (location, (lowest, highest)) in locations.iter_mut().zip(resolved) {
        location.effective_lowest_celsius = lowest;
        location.effective_highest_celsius = highest;
    }
}

fn effective_range(
    locations: &[StorageLocationView],
    index: &HashMap<LocationId, usize>,
    start: usize,
) -> Range {
    let mut current = &locations[start];
    let mut steps = 0;
    while current.uses_parent_range && steps < locations.len() {
        let Some(&parent) = current.parent_id.as_ref().and_then(|id| index.get(id)) else {
            return (None, None);
        };
        current = &locations[parent];
        steps += 1;
    }
    (
        current.lowest_celsius.clone(),
        current.highest_celsius.clone(),
    )
}

/// Refuses a parent that is unknown, that is the location itself or one of its descendants
/// (a cycle), or that would nest the location or its descendants deeper than [`MAX_DEPTH`].
pub(crate) fn check_parent(
    all: &[StorageLocationView],
    id: LocationId,
    parent: Option<LocationId>,
) -> Result<(), SpecimenError> {
    let Some(parent) = parent else {
        return Ok(());
    };
    let parents: HashMap<LocationId, Option<LocationId>> = all
        .iter()
        .map(|location| (location.location_id, location.parent_id))
        .collect();
    if !parents.contains_key(&parent) {
        return Err(invalid(
            "parentId",
            "unknown_parent",
            "Choose an existing location.",
        ));
    }
    let mut depth = 0;
    let mut at = Some(parent);
    while let Some(ancestor) = at {
        if ancestor == id {
            return Err(invalid(
                "parentId",
                "cycle",
                "A location cannot be inside itself or inside a location it contains.",
            ));
        }
        depth += 1;
        at = parents.get(&ancestor).copied().flatten();
        if depth > all.len() {
            break;
        }
    }
    if depth + subtree_height(all, id) > MAX_DEPTH {
        return Err(invalid(
            "parentId",
            "too_deep",
            "Locations can be nested at most 6 levels deep.",
        ));
    }
    Ok(())
}

/// The levels of `id` and its descendants: 1 for a location with nothing inside it.
fn subtree_height(all: &[StorageLocationView], id: LocationId) -> usize {
    let mut level = vec![id];
    let mut height = 0;
    while !level.is_empty() && height <= all.len() {
        height += 1;
        level = all
            .iter()
            .filter(|location| location.parent_id.is_some_and(|p| level.contains(&p)))
            .map(|location| location.location_id)
            .collect();
    }
    height
}

/// Refuses a change that takes away the range of locations inside `changed` that use their
/// parent's: each location that has an effective range now must still have one after `changed`
/// is saved.
pub(crate) fn check_inheritors(
    all: &[StorageLocationView],
    changed: &StorageLocationView,
) -> Result<(), SpecimenError> {
    let mut after: Vec<StorageLocationView> = all
        .iter()
        .filter(|location| location.location_id != changed.location_id)
        .cloned()
        .collect();
    after.push(changed.clone());
    resolve_ranges(&mut after);
    let loses_range = after.iter().any(|location| {
        location.location_id != changed.location_id
            && location.effective_lowest_celsius.is_none()
            && all.iter().any(|before| {
                before.location_id == location.location_id
                    && before.effective_lowest_celsius.is_some()
            })
    });
    if loses_range {
        return Err(invalid(
            "lowestCelsius",
            "used_by_children",
            "Locations inside it use this range; give them their own range first.",
        ));
    }
    Ok(())
}

/// The own range to store, given the parent as the locations and the parent's ID. With
/// `uses_parent_range` the parent must have a range and no own range is entered; otherwise
/// both limits are entered or neither, the lowest not above the highest. The limits are
/// recorded as supplied.
pub(crate) fn own_range(
    uses_parent_range: bool,
    lowest: Option<DecimalText>,
    highest: Option<DecimalText>,
    (all, parent_id): (&[StorageLocationView], Option<LocationId>),
) -> Result<Range, SpecimenError> {
    if uses_parent_range {
        if lowest.is_some() || highest.is_some() {
            return Err(invalid(
                "lowestCelsius",
                "not_applicable",
                "Clear the limits to use the parent's range.",
            ));
        }
        let has_range = all.iter().any(|row| {
            Some(row.location_id) == parent_id && row.effective_lowest_celsius.is_some()
        });
        if !has_range {
            return Err(invalid(
                "usesParentRange",
                "no_parent_range",
                "The location it is inside has no allowed range to use.",
            ));
        }
        return Ok((None, None));
    }
    match (&lowest, &highest) {
        (Some(low), Some(high)) if low.cmp_numeric(high).is_gt() => Err(invalid(
            "lowestCelsius",
            "range_order",
            "The lowest allowed temperature cannot be above the highest.",
        )),
        (Some(_), None) | (None, Some(_)) => Err(invalid(
            "highestCelsius",
            "incomplete_range",
            "Enter both the lowest and the highest allowed temperature, or neither.",
        )),
        _ => Ok((lowest, highest)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::LocationType;

    fn location(parent: Option<LocationId>) -> StorageLocationView {
        StorageLocationView {
            location_id: LocationId::generate(),
            code: "syn".to_owned(),
            name: "Synthetic".to_owned(),
            storage_condition: None,
            active: true,
            parent_id: parent,
            location_type: Some(LocationType::Shelf),
            uses_parent_range: false,
            lowest_celsius: None,
            highest_celsius: None,
            effective_lowest_celsius: None,
            effective_highest_celsius: None,
            capacity: None,
            revision: 1,
        }
    }

    fn degrees(text: &str) -> Option<DecimalText> {
        Some(DecimalText::parse(text).unwrap())
    }

    #[test]
    fn a_location_cannot_be_inside_itself_or_what_it_contains() {
        let root = location(None);
        let child = location(Some(root.location_id));
        let all = vec![root.clone(), child.clone()];
        assert!(check_parent(&all, root.location_id, Some(root.location_id)).is_err());
        assert!(check_parent(&all, root.location_id, Some(child.location_id)).is_err());
        assert!(check_parent(&all, child.location_id, Some(root.location_id)).is_ok());
        assert!(check_parent(&all, child.location_id, Some(LocationId::generate())).is_err());
    }

    #[test]
    fn nesting_is_limited_including_the_levels_below() {
        let mut all = vec![location(None)];
        for _ in 1..MAX_DEPTH {
            let parent = all.last().map(|l| l.location_id);
            all.push(location(parent));
        }
        let deepest = all.last().unwrap().location_id;
        assert!(check_parent(&all, LocationId::generate(), Some(deepest)).is_err());
        let first = all[0].location_id;
        let other_root = location(None);
        all.push(other_root.clone());
        assert!(check_parent(&all, first, Some(other_root.location_id)).is_err());
    }

    #[test]
    fn a_location_uses_the_nearest_range_up_the_tree() {
        let mut room = location(None);
        room.lowest_celsius = degrees("2");
        room.highest_celsius = degrees("8");
        let mut fridge = location(Some(room.location_id));
        fridge.uses_parent_range = true;
        let mut shelf = location(Some(fridge.location_id));
        shelf.uses_parent_range = true;
        let mut all = vec![shelf, fridge, room];
        resolve_ranges(&mut all);
        assert_eq!(all[0].effective_lowest_celsius, degrees("2"));
        assert_eq!(all[0].effective_highest_celsius, degrees("8"));
        assert_eq!(all[2].effective_lowest_celsius, degrees("2"));
    }

    #[test]
    fn a_range_cannot_be_taken_from_locations_that_use_it() {
        let mut fridge = location(None);
        fridge.lowest_celsius = degrees("2");
        fridge.highest_celsius = degrees("8");
        let mut shelf = location(Some(fridge.location_id));
        shelf.uses_parent_range = true;
        let mut all = vec![fridge.clone(), shelf];
        resolve_ranges(&mut all);
        let mut cleared = fridge.clone();
        cleared.lowest_celsius = None;
        cleared.highest_celsius = None;
        assert!(check_inheritors(&all, &cleared).is_err());
        let mut changed = fridge;
        changed.lowest_celsius = degrees("4");
        assert!(check_inheritors(&all, &changed).is_ok());
    }

    #[test]
    fn ranges_are_both_limits_in_order_or_the_parents() {
        assert!(own_range(false, degrees("2"), degrees("8"), (&[], None)).is_ok());
        assert!(own_range(false, None, None, (&[], None)).is_ok());
        assert!(own_range(false, degrees("-20"), degrees("-10"), (&[], None)).is_ok());
        assert!(own_range(false, degrees("8"), degrees("2"), (&[], None)).is_err());
        assert!(own_range(false, degrees("2"), None, (&[], None)).is_err());
        assert!(own_range(true, degrees("2"), degrees("8"), (&[], None)).is_err());
        assert!(own_range(true, None, None, (&[], None)).is_err());
        let mut parent = location(None);
        parent.effective_lowest_celsius = degrees("2");
        parent.effective_highest_celsius = degrees("8");
        let id = parent.location_id;
        let all = [parent];
        assert_eq!(
            own_range(true, None, None, (&all, Some(id))).unwrap(),
            (None, None)
        );
    }
}
