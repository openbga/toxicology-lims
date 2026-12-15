-- A practitioner's orders by receipt, for the Practitioners list and panel (latest order,
-- orders of the last 30 days) and the Orders find, without scanning every order.

CREATE INDEX ord_orders_practitioner_received
    ON ord_orders (practitioner_id, received_at DESC, id DESC);
