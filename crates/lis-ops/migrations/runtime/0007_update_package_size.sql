-- The size of an approved update package in bytes, read by the engine from the chosen file
-- with its SHA-256 (#5050). Approvals recorded before the size was kept have none. Like the
-- digest it cannot change after the approval; the trigger repeats `0001_runtime.sql`'s with it.
ALTER TABLE ops_update_approvals ADD COLUMN package_size_bytes INTEGER
    CHECK (package_size_bytes IS NULL OR package_size_bytes >= 0);

DROP TRIGGER ops_update_approvals_withdraw_once;

CREATE TRIGGER ops_update_approvals_withdraw_once BEFORE UPDATE ON ops_update_approvals
WHEN OLD.withdrawn_at IS NOT NULL OR NEW.withdrawn_at IS NULL
    OR NEW.id IS NOT OLD.id OR NEW.version IS NOT OLD.version
    OR NEW.package_file_name IS NOT OLD.package_file_name
    OR NEW.package_sha256 IS NOT OLD.package_sha256
    OR NEW.package_size_bytes IS NOT OLD.package_size_bytes
    OR NEW.risk_class_text IS NOT OLD.risk_class_text
    OR NEW.pre_update_run_id IS NOT OLD.pre_update_run_id
    OR NEW.approved_by IS NOT OLD.approved_by OR NEW.approved_at IS NOT OLD.approved_at
    OR NEW.revision IS NOT OLD.revision + 1
BEGIN
    SELECT RAISE(ABORT, 'an update approval can only be withdrawn, once');
END;
