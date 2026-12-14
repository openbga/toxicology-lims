-- Nested storage locations with a type, an allowed temperature range and a capacity (#5234).
-- Existing locations stay valid as roots with no type, range or capacity.
-- Temperatures are exact decimal text in degrees Celsius, as supplied by the laboratory.

ALTER TABLE spc_locations ADD COLUMN parent_id TEXT REFERENCES spc_locations (id);
ALTER TABLE spc_locations ADD COLUMN location_type TEXT
    CHECK (location_type IN ('room', 'refrigerator', 'freezer', 'shelf', 'rack', 'box'));
ALTER TABLE spc_locations ADD COLUMN uses_parent_range INTEGER NOT NULL DEFAULT 0
    CHECK (uses_parent_range IN (0, 1));
ALTER TABLE spc_locations ADD COLUMN lowest_celsius TEXT;
ALTER TABLE spc_locations ADD COLUMN highest_celsius TEXT;
ALTER TABLE spc_locations ADD COLUMN capacity INTEGER CHECK (capacity IS NULL OR capacity > 0);

CREATE INDEX spc_locations_by_parent ON spc_locations (parent_id);
