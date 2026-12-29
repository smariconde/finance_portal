-- Manual rollback for drizzle-trading/0020_savings_snapshots.sql.
-- It drops the daily Balanz readings. Balanz only shows the current portfolio:
-- past days cannot be read again, so export the table first if they matter.
DROP TABLE IF EXISTS "savings_snapshots";
--
-- To re-apply 0020 afterwards, delete its row from drizzle.__drizzle_migrations
-- (created_at = 1798569630490).
