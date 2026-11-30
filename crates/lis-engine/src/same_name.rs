//! The names tried for a file whose name is already taken in a folder (local or SFTP):
//! `name.ext`, then `name-1.ext` to `name-99.ext`, then, so a file can always be placed
//! however many files share a name, the original name plus the UTC date and time of the
//! attempt (`name-20261124-103512.ext`, then `name-20261124-103512-1.ext` within the same
//! second). The caller never replaces a file: it tries the next name when one is taken.

use jiff::Timestamp;

/// Numbered names tried before the date-and-time names start.
const NUMBERED: u32 = 100;

/// The `n`-th name to try for `name`; `n` counts up from 0 without an end.
pub(crate) fn candidate(name: &str, n: u32) -> String {
    if n == 0 {
        return name.to_owned();
    }
    let (stem, extension) = match name.rsplit_once('.') {
        Some((stem, extension)) => (stem, format!(".{extension}")),
        None => (name, String::new()),
    };
    if n < NUMBERED {
        return format!("{stem}-{n}{extension}");
    }
    let stamp = Timestamp::now().strftime("%Y%m%d-%H%M%S");
    match n - NUMBERED {
        0 => format!("{stem}-{stamp}{extension}"),
        later => format!("{stem}-{stamp}-{later}{extension}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_first_hundred_names_are_numbered() {
        assert_eq!(candidate("order.hl7", 0), "order.hl7");
        assert_eq!(candidate("order.hl7", 1), "order-1.hl7");
        assert_eq!(candidate("order.hl7", 99), "order-99.hl7");
        assert_eq!(candidate("order", 2), "order-2");
    }

    #[test]
    fn later_names_keep_the_original_name_and_add_the_time() {
        let name = candidate("order.hl7", 100);
        assert!(
            name.starts_with("order-20") && name.ends_with(".hl7"),
            "{name}"
        );
        assert_eq!(name.len(), "order-20261124-103512.hl7".len());
        assert!(candidate("order.hl7", 105).ends_with("-5.hl7"));
    }

    #[test]
    fn names_stay_distinct_far_past_the_numbered_range() {
        let names: std::collections::HashSet<_> =
            (0..1000).map(|n| candidate("order.hl7", n)).collect();
        assert_eq!(names.len(), 1000);
    }
}
