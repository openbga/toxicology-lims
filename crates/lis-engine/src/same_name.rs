//! The names tried for a file whose name is already taken in a folder (local or SFTP):
//! `name.ext`, then `name-1.ext` to `name-99.ext`, then, so a file can always be placed
//! however many files share a name, the original name plus the UTC date and time of the
//! attempt (`name-20261124-103512.ext`, then `name-20261124-103512-1.ext` within the same
//! second). The caller never replaces a file: it tries the next name when one is taken, and
//! gives up after [`MAX_NAMES`] names.

use jiff::Timestamp;

/// Numbered names tried before the date-and-time names start.
const NUMBERED: u32 = 100;

/// Names tried at most, so a full or odd folder ends in an error instead of a loop.
const MAX_NAMES: u32 = 10_000;

/// The names to try for `name`, in order. The date and time are read once, so one placement
/// never mixes two times; a name already taken is skipped by the caller.
pub(crate) fn names(name: &str) -> impl Iterator<Item = String> {
    let stamp = Timestamp::now().strftime("%Y%m%d-%H%M%S").to_string();
    let name = name.to_owned();
    (0..MAX_NAMES).map(move |n| candidate(&name, n, &stamp))
}

/// The `n`-th name to try for `name`; `n` counts up from 0.
fn candidate(name: &str, n: u32, stamp: &str) -> String {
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
    match n - NUMBERED {
        0 => format!("{stem}-{stamp}{extension}"),
        later => format!("{stem}-{stamp}-{later}{extension}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const STAMP: &str = "20261124-103512";

    #[test]
    fn the_first_hundred_names_are_numbered() {
        assert_eq!(candidate("order.hl7", 0, STAMP), "order.hl7");
        assert_eq!(candidate("order.hl7", 1, STAMP), "order-1.hl7");
        assert_eq!(candidate("order.hl7", 99, STAMP), "order-99.hl7");
        assert_eq!(candidate("order", 2, STAMP), "order-2");
    }

    #[test]
    fn later_names_keep_the_original_name_and_add_the_time() {
        assert_eq!(
            candidate("order.hl7", 100, STAMP),
            "order-20261124-103512.hl7"
        );
        assert_eq!(
            candidate("order.hl7", 105, STAMP),
            "order-20261124-103512-5.hl7"
        );
    }

    #[test]
    fn names_stay_distinct_and_end() {
        let names: Vec<_> = names("order.hl7").collect();
        let distinct: std::collections::HashSet<_> = names.iter().collect();
        assert_eq!(names.len(), MAX_NAMES as usize);
        assert_eq!(distinct.len(), names.len());
    }
}
