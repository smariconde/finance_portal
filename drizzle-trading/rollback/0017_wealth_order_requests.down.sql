-- Manual rollback for drizzle-trading/0017_wealth_order_requests.sql.
-- It drops the record of what the owner's agent asked IOL to validate. The orders
-- themselves live in IOL and are not touched.
DROP TABLE IF EXISTS "wealth_order_requests";
--
-- To re-apply 0017 afterwards, delete its row from drizzle.__drizzle_migrations
-- (created_at = 1798473489390).
