-- A result file's value that reads as zero or negative, as an unmapped word or
-- as empty is quarantined (or set aside) with its own reason, named as in the
-- template check, instead of `malformed_value`. Rows stored earlier keep
-- `malformed_value`.
--
-- SQLite cannot widen a CHECK constraint in place, so the quarantine items and
-- the set-aside rows are rebuilt with the documented steps of 0005: create
-- `x_next`, copy, drop `x`, rename, then recreate the indexes and triggers of
-- `x`. The store runs this with foreign-key enforcement off and a full
-- foreign-key check before commit. No view or other table's trigger reads
-- either table.

CREATE TABLE res_quarantine_items_next (
    id                         TEXT    NOT NULL PRIMARY KEY,
    import_attempt_id          TEXT    NOT NULL REFERENCES res_import_attempts (id),
    record_path                TEXT    NOT NULL,
    sample_label               TEXT,
    source_test_code           TEXT,
    value_text                 TEXT,
    units_text                 TEXT,
    flags_text                 TEXT,
    status_text                TEXT,
    operator_text              TEXT,
    completed_text             TEXT,
    position_id                TEXT    REFERENCES ana_run_positions (id),
    analyte_id                 TEXT    REFERENCES cat_analytes (id),
    reason                     TEXT    NOT NULL CHECK (reason IN
                                  ('unknown_sample', 'ambiguous_sample', 'run_closed',
                                   'execution_failed', 'unknown_analyte', 'not_in_ordered_scope',
                                   'incompatible_unit', 'malformed_value', 'scale_mismatch',
                                   'conflicting_duplicate', 'dilution_not_supported',
                                   'malformed_row', 'role_mismatch', 'dilution_mismatch',
                                   'zero_or_negative_value', 'unmapped_value_word',
                                   'empty_value')),
    state                      TEXT    NOT NULL CHECK (state IN
                                  ('open', 'accepted_as_reprocessing', 'rejected',
                                   'superseded_by_retry')),
    resolved_by                TEXT,
    resolved_at                TEXT,
    resolution_reason          TEXT,
    revision                   INTEGER NOT NULL CHECK (revision >= 1),
    conflicting_measurement_id TEXT REFERENCES res_measurements (id),
    CHECK ((state = 'open') = (resolved_at IS NULL)),
    CHECK ((resolved_at IS NULL) = (resolved_by IS NULL)),
    CHECK ((resolved_at IS NULL) = (resolution_reason IS NULL))
) STRICT;

INSERT INTO res_quarantine_items_next
SELECT id, import_attempt_id, record_path, sample_label, source_test_code,
       value_text, units_text, flags_text, status_text, operator_text,
       completed_text, position_id, analyte_id, reason, state, resolved_by,
       resolved_at, resolution_reason, revision, conflicting_measurement_id
FROM res_quarantine_items;

DROP TABLE res_quarantine_items;
ALTER TABLE res_quarantine_items_next RENAME TO res_quarantine_items;

CREATE INDEX res_quarantine_open_position_analyte
    ON res_quarantine_items (position_id, analyte_id) WHERE state = 'open';

CREATE TRIGGER res_quarantine_resolve_only BEFORE UPDATE ON res_quarantine_items
WHEN OLD.state <> 'open' OR NEW.state = 'open' OR NEW.revision <> OLD.revision + 1
  OR NEW.id IS NOT OLD.id OR NEW.import_attempt_id IS NOT OLD.import_attempt_id
  OR NEW.record_path IS NOT OLD.record_path OR NEW.sample_label IS NOT OLD.sample_label
  OR NEW.source_test_code IS NOT OLD.source_test_code OR NEW.value_text IS NOT OLD.value_text
  OR NEW.units_text IS NOT OLD.units_text OR NEW.flags_text IS NOT OLD.flags_text
  OR NEW.status_text IS NOT OLD.status_text OR NEW.operator_text IS NOT OLD.operator_text
  OR NEW.completed_text IS NOT OLD.completed_text
  OR NEW.position_id IS NOT OLD.position_id OR NEW.analyte_id IS NOT OLD.analyte_id
  OR NEW.reason IS NOT OLD.reason
  OR NEW.conflicting_measurement_id IS NOT OLD.conflicting_measurement_id
BEGIN SELECT RAISE(ABORT, 'quarantine items only move from open to a resolution'); END;

CREATE TRIGGER res_quarantine_no_delete BEFORE DELETE ON res_quarantine_items
BEGIN SELECT RAISE(ABORT, 'quarantine items are never deleted'); END;

CREATE TRIGGER res_quarantine_conflicting_measurement_immutable
BEFORE UPDATE OF conflicting_measurement_id ON res_quarantine_items
BEGIN SELECT RAISE(ABORT, 'quarantine conflict context is immutable'); END;

CREATE TABLE res_set_aside_rows_next (
    id                TEXT NOT NULL PRIMARY KEY,
    import_attempt_id TEXT NOT NULL REFERENCES res_import_attempts (id),
    record_path       TEXT NOT NULL,
    sample_label      TEXT,
    source_test_code  TEXT,
    value_text        TEXT,
    type_word         TEXT,
    kind              TEXT NOT NULL CHECK (kind IN ('batch_row_not_placed', 'not_ordered_unusable')),
    reason            TEXT CHECK (reason IN
                         ('incompatible_unit', 'malformed_value', 'dilution_mismatch',
                          'dilution_not_supported', 'zero_or_negative_value',
                          'unmapped_value_word', 'empty_value')),
    CHECK ((kind = 'not_ordered_unusable') = (reason IS NOT NULL))
) STRICT;

INSERT INTO res_set_aside_rows_next
SELECT id, import_attempt_id, record_path, sample_label, source_test_code, value_text,
       type_word, kind, reason
FROM res_set_aside_rows;

DROP TABLE res_set_aside_rows;
ALTER TABLE res_set_aside_rows_next RENAME TO res_set_aside_rows;

CREATE INDEX res_set_aside_rows_attempt ON res_set_aside_rows (import_attempt_id);

CREATE TRIGGER res_set_aside_rows_no_update BEFORE UPDATE ON res_set_aside_rows
BEGIN SELECT RAISE(ABORT, 'set-aside rows are append-only'); END;
CREATE TRIGGER res_set_aside_rows_no_delete BEFORE DELETE ON res_set_aside_rows
BEGIN SELECT RAISE(ABORT, 'set-aside rows are append-only'); END;
