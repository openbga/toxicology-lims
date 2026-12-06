-- Who disabled each analyzer and when, so the analyzer listeners window can say so without the
-- audit trail. The columns are cleared when the analyzer is enabled again. Analyzers disabled
-- before this migration have no such record; their audit events remain.
ALTER TABLE ifc_instruments ADD COLUMN disabled_by TEXT;
ALTER TABLE ifc_instruments ADD COLUMN disabled_at TEXT;
