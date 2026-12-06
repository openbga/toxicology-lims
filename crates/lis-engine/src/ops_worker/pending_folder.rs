//! The folder an exit export was held for until the person confirms a drive not known to
//! be encrypted (#5087). Memory only, so the renderer never names a path; held for one
//! person and for a short time, so a folder chosen earlier cannot be used by a later request.

use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use super::locked;

/// How long a held folder waits for the confirming retry.
const HOLD: Duration = Duration::from_secs(120);

struct Held {
    /// The actor ID of the person who chose the folder.
    actor: String,
    folder: PathBuf,
    since: Instant,
}

/// At most one held folder: a new request replaces it.
#[derive(Default)]
pub(crate) struct PendingExitFolder(Mutex<Option<Held>>);

impl PendingExitFolder {
    /// Holds `folder` for `actor`'s retry, replacing any earlier one.
    pub(crate) fn hold(&self, actor: &str, folder: PathBuf) {
        self.hold_at(actor, folder, Instant::now());
    }

    /// Takes the folder held for `actor`, `None` when nothing is held for them or it has
    /// waited too long. Another person's held folder stays.
    pub(crate) fn take(&self, actor: &str) -> Option<PathBuf> {
        self.take_at(actor, Instant::now())
    }

    /// Drops what is held for `actor`: a new request, or a folder dialog they cancelled.
    pub(crate) fn clear(&self, actor: &str) {
        let mut held = locked(&self.0);
        if held.as_ref().is_some_and(|held| held.actor == actor) {
            *held = None;
        }
    }

    fn hold_at(&self, actor: &str, folder: PathBuf, now: Instant) {
        *locked(&self.0) = Some(Held {
            actor: actor.to_owned(),
            folder,
            since: now,
        });
    }

    fn take_at(&self, actor: &str, now: Instant) -> Option<PathBuf> {
        let mut held = locked(&self.0);
        if held.as_ref().is_none_or(|held| held.actor != actor) {
            return None;
        }
        held.take()
            .filter(|held| now.saturating_duration_since(held.since) <= HOLD)
            .map(|held| held.folder)
    }
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;
    use std::time::{Duration, Instant};

    use super::{HOLD, PendingExitFolder};

    #[test]
    fn a_held_folder_goes_to_the_same_person_once() {
        let pending = PendingExitFolder::default();
        pending.hold("ann", PathBuf::from("/drive/a"));
        assert_eq!(pending.take("bob"), None, "not another person's");
        assert_eq!(pending.take("ann"), Some(PathBuf::from("/drive/a")));
        assert_eq!(pending.take("ann"), None, "only once");
    }

    #[test]
    fn a_new_request_replaces_and_clearing_drops_it() {
        let pending = PendingExitFolder::default();
        pending.hold("ann", PathBuf::from("/drive/a"));
        pending.hold("ann", PathBuf::from("/drive/b"));
        assert_eq!(pending.take("ann"), Some(PathBuf::from("/drive/b")));
        pending.hold("ann", PathBuf::from("/drive/c"));
        pending.clear("bob");
        pending.clear("ann");
        assert_eq!(pending.take("ann"), None);
    }

    #[test]
    fn a_folder_that_waited_too_long_is_not_given_out() {
        let pending = PendingExitFolder::default();
        let start = Instant::now();
        pending.hold_at("ann", PathBuf::from("/drive/a"), start);
        let late = start + HOLD + Duration::from_secs(1);
        assert_eq!(pending.take_at("ann", late), None);
        pending.hold_at("ann", PathBuf::from("/drive/a"), start);
        assert!(pending.take_at("ann", start + HOLD).is_some());
    }
}
