-- Manual rollback for drizzle-trading/0015_wealth_issuers.sql.
-- It drops the issuers' statements and ratings: they are public and come back with
-- the next read, except ratings FIX has already replaced on its page.
-- The log of those reads goes too, because the old check does not admit the part.
DROP TABLE IF EXISTS "wealth_issuer_ratings";--> statement-breakpoint
DROP TABLE IF EXISTS "wealth_issuer_statements";--> statement-breakpoint
DROP TABLE IF EXISTS "wealth_issuer_checks";--> statement-breakpoint
DELETE FROM "wealth_sync_runs" WHERE "part" = 'issuers';--> statement-breakpoint
ALTER TABLE "wealth_sync_runs" DROP CONSTRAINT "wealth_sync_runs_part_check";--> statement-breakpoint
ALTER TABLE "wealth_sync_runs" ADD CONSTRAINT "wealth_sync_runs_part_check" CHECK ("part" in ('account', 'history', 'movements', 'sheets', 'panel', 'funds', 'repos'));
--
-- To re-apply 0015 afterwards, delete its row from drizzle.__drizzle_migrations
-- (created_at = 1798330662368).
