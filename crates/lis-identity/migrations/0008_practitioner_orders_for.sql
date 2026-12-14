-- The clients and locations a practitioner orders for (configuration only: it never fills in
-- or limits an order). A row names a client, or one of its locations when
-- `client_location_id` is set. Existing practitioners start with none. The links are replaced
-- as a set by a practitioner registration or correction, which the audit trail records, so
-- unlike the directory records they may be deleted.
CREATE TABLE idn_practitioner_clients (
    practitioner_id    TEXT NOT NULL REFERENCES idn_practitioners (id),
    client_id          TEXT NOT NULL REFERENCES idn_client_organizations (id),
    client_location_id TEXT REFERENCES idn_client_locations (id),
    linked_at          TEXT NOT NULL
) STRICT;

CREATE UNIQUE INDEX idn_practitioner_clients_unique
    ON idn_practitioner_clients (practitioner_id, client_id, ifnull(client_location_id, ''));

CREATE INDEX idn_practitioner_clients_client ON idn_practitioner_clients (client_id);

-- A location link names the location's own client.
CREATE TRIGGER idn_practitioner_clients_location BEFORE INSERT ON idn_practitioner_clients
WHEN NEW.client_location_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM idn_client_locations l
    WHERE l.id = NEW.client_location_id AND l.client_id = NEW.client_id
)
BEGIN
    SELECT RAISE(ABORT, 'a location link must name the location''s client');
END;
