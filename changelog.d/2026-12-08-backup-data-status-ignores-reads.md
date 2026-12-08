---
date: 2026-12-08
type: fixed
impact: medium
title: Backups Data status no longer turns yellow when pages are opened
area: Operations
---
On **System → Backups**, **Data** said **Changes not yet in a verified copy** even right after a verified backup, because opening any page or list writes an access entry to the audit trail and the status counted it. Right after a verified backup it now shows **Every change is in a verified copy** (green), and it turns yellow only when laboratory data or security settings change. Viewing pages no longer changes it.

## Technical notes

`backup::status` compares the newest verified set with the clinical and security audit chains only; the access (read) chain is skipped through the new `Stream::records_changes`. The backup itself is unchanged and still seals every stream. Scheduling and the backup-age health check are unchanged.
