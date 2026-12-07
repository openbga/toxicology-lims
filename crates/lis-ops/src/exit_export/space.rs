//! What an exit package needs on disk, and whether the folder chosen for it can hold it
//! (#5087). The dialog shows the estimate before a folder is chosen; the engine refuses a
//! folder without room before anything is written, instead of a full drive failing the
//! export half way with `write_failed`.

use std::fs;
use std::io;
use std::path::Path;

use lis_store::{ARTIFACTS_DIR, ArtifactDigest, DATABASE_FILE};

use crate::backup::BackupError;
use crate::host::{self, DiskEncryption};

const MIB: u64 = 1 << 20;
const GIB: u64 = 1 << 30;
/// The schema, data dictionary, anchors, verifier, README and manifest: well under this.
const FIXED_BYTES: u64 = 4 * MIB;

/// What the package would hold now, and the space it needs.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PackageEstimate {
    /// The database copy: the database file and its write-ahead log, an upper bound.
    pub database_bytes: u64,
    /// Stored files (report PDFs, result files) the package copies.
    pub artifact_count: u64,
    /// Their total length.
    pub artifact_bytes: u64,
    /// Space the chosen drive needs: both sizes, a tenth more for file system overhead, and
    /// room for the small files around them.
    pub needed_bytes: u64,
}

/// Measures the database and the stored files of `data_dir`.
pub fn estimate(data_dir: &Path) -> io::Result<PackageEstimate> {
    let database_bytes = file_length(&data_dir.join(DATABASE_FILE))?
        + file_length(&data_dir.join(format!("{DATABASE_FILE}-wal")))?;
    let (mut artifact_count, mut artifact_bytes) = (0_u64, 0_u64);
    // No stored files yet (no artifacts folder), or one removed while listing, is zero.
    let entries = match fs::read_dir(data_dir.join(ARTIFACTS_DIR)) {
        Ok(entries) => Some(entries),
        Err(error) if error.kind() == io::ErrorKind::NotFound => None,
        Err(error) => return Err(error),
    };
    for entry in entries.into_iter().flatten() {
        if let Some(length) = stored_file_length(&entry?)? {
            artifact_count += 1;
            artifact_bytes = artifact_bytes.saturating_add(length);
        }
    }
    let content = database_bytes.saturating_add(artifact_bytes);
    Ok(PackageEstimate {
        database_bytes,
        artifact_count,
        artifact_bytes,
        needed_bytes: content
            .saturating_add(content / 10)
            .saturating_add(FIXED_BYTES),
    })
}

/// The length of a stored file; `None` for anything else, and for an entry removed since the
/// folder was listed.
fn stored_file_length(entry: &fs::DirEntry) -> io::Result<Option<u64>> {
    let is_artifact = entry
        .file_name()
        .to_str()
        .is_some_and(|name| name.parse::<ArtifactDigest>().is_ok());
    match entry.metadata() {
        Ok(metadata) if is_artifact && metadata.is_file() => Ok(Some(metadata.len())),
        Ok(_) => Ok(None),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error),
    }
}

fn file_length(path: &Path) -> io::Result<u64> {
    match fs::metadata(path) {
        Ok(metadata) => Ok(metadata.len()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(0),
        Err(error) => Err(error),
    }
}

/// Refuses `folder` when its drive has less free space than the package needs; answers
/// whether that drive is encrypted (`None`: the probe could not tell). Probes run
/// subprocesses, so the engine calls this off the database threads. A drive whose free
/// space cannot be read, or whose package size cannot be estimated, is not refused: a
/// failed estimate never stops an export (a full drive then fails as `write_failed`).
pub fn check_folder(data_dir: &Path, folder: &Path) -> Result<Option<DiskEncryption>, BackupError> {
    let folder = fs::canonicalize(folder).map_err(|_| BackupError::ExportFolderUnusable)?;
    let needed = estimate(data_dir)
        .ok()
        .map(|estimate| estimate.needed_bytes);
    if let (Some(needed), Some(available)) = (needed, host::available_bytes(&folder))
        && available < needed
    {
        return Err(BackupError::ExportSpaceShort {
            available: size_text(available, false),
            needed: size_text(needed, true),
        });
    }
    Ok(host::probe_disk_encryption(&folder))
}

/// `12 MiB` or `1.5 GiB`; whole mebibytes round down (`up` false: free space) or up
/// (`up` true: space needed), so the message never promises more room than there is.
pub(crate) fn size_text(bytes: u64, up: bool) -> String {
    if bytes >= GIB {
        let tenths = bytes / (GIB / 10);
        return format!("{}.{} GiB", tenths / 10, tenths % 10);
    }
    let whole = if up { bytes.div_ceil(MIB) } else { bytes / MIB };
    format!("{whole} MiB")
}

#[cfg(test)]
mod tests {
    use std::fs;

    use tempfile::tempdir;

    use super::{MIB, check_folder, estimate, size_text};

    #[test]
    fn sizes_round_toward_the_shortfall() {
        assert_eq!(size_text(12 * MIB + 1, false), "12 MiB");
        assert_eq!(size_text(30 * MIB - 1, true), "30 MiB");
        assert_eq!(size_text(3 << 29, false), "1.5 GiB");
    }

    #[test]
    fn the_estimate_counts_the_database_and_stored_files_only() {
        let dir = tempdir().unwrap();
        fs::write(dir.path().join("lis.sqlite3"), vec![0; 1000]).unwrap();
        fs::write(dir.path().join("lis.sqlite3-wal"), vec![0; 500]).unwrap();
        let artifacts = dir.path().join("artifacts");
        fs::create_dir(&artifacts).unwrap();
        fs::write(artifacts.join("a".repeat(64)), vec![0; 200]).unwrap();
        fs::write(artifacts.join(".tmp-in-progress"), vec![0; 999]).unwrap();

        let estimate = estimate(dir.path()).unwrap();

        assert_eq!(estimate.database_bytes, 1500);
        assert_eq!((estimate.artifact_count, estimate.artifact_bytes), (1, 200));
        assert_eq!(estimate.needed_bytes, 1700 + 170 + 4 * MIB);
    }

    #[test]
    fn a_missing_artifacts_folder_counts_as_no_stored_files() {
        let dir = tempdir().unwrap();
        fs::write(dir.path().join("lis.sqlite3"), vec![0; 1000]).unwrap();

        let estimate = estimate(dir.path()).unwrap();

        assert_eq!(estimate.database_bytes, 1000);
        assert_eq!((estimate.artifact_count, estimate.artifact_bytes), (0, 0));
    }

    // Windows answers `DirEntry::metadata` from the listing, so a file removed afterwards still
    // reports its length there; only Unix looks the file up again.
    #[cfg(unix)]
    #[test]
    fn a_stored_file_removed_after_listing_counts_as_nothing() {
        use super::stored_file_length;

        let dir = tempdir().unwrap();
        let (kept, gone) = ("a".repeat(64), "b".repeat(64));
        fs::write(dir.path().join(&kept), vec![0; 7]).unwrap();
        fs::write(dir.path().join(&gone), vec![0; 9]).unwrap();
        let entries = fs::read_dir(dir.path())
            .unwrap()
            .collect::<Result<Vec<_>, _>>()
            .unwrap();
        fs::remove_file(dir.path().join(&gone)).unwrap();

        let lengths: Vec<_> = entries
            .iter()
            .map(|entry| stored_file_length(entry).unwrap())
            .collect();

        assert_eq!(lengths.iter().flatten().sum::<u64>(), 7);
        assert_eq!(lengths.len(), 2);
    }

    #[test]
    fn an_estimate_that_fails_does_not_stop_the_folder_check() {
        let dir = tempdir().unwrap();
        // The artifacts "folder" is a file: listing it fails with something other than
        // not-found, so the estimate fails.
        fs::write(dir.path().join("artifacts"), b"x").unwrap();
        assert!(estimate(dir.path()).is_err());
        let target = tempdir().unwrap();

        assert!(check_folder(dir.path(), target.path()).is_ok());
    }

    #[test]
    fn a_folder_that_does_not_exist_is_unusable() {
        let dir = tempdir().unwrap();
        fs::write(dir.path().join("lis.sqlite3"), b"x").unwrap();
        fs::create_dir(dir.path().join("artifacts")).unwrap();
        let error = check_folder(dir.path(), &dir.path().join("missing")).unwrap_err();
        assert!(matches!(
            error,
            crate::backup::BackupError::ExportFolderUnusable
        ));
    }
}
