-- Specimen type corrections and retirement (REQ-ANA-002, DM-05 pattern, like analytes). The
-- row keeps its ID, so methods, validity policies and specimens that refer to it follow
-- the correction; issued reports keep the text they froze. Every revision is kept in an
-- immutable history; legacy baselines preserve the facts without inventing an author.
CREATE TABLE cat_specimen_type_history (
    specimen_type_id TEXT    NOT NULL REFERENCES cat_specimen_types (id),
    revision         INTEGER NOT NULL CHECK (revision >= 1),
    code             TEXT    NOT NULL,
    name             TEXT    NOT NULL,
    active           INTEGER NOT NULL CHECK (active IN (0, 1)),
    recorded_at      TEXT    NOT NULL,
    recorded_by      TEXT,
    reason           TEXT,
    origin           TEXT    NOT NULL CHECK (origin IN ('legacy_baseline', 'registered', 'corrected')),
    PRIMARY KEY (specimen_type_id, revision),
    CHECK ((origin = 'legacy_baseline') = (recorded_by IS NULL)),
    CHECK ((origin = 'corrected') = (reason IS NOT NULL))
) STRICT;

CREATE TRIGGER cat_specimen_type_history_no_update BEFORE UPDATE ON cat_specimen_type_history
BEGIN
    SELECT RAISE(ABORT, 'specimen type history is immutable');
END;

CREATE TRIGGER cat_specimen_type_history_no_delete BEFORE DELETE ON cat_specimen_type_history
BEGIN
    SELECT RAISE(ABORT, 'specimen type history is retained');
END;

ALTER TABLE cat_specimen_types ADD COLUMN active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1));
ALTER TABLE cat_specimen_types ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1);

INSERT INTO cat_specimen_type_history (specimen_type_id, revision, code, name, active,
    recorded_at, origin)
SELECT id, 1, code, name, 1, created_at, 'legacy_baseline'
FROM cat_specimen_types;

-- An update must be the next revision and match its history row. The command refuses a
-- code change while anything refers to the specimen type, and specimens refer to its code
-- through a foreign key.
DROP TRIGGER cat_specimen_types_no_update;

CREATE TRIGGER cat_specimen_types_versioned BEFORE UPDATE ON cat_specimen_types
WHEN NEW.id IS NOT OLD.id OR NEW.created_at IS NOT OLD.created_at
 OR NEW.revision <> OLD.revision + 1
 OR NOT EXISTS (
    SELECT 1 FROM cat_specimen_type_history h WHERE h.specimen_type_id = NEW.id
      AND h.revision = NEW.revision AND h.code = NEW.code AND h.name = NEW.name
      AND h.active = NEW.active
 )
BEGIN
    SELECT RAISE(ABORT, 'specimen type correction requires matching immutable history');
END;
