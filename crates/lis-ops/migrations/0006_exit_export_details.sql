-- What the Exit export page shows about an export (#5086): the chosen folder's full path,
-- so the package can be found again on a USB drive or another computer, and the reason
-- given for the export. Both are written with the request and never change afterwards.
-- Exports requested before this migration have neither: the page shows `folder_label`
-- alone for them. The path holds no patient information; it is never put in an audit
-- event, a log line or an error message.
ALTER TABLE ops_exit_exports ADD COLUMN folder_path TEXT;
ALTER TABLE ops_exit_exports ADD COLUMN reason TEXT;

DROP TRIGGER ops_exit_exports_transition;

CREATE TRIGGER ops_exit_exports_transition BEFORE UPDATE ON ops_exit_exports
WHEN NOT ((OLD.state = 'requested' AND NEW.state IN ('running', 'interrupted'))
        OR (OLD.state = 'running' AND NEW.state IN ('succeeded', 'failed', 'interrupted')))
    OR NEW.id IS NOT OLD.id OR NEW.requested_by IS NOT OLD.requested_by
    OR NEW.requested_at IS NOT OLD.requested_at OR NEW.folder_label IS NOT OLD.folder_label
    OR NEW.folder_path IS NOT OLD.folder_path OR NEW.reason IS NOT OLD.reason
    OR NEW.revision IS NOT OLD.revision + 1
BEGIN
    SELECT RAISE(ABORT, 'invalid exit export transition');
END;
