# Exit export

The application can write a complete, portable folder package for leaving the application or
keeping an independently readable copy. It does not need a cloud service or a service provider.

An exit export is one of the most sensitive operations. It requires the export capability, a
reason and fresh confirmation with your password or security key, and it is recorded in the security audit stream.

## Create the package

1. Attach or prepare encrypted media with enough free space.
2. Open **Exit export** and choose **Export all data**. The dialog says what the package holds: the
   database size, the number of stored files, the audit anchors, data dictionary and independent
   verifier, and the space the destination drive needs.
3. Read the plaintext warning, enter the reason (for example "Independent copy before the annual
   audit") and confirm with your password or security key, then choose **Choose folder and export**
   and pick the destination folder. Nothing is written before the folder is chosen.
4. If the drive has less free space than the package needs, the export is refused before anything is
   written, for example "The drive has 12 MiB free; the package needs about 30 MiB." Free space or
   choose another drive.
5. If the drive is not encrypted, or the app cannot check whether it is, the dialog asks once more.
   Tick the box only if the laboratory permits keeping the package on that drive; clear it to choose
   another folder. The request records whether the drive was known to be encrypted.
6. Wait for the export list to show a successful terminal state. Do not use an incomplete folder.

The space estimate is the database file with its write-ahead log plus the stored files, a tenth more
for file system overhead and 4 MiB for the small files around them. A drive whose free space cannot be
read is not refused; the write then fails as `write_failed` and the incomplete folder is removed.

## Find and check a package later

The page opens with a summary: when the last export was made and how it ended, what has been
recorded since the last verified export (audit events, not counting the exports' own, and released
report revisions), and the reminder that the package is not encrypted. The list shows when each
export was requested (the time zone is named in the header), by whom, its state, the folder with its
full path, the size, how long it took and, for a failed export, the cause in words: the drive is
full or was removed while writing, the folder could not be used, or a file read back differs from the
manifest.

Click a row to open it in a side panel with **Open folder**, **Copy SHA-256**, the full package
name and manifest SHA-256, what the package holds, when it was requested and finished (short times; the full time and zone on hover),
the reason and a link to the audit trail. **Open folder** opens the stored folder in the system's file
manager and records an access event in the audit trail (the export, never the path); if its drive is
not connected, a notice says so. The folder's path and the reason are stored
with the request. The path is never written to audit events or logs; the reason is recorded in the
request's audit event. Exports requested before this was kept show only the folder name.

The application creates a new folder whose name begins `toxicology-lims-exit-`. A complete package has a
`manifest.json`; a matching folder without that file is interrupted and must not be used.
Earlier `vibe-tox-exit-` folders remain readable and verifiable; the outer folder name is
not a format identifier.

## Package contents

The package holds a `README.txt` with the format and verification instructions, `manifest.json`,
the integrity-checked database snapshot, every retained stored file, a line for every audit seal,
the schema, data dictionaries and migration sources, and a convenience copy of the verifier. The
exact layout is specified in
[Backup and export formats](../architecture/backup-and-export-formats.md#exit-export-vibe-tox-exit-1).

## Check the package independently

The verifier inside the package must be treated as package data until compared with a trusted
copy. If a package were altered, its embedded verifier could be altered to hide the change. First
obtain `scripts/verify_exit_export.py` from the trusted application installation or the published
source at the package's application version.

1. Compute the SHA-256 of the embedded `tools/verify_export.py` with an operating-system tool.
2. Compute the SHA-256 of the trusted verifier. Compare all 64 hexadecimal digits with each other
   and with the verifier digest printed in the package's `README.txt`.
3. Run the trusted copy from outside the package:

   ```text
   python3 -I /trusted/path/verify_exit_export.py "/path/to/toxicology-lims-exit-…"
   ```

   On Windows, use the laboratory's trusted Python 3 launcher if it is named differently.

4. Accept the check only when the verifier reports every check and exits successfully. Preserve
   any failed package and its output for investigation; do not edit the package to make it pass.

Only after the embedded script's digest matches a trusted copy may it be run instead. The
anchors inside the package demonstrate only internal consistency; compare separately held off-host
anchors as well when investigating privileged tampering. The checks the verifier performs are
listed in [Checking a package](../architecture/backup-and-export-formats.md#checking-a-package).

## Media handling

The package is plaintext PHI. It is not a backup-format ciphertext bundle.

- Write it only to encrypted media controlled by the laboratory.
- Give it only to people authorized for the complete laboratory record.
- Keep the package out of ordinary email, consumer file-sharing accounts, issue trackers and
  developer support channels.
- Apply the laboratory's approved retention, legal-hold, transport and disposal procedure.
- Verify the receiving system's custody and reconciliation before treating a migration as
  complete.

The application currently exports only data held by the local installation. Optional cloud
services and export of cloud-held copies are not built.
