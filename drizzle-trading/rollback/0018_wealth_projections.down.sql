-- Manual rollback for drizzle-trading/0018_wealth_projections.sql.
-- It drops the projection's assumptions and goals. The owners typed them and no
-- source has them: export the table first if it matters.
DROP TABLE IF EXISTS "wealth_projections";
--
-- To re-apply 0018 afterwards, delete its row from drizzle.__drizzle_migrations
-- (created_at = 1798481852606).
