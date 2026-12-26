-- Manual rollback for drizzle-trading/0013_wealth_policies.sql.
-- It drops the investment policy and its history. The owners typed it and no
-- source has it: export the table first if it matters.
DROP TABLE IF EXISTS "wealth_policies";
--
-- To re-apply 0013 afterwards, delete its row from drizzle.__drizzle_migrations
-- (created_at = 1798307954841).
