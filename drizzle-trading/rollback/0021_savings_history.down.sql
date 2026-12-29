-- Manual rollback for drizzle-trading/0021_savings_history.sql.
-- It drops the Balanz history: daily values, movements and what was read. After
-- re-applying it, save the connection again in the extension: it reads everything back.
DROP TABLE IF EXISTS "savings_movements";
DROP TABLE IF EXISTS "savings_history";
DROP TABLE IF EXISTS "savings_days";
--
-- To re-apply 0021 afterwards, delete its row from drizzle.__drizzle_migrations
-- (created_at = 1798572852683).
