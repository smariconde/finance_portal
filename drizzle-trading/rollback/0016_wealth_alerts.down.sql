-- Manual rollback for drizzle-trading/0016_wealth_alerts.sql.
-- It drops the record of what was already notified: after re-applying, conditions
-- that still hold are notified once more. No account data is lost.
DROP TABLE IF EXISTS "wealth_alerts";
--
-- To re-apply 0016 afterwards, delete its row from drizzle.__drizzle_migrations
-- (created_at = 1798423419375).
