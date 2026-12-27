-- Manual rollback for drizzle-trading/0014_wealth_idle_cash.sql.
-- It drops the stored fund share values and repo rates: they are market data and
-- come back with the next read, except the history older than CAFCI's daily sheet.
-- The log of those reads goes too, because the old check does not admit the parts.
DROP TABLE IF EXISTS "wealth_repo_rates";--> statement-breakpoint
DROP TABLE IF EXISTS "wealth_fund_quotes";--> statement-breakpoint
DELETE FROM "wealth_sync_runs" WHERE "part" in ('funds', 'repos');--> statement-breakpoint
ALTER TABLE "wealth_sync_runs" DROP CONSTRAINT "wealth_sync_runs_part_check";--> statement-breakpoint
ALTER TABLE "wealth_sync_runs" ADD CONSTRAINT "wealth_sync_runs_part_check" CHECK ("part" in ('account', 'history', 'movements', 'sheets', 'panel'));
--
-- To re-apply 0014 afterwards, delete its row from drizzle.__drizzle_migrations
-- (created_at = 1798318688800).
