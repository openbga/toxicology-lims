-- The clients and locations a practitioner ordered for at each revision, as a JSON list of
-- links, so a correction of only "Orders for" shows what changed. Revisions from before this
-- keep NULL (not recorded).
ALTER TABLE idn_directory_history ADD COLUMN orders_for TEXT;
