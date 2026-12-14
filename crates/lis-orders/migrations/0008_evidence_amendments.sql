-- Who amended an order's supplied evidence, when and why, one row per evidence version after
-- the first. The evidence rows keep what changed; this keeps the amendment itself so the
-- order page can list it. Earlier amendments are in the audit trail only.

CREATE TABLE ord_evidence_amendments (
    order_id   TEXT    NOT NULL REFERENCES ord_orders (id),
    version    INTEGER NOT NULL CHECK (version >= 2),
    amended_by TEXT    NOT NULL,
    amended_at TEXT    NOT NULL,
    reason     TEXT    NOT NULL,
    PRIMARY KEY (order_id, version)
) STRICT;
