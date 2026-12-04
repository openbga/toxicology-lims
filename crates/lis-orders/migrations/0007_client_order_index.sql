-- A client's orders by receipt, for the Clients list and page (latest order, orders of the
-- last 30 days) without scanning every order.

CREATE INDEX ord_orders_client_received
    ON ord_orders (client_id, received_at DESC, id DESC);
