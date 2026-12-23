-- Manual rollback for drizzle-trading/0009_wealth_holders.sql.
-- It drops every wealth holder, their sealed IOL tokens, the connection log and
-- the record of deletions. IOL has no documented way to revoke a token: access
-- tokens expire in 15 minutes and refresh tokens in 30 days. Each holder has to
-- log in again afterwards.
DROP TABLE IF EXISTS "wealth_connection_events";--> statement-breakpoint
DROP TABLE IF EXISTS "wealth_iol_connections";--> statement-breakpoint
DROP TABLE IF EXISTS "wealth_holder_deletions";--> statement-breakpoint
DROP TABLE IF EXISTS "wealth_holders";
--
-- To re-apply 0009 afterwards, delete its row from drizzle.__drizzle_migrations
-- (created_at = 1798038007934).
